data "aws_iam_policy_document" "instance_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

data "aws_caller_identity" "current" {}

locals {
  account_id          = data.aws_caller_identity.current.account_id
  account_arn         = "arn:aws:iam::${local.account_id}"
  parameter_arn_start = "arn:aws:ssm:${var.region}:${local.account_id}:parameter"
  api_parameters_arn  = "${local.parameter_arn_start}${module.names.parameter_paths.api}"
}

resource "aws_iam_role" "instance" {
  name               = "${local.project}-instance"
  description        = "The API machine's role"
  assume_role_policy = data.aws_iam_policy_document.instance_assume.json

  # Without it, the Infra workflow may not change the role.
  permissions_boundary = "${local.account_arn}:policy/${module.names.permissions_boundary}"
}

# Session Manager instead of SSH: no port 22, no key pair.
resource "aws_iam_role_policy_attachment" "instance_ssm" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "instance" {
  name = "${local.project}-instance"
  role = aws_iam_role.instance.name
}
