data "aws_caller_identity" "current" {}

data "terraform_remote_state" "stack" {
  for_each = toset(["base", "edge"])

  backend = "s3"

  config = {
    bucket = "archeion-tfstate-${data.aws_caller_identity.current.account_id}"
    key    = "${each.key}/terraform.tfstate"
    region = var.region
  }
}

locals {
  base = data.terraform_remote_state.stack["base"].outputs
  edge = data.terraform_remote_state.stack["edge"].outputs

  deploy_dir = "${path.module}/../../deploy"

  # What the machine's scripts read from /opt/archeion/boot.env. None of it is a secret.
  boot_settings = {
    ARCHEION_REGION           = var.region
    ARCHEION_PUBLIC_IP        = local.base.address.public_ip
    ARCHEION_DATA_VOLUME      = replace(aws_ebs_volume.data.id, "-", "")
    ARCHEION_APP_ORIGIN       = local.edge.app_origin
    ARCHEION_FILES_BUCKET     = local.base.buckets["files"].name
    ARCHEION_BACKUPS_BUCKET   = local.base.buckets["backups"].name
    ARCHEION_IMAGE_REPOSITORY = local.base.api_repository_url
    ARCHEION_DEFAULT_RELEASE  = var.default_release
  }

  cloud_config = join("\n", ["#cloud-config", yamlencode({
    write_files = concat(
      [{
        path        = "/opt/archeion/boot.env"
        permissions = "0600"
        content     = join("", [for name, value in local.boot_settings : "${name}=${value}\n"])
      }],
      [{
        path        = "/opt/archeion/compose.yaml"
        permissions = "0600"
        content     = file("${local.deploy_dir}/aws/compose.yaml")
      }],
      [for script in ["boot.sh", "settings.sh", "release.sh", "backup.sh", "restore.sh"] : {
        path        = "/opt/archeion/bin/${script}"
        permissions = "0700"
        content     = file("${local.deploy_dir}/aws/${script}")
      }],
      [for unit in ["archeion-backup.service", "archeion-backup.timer"] : {
        path        = "/etc/systemd/system/${unit}"
        permissions = "0644"
        content     = file("${local.deploy_dir}/aws/${unit}")
      }],
      # The same roles as locally, whose placeholder passwords boot.sh replaces.
      [{
        path        = "/opt/archeion/roles.sql.template"
        permissions = "0600"
        content     = file("${local.deploy_dir}/local/postgres/01-roles.sql")
      }],
    )
    runcmd = [["/opt/archeion/bin/boot.sh"]]
  })])
}

# Portainer's admin password, which the machine reads at each release. Read it in the console, under Parameter Store.
resource "random_password" "portainer" {
  length  = 32
  special = false
}

resource "aws_ssm_parameter" "portainer_password" {
  name        = "/archeion/api/portainer-password"
  description = "The admin password of Portainer on the API machine"
  type        = "SecureString"
  value       = random_password.portainer.result
}

# The emails' sender, which SES must have verified. Its value is set in the console, so no address is written in this
# public repository or in a workflow's log; until then the emails fail in the worker's log.
resource "aws_ssm_parameter" "email_from" {
  name        = "/archeion/api/email-from"
  description = "The sender of the account emails, an identity verified in SES"
  type        = "String"
  value       = "Archeion <no-reply@example.com>"

  lifecycle {
    ignore_changes = [value]
  }
}

data "aws_subnet" "api" {
  id = local.base.public_subnet_ids[0]
}

# The addresses CloudFront reaches origins from, kept up to date by AWS.
data "aws_ec2_managed_prefix_list" "cloudfront" {
  name = "com.amazonaws.global.cloudfront.origin-facing"
}

# Amazon Linux 2023 for Graviton, whose latest image AWS publishes under this name.
data "aws_ssm_parameter" "al2023_arm64" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_security_group" "api" {
  name        = "archeion-api"
  description = "The API machine"
  vpc_id      = local.base.vpc_id

  tags = { Name = "archeion-api" }
}

# Plain HTTP, from CloudFront only. No port 22: Session Manager reaches the machine from the inside.
resource "aws_vpc_security_group_ingress_rule" "api_http" {
  security_group_id = aws_security_group.api.id
  description       = "HTTP from CloudFront"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  prefix_list_id    = data.aws_ec2_managed_prefix_list.cloudfront.id
}

# Packages, base images, the repository and the AWS endpoints, Session Manager's among them.
resource "aws_vpc_security_group_egress_rule" "api_all" {
  security_group_id = aws_security_group.api.id
  description       = "Everything out"
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_instance" "api" {
  ami                    = data.aws_ssm_parameter.al2023_arm64.insecure_value
  instance_type          = "t4g.small"
  subnet_id              = local.base.public_subnet_ids[0]
  vpc_security_group_ids = [aws_security_group.api.id]
  iam_instance_profile   = local.base.instance_profile_name

  # cloud-init writes the machine's scripts from deploy/aws and the values Terraform knows, then runs boot.sh.
  # Compressed: AWS takes 16 KB of user data at most.
  user_data_base64            = base64gzip(local.cloud_config)
  user_data_replace_on_change = true

  # Standard: the image comes built from CI, so the machine never needs more than its baseline for long, and a
  # runaway process slows down instead of running up a bill.
  credit_specification {
    cpu_credits = "standard"
  }

  # Tokens only (IMDSv2), and two hops so the containers can reach the role's credentials.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 16
    encrypted             = true
    delete_on_termination = true
  }

  tags = { Name = "archeion-api" }

  # A newer image is published every few weeks; it should not replace the machine by itself.
  lifecycle {
    ignore_changes = [ami]
  }

  # The boot reads them.
  depends_on = [aws_ssm_parameter.portainer_password, aws_ssm_parameter.email_from]
}

# The database's files and the machine's secrets, on a disk of their own: a new machine picks them up as the last one
# left them.
resource "aws_ebs_volume" "data" {
  availability_zone = data.aws_subnet.api.availability_zone
  type              = "gp3"
  size              = 10
  encrypted         = true

  tags = { Name = "archeion-data" }

  lifecycle {
    prevent_destroy = true
  }
}

# Stops the machine before taking the disk away, so Postgres shuts down cleanly when the machine is replaced.
resource "aws_volume_attachment" "data" {
  device_name                    = "/dev/sdf"
  volume_id                      = aws_ebs_volume.data.id
  instance_id                    = aws_instance.api.id
  stop_instance_before_detaching = true
}

resource "aws_eip_association" "api" {
  allocation_id = local.base.address.allocation_id
  instance_id   = aws_instance.api.id
}

# A failure of AWS's hardware: the machine moves to another host, with its disks and its address.
resource "aws_cloudwatch_metric_alarm" "system_check" {
  alarm_name          = "archeion-api-system-check"
  alarm_description   = "AWS's side of the API machine failed; it is recovered onto another host"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_System"
  dimensions          = { InstanceId = aws_instance.api.id }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 2
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:recover"]
}

# The machine itself stopped answering (out of memory, a stuck kernel): a reboot.
resource "aws_cloudwatch_metric_alarm" "instance_check" {
  alarm_name          = "archeion-api-instance-check"
  alarm_description   = "The API machine stopped answering its status check; it is rebooted"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_Instance"
  dimensions          = { InstanceId = aws_instance.api.id }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 3
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:reboot"]
}
