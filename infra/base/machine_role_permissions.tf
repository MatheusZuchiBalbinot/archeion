# What the API machine itself may do: pull its images, read its settings, fetch its files, take the site, write the
# backups and the containers' logs, and hand the API and the worker the app role. No container reaches this role (guard-metadata.sh).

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

data "aws_iam_policy_document" "instance_backups" {
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.project["backups"].arn]
  }

  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:AbortMultipartUpload"]
    resources = ["${aws_s3_bucket.project["backups"].arn}/*"]
  }
}

# A notice to the alarms' topic when a job of its own, such as the backup, fails.
data "aws_iam_policy_document" "instance_alarms" {
  statement {
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alarms.arn]
  }
}

resource "aws_iam_role_policy" "instance_alarms" {
  name   = "alarms"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_alarms.json
}

# The bundle of the machine files, by version, as the machine's update fetches it.
data "aws_iam_policy_document" "instance_machine_files" {
  statement {
    actions   = ["s3:GetObject", "s3:GetObjectVersion"]
    resources = ["${aws_s3_bucket.project["machine"].arn}/${module.names.machine_files_bundle}"]
  }
}

resource "aws_iam_role_policy" "instance_machine_files" {
  name   = "machine-files"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_machine_files.json
}

resource "aws_iam_role_policy" "instance_backups" {
  name   = "backups"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_backups.json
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

data "aws_iam_policy_document" "instance_app_role" {
  statement {
    actions   = ["sts:AssumeRole"]
    resources = [aws_iam_role.app.arn]
  }
}

resource "aws_iam_role_policy" "instance_app_role" {
  name   = "hand-out-the-app-role"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_app_role.json
}
