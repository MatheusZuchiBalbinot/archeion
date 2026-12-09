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

# The machine pulls the release images and nothing else from the registry.
data "aws_iam_policy_document" "instance_pull" {
  statement {
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    actions   = ["ecr:BatchCheckLayerAvailability", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"]
    resources = [aws_ecr_repository.api.arn]
  }
}

resource "aws_iam_role_policy" "instance_pull" {
  name   = "pull-api-image"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_pull.json
}

# The release that is live, which the machine records after each one and reads at boot.
data "aws_iam_policy_document" "instance_release" {
  statement {
    actions   = ["ssm:GetParameter", "ssm:PutParameter"]
    resources = ["arn:aws:ssm:${var.region}:${data.aws_caller_identity.current.account_id}:parameter/archeion/api/release"]
  }
}

resource "aws_iam_role_policy" "instance_release" {
  name   = "live-release"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_release.json
}
