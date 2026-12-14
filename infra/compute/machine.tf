# Amazon Linux 2023 for Graviton, whose latest image AWS publishes under this name.
data "aws_ssm_parameter" "al2023_arm64" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_instance" "api" {
  ami                    = data.aws_ssm_parameter.al2023_arm64.insecure_value
  instance_type          = "t4g.small"
  subnet_id              = local.base.public_subnet_ids[0]
  vpc_security_group_ids = [aws_security_group.api.id]
  iam_instance_profile   = local.base.instance_profile_name

  # cloud-init writes the files of deploy/aws to the same paths here and the values Terraform knows, then runs boot.sh
  # (cloud_init.tf).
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

resource "aws_eip_association" "api" {
  allocation_id = local.base.address.allocation_id
  instance_id   = aws_instance.api.id
}
