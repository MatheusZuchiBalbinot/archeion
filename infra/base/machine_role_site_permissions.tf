# The built site, copied at each release.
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
