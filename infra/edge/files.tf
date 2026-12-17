# Uploads and downloads go straight between the browser and the bucket, from the app's pages only.
resource "aws_s3_bucket_cors_configuration" "files" {
  bucket = local.files.name

  cors_rule {
    allowed_methods = local.files_cors_methods
    allowed_origins = [local.app_origin]
    allowed_headers = ["*"]
    max_age_seconds = local.files_cors_max_age_seconds
  }
}
