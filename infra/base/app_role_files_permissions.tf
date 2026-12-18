# The files' bucket, which the browser reaches through the URLs the API signs.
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
