# The most any project role can ever do. The Infra workflow can only create or change a role with this boundary on it,
# so a bad merge cannot make an administrator; its name stays outside the pattern of the roles that workflow touches.
data "aws_iam_policy_document" "boundary" {
  #checkov:skip=CKV_AWS_108:a permissions boundary is a ceiling and grants nothing on its own
  #checkov:skip=CKV_AWS_109:a permissions boundary is a ceiling and grants nothing on its own
  #checkov:skip=CKV_AWS_111:a permissions boundary is a ceiling and grants nothing on its own
  #checkov:skip=CKV_AWS_356:a permissions boundary is a ceiling and grants nothing on its own
  statement {
    sid = "MachineAgentsAndServices"
    actions = [
      "ssm:*",
      "ssmmessages:*",
      "ec2messages:*",
      "ec2:Describe*",
      "logs:*",
      "cloudwatch:PutMetricData",
      "ecr:GetAuthorizationToken",
      "ecr:BatchCheckLayerAvailability",
      "ecr:BatchGetImage",
      "ecr:GetDownloadUrlForLayer",
      "ses:SendEmail",
      "ses:SendRawEmail",
      "kms:Decrypt",
    ]
    resources = ["*"]
  }

  # The machine's role hands the API and the worker a narrower one.
  statement {
    sid       = "AssumeProjectRoles"
    actions   = ["sts:AssumeRole"]
    resources = ["arn:aws:iam::${local.account_id}:role/${local.project}-*"]
  }

  # The machine tells the alarms' topic when a job of its own fails.
  statement {
    sid       = "PublishToProjectTopics"
    actions   = ["sns:Publish"]
    resources = ["arn:aws:sns:${var.region}:${local.account_id}:${local.project}-*"]
  }

  statement {
    sid       = "ProjectBuckets"
    actions   = ["s3:*"]
    resources = ["arn:aws:s3:::${local.project}-*", "arn:aws:s3:::${local.project}-*/*"]
  }

  statement {
    sid       = "NeverTheState"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.state.arn, "${aws_s3_bucket.state.arn}/*"]
  }
}

resource "aws_iam_policy" "boundary" {
  name        = module.names.permissions_boundary
  description = "The ceiling of every ${local.project}-* role"
  policy      = data.aws_iam_policy_document.boundary.json
}
