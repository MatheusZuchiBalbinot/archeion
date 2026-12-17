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

locals {
  parameters_arn = "arn:aws:ssm:${var.region}:${data.aws_caller_identity.current.account_id}:parameter/archeion"
}

# The machine's settings from Parameter Store, read at each release: the origin secret, the emails' sender and
# Portainer's password. And the live release, which it also records after each one.
data "aws_iam_policy_document" "instance_release" {
  statement {
    actions   = ["ssm:GetParameter"]
    resources = ["${local.parameters_arn}/api/*"]
  }

  statement {
    actions   = ["ssm:PutParameter"]
    resources = ["${local.parameters_arn}/api/release"]
  }
}

resource "aws_iam_role_policy" "instance_release" {
  name   = "live-release"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_release.json
}

# The files people upload, which the API checks and publishes, and the nightly dumps of the database.
data "aws_iam_policy_document" "instance_storage" {
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.project["files"].arn, aws_s3_bucket.project["backups"].arn]
  }

  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload"]
    resources = ["${aws_s3_bucket.project["files"].arn}/*"]
  }

  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:AbortMultipartUpload"]
    resources = ["${aws_s3_bucket.project["backups"].arn}/*"]
  }
}

resource "aws_iam_role_policy" "instance_storage" {
  name   = "files-and-backups"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_storage.json
}

# The site of each release, which the Deploy workflow publishes to the web bucket and the machine copies for Caddy.
data "aws_iam_policy_document" "instance_site" {
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.project["web"].arn]
  }

  statement {
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.project["web"].arn}/*"]
  }
}

resource "aws_iam_role_policy" "instance_site" {
  name   = "site-releases"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_site.json
}

data "aws_iam_policy_document" "instance_logs" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"]
    resources = [for group in aws_cloudwatch_log_group.containers : "${group.arn}:*"]
  }
}

resource "aws_iam_role_policy" "instance_logs" {
  name   = "container-logs"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_logs.json
}

# The account emails, through SES's API with this role's credentials: no SMTP password exists to leak. Only from the
# identities verified in the account, and while SES keeps the account in its sandbox, only to them.
data "aws_iam_policy_document" "instance_email" {
  statement {
    actions   = ["ses:SendEmail", "ses:SendRawEmail"]
    resources = ["arn:aws:ses:${var.region}:${data.aws_caller_identity.current.account_id}:identity/*"]
  }
}

resource "aws_iam_role_policy" "instance_email" {
  name   = "account-emails"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_email.json
}
