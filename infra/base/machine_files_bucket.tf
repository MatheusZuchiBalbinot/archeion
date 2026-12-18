# The machine files, one bundle the Infra workflow publishes from deploy/aws and the machine fetches by version.
# Versioned, so the bundle a machine is fetching never changes under it.
resource "aws_s3_bucket_versioning" "machine" {
  bucket = aws_s3_bucket.project["machine"].id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "machine" {
  bucket = aws_s3_bucket.project["machine"].id

  rule {
    id     = "history"
    status = "Enabled"

    filter {}

    noncurrent_version_expiration {
      noncurrent_days = local.machine_bundle_history_days
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = local.incomplete_upload_abort_days
    }
  }

  depends_on = [aws_s3_bucket_versioning.machine]
}
