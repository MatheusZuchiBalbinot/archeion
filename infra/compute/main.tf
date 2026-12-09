data "aws_caller_identity" "current" {}

data "terraform_remote_state" "base" {
  backend = "s3"

  config = {
    bucket = "archeion-tfstate-${data.aws_caller_identity.current.account_id}"
    key    = "base/terraform.tfstate"
    region = var.region
  }
}

# Amazon Linux 2023 for Graviton, whose latest image AWS publishes under this name.
data "aws_ssm_parameter" "al2023_arm64" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_security_group" "api" {
  name        = "archeion-api"
  description = "The API machine"
  vpc_id      = data.terraform_remote_state.base.outputs.vpc_id

  tags = { Name = "archeion-api" }
}

# Plain HTTP from anywhere only until CloudFront sits in front and this narrows to its addresses. No port 22:
# Session Manager reaches the machine from the inside.
resource "aws_vpc_security_group_ingress_rule" "api_http" {
  security_group_id = aws_security_group.api.id
  description       = "HTTP until CloudFront"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  cidr_ipv4         = "0.0.0.0/0"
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
  subnet_id              = data.terraform_remote_state.base.outputs.public_subnet_ids[0]
  vpc_security_group_ids = [aws_security_group.api.id]
  iam_instance_profile   = data.terraform_remote_state.base.outputs.instance_profile_name

  user_data = templatefile("${path.module}/user_data.sh.tftpl", {
    repository = var.repository
    app_ref    = var.app_ref
    region     = var.region
  })
  user_data_replace_on_change = true

  # The machine builds the image at boot until CI builds it, and a t4g in standard mode starts with no credits,
  # which would stretch the build to most of an hour. Back to standard once the image comes ready-made.
  credit_specification {
    cpu_credits = "unlimited"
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
}
