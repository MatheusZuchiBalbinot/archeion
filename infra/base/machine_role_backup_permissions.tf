# The nightly backups, written and read back by the restore test.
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

resource "aws_iam_role_policy" "instance_backups" {
  name   = "backups"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_backups.json
}
