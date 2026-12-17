# An upload the API never confirmed is gone after a day, as prepareBucket does locally.
resource "aws_s3_bucket_lifecycle_configuration" "files" {
  bucket = aws_s3_bucket.project["files"].id

  rule {
    id     = "expire-pending-uploads"
    status = "Enabled"

    filter {
      prefix = local.pending_upload_prefix
    }

    expiration {
      days = local.pending_upload_days
    }
  }

  rule {
    id     = "abort-incomplete-uploads"
    status = "Enabled"

    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = local.incomplete_upload_abort_days
    }
  }
}
