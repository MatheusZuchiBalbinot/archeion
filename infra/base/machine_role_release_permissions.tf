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
