# The most any project role can ever do, whatever policies it gets later. GitHub Actions creates and changes the
# project's roles, and it can only do so with this boundary on them, so a change merged by mistake cannot turn one
# into an administrator. The name stays outside the archeion-* pattern that job may touch.
data "aws_iam_policy_document" "boundary" {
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
