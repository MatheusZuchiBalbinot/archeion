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

resource "aws_iam_role" "instance" {
  name               = "archeion-instance"
  description        = "The API machine's role"
  assume_role_policy = data.aws_iam_policy_document.instance_assume.json

  # The bootstrap stack's ceiling, without which GitHub Actions may not change the role.
  permissions_boundary = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/permissions-boundary-archeion"
}

# Session Manager instead of SSH: no port 22 and no key pair to lose.
resource "aws_iam_role_policy_attachment" "instance_ssm" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "instance" {
  name = "archeion-instance"
  role = aws_iam_role.instance.name
}
