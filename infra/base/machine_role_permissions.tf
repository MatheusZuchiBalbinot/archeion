# What the API machine may do: pull its images, read its settings, use its buckets, write its logs and send email.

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

# Its settings, read at each release, and the live release, which it records after each one.
data "aws_iam_policy_document" "instance_release" {
  statement {
    actions   = ["ssm:GetParameter"]
    resources = ["${local.api_parameters_arn}/*"]
  }

  statement {
    actions   = ["ssm:PutParameter"]
    resources = ["${local.api_parameters_arn}/release"]
  }
}

resource "aws_iam_role_policy" "instance_release" {
  name   = "live-release"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_release.json
}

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

# Through SES's API with the role's credentials, so no SMTP password exists.
data "aws_iam_policy_document" "instance_email" {
  statement {
    actions   = ["ses:SendEmail", "ses:SendRawEmail"]
    resources = ["arn:aws:ses:${var.region}:${local.account_id}:identity/*"]
  }
}

resource "aws_iam_role_policy" "instance_email" {
  name   = "account-emails"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_email.json
}
