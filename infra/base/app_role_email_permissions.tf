# Through SES's API with the role's credentials, so no SMTP password exists.
data "aws_iam_policy_document" "app_email" {
  statement {
    actions   = ["ses:SendEmail", "ses:SendRawEmail"]
    resources = ["arn:aws:ses:${var.region}:${local.account_id}:identity/*"]
  }
}

resource "aws_iam_role_policy" "app_email" {
  name   = "account-emails"
  role   = aws_iam_role.app.id
  policy = data.aws_iam_policy_document.app_email.json
}
