# Bucket names are global, so each one ends in a random suffix. Not the account id: the files' bucket shows up in the
# links the browser follows.
resource "random_id" "buckets" {
  byte_length = 4
}

locals {
  buckets = {
    web     = "archeion-web-${random_id.buckets.hex}"
    files   = "archeion-files-${random_id.buckets.hex}"
    backups = "archeion-backups-${random_id.buckets.hex}"
  }
}

# web: the built site, read by CloudFront only. files: what people upload. backups: the database's nightly dumps.
resource "aws_s3_bucket" "project" {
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

# TLS only. The site's bucket gets its policy from the edge stack, which adds CloudFront's read.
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

# An upload the API never confirmed is gone after a day, as prepareBucket does locally.
resource "aws_s3_bucket_lifecycle_configuration" "files" {
  bucket = aws_s3_bucket.project["files"].id

  rule {
    id     = "expire-pending-uploads"
    status = "Enabled"

    filter {
      prefix = "pending/"
    }

    expiration {
      days = 1
    }
  }

  rule {
    id     = "abort-incomplete-uploads"
    status = "Enabled"

    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

# Two weeks of nightly dumps.
# The machine writes the dumps, so whoever took it could write over them. Versioned, a dump written over keeps the one
# before it; locked, no version goes before its two weeks, except for a role allowed to bypass governance, which the
# machine's is not. Once on, the lock cannot be turned off.
resource "aws_s3_bucket_versioning" "backups" {
  bucket = aws_s3_bucket.project["backups"].id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_object_lock_configuration" "backups" {
  bucket = aws_s3_bucket.project["backups"].id

  rule {
    default_retention {
      mode = "GOVERNANCE"
      days = 14
    }
  }

  depends_on = [aws_s3_bucket_versioning.backups]
}

resource "aws_s3_bucket_lifecycle_configuration" "backups" {
  bucket = aws_s3_bucket.project["backups"].id

  rule {
    id     = "two-weeks"
    status = "Enabled"

    filter {}

    expiration {
      days = 14
    }

    noncurrent_version_expiration {
      noncurrent_days = 14
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }

  rule {
    id     = "expired-delete-markers"
    status = "Enabled"

    filter {}

    expiration {
      expired_object_delete_marker = true
    }
  }

  depends_on = [aws_s3_bucket_versioning.backups]
}
