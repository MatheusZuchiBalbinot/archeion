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
