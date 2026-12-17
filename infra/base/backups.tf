# The nightly dumps, kept for backup_retention_days. The machine writes them, so whoever took it could write over them.
# Versioned, a dump written over keeps the one before it; locked, no version goes before its time, except for a role
# allowed to bypass governance, which the machine's is not. Once on, the lock cannot be turned off.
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
      days = local.backup_retention_days
    }
  }

  depends_on = [aws_s3_bucket_versioning.backups]
}

resource "aws_s3_bucket_lifecycle_configuration" "backups" {
  bucket = aws_s3_bucket.project["backups"].id

  rule {
    id     = "retention"
    status = "Enabled"

    filter {}

    expiration {
      days = local.backup_retention_days
    }

    noncurrent_version_expiration {
      noncurrent_days = local.backup_retention_days
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = local.incomplete_upload_abort_days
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
