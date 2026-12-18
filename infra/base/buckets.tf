# A random suffix rather than the account id: the files' bucket shows in the browser's links.
resource "random_id" "buckets" {
  byte_length = local.bucket_suffix_bytes
}

locals {
  bucket_suffix   = random_id.buckets.hex
  bucket_prefixes = module.names.bucket_prefixes
  buckets         = { for role, prefix in local.bucket_prefixes : role => "${prefix}-${local.bucket_suffix}" }
}

resource "aws_s3_bucket" "project" {
  #checkov:skip=CKV_AWS_21:versioning is set per bucket in its own file; the site and the image files are rebuilt from Git
  #checkov:skip=CKV2_AWS_61:lifecycle rules are set per bucket in its own file
  for_each = local.buckets

  bucket = each.value

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_ownership_controls" "project" {
  for_each = aws_s3_bucket.project

  bucket = each.value.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "project" {
  for_each = aws_s3_bucket.project

  bucket = each.value.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "project" {
  for_each = aws_s3_bucket.project

  bucket = each.value.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# TLS only. The site's bucket is left out: only the machine's and the Deploy workflow's roles reach it.
data "aws_iam_policy_document" "tls_only" {
  for_each = { for name, bucket in aws_s3_bucket.project : name => bucket if name != "web" }

  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [each.value.arn, "${each.value.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "tls_only" {
  for_each = data.aws_iam_policy_document.tls_only

  bucket = aws_s3_bucket.project[each.key].id
  policy = each.value.json

  depends_on = [aws_s3_bucket_public_access_block.project]
}
