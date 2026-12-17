# What the API and the worker may do: use the files' bucket, which the browser reaches through the URLs they sign,
# and send the account emails.

data "aws_iam_policy_document" "app_files" {
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.project["files"].arn]
  }

  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload"]
    resources = ["${aws_s3_bucket.project["files"].arn}/*"]
  }
}

resource "aws_iam_role_policy" "app_files" {
  name   = "files"
  role   = aws_iam_role.app.id
  policy = data.aws_iam_policy_document.app_files.json
}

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
