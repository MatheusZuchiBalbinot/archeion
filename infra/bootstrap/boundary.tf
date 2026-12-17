# The most any project role can ever do. The Infra workflow can only create or change a role with this boundary on it,
# so a bad merge cannot make an administrator; its name stays outside the pattern of the roles that workflow touches.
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
