# The browser posts uploads and fetches files straight from the bucket, from the app's pages only.
resource "aws_s3_bucket_cors_configuration" "files" {
  bucket = local.files.name

  cors_rule {
    allowed_methods = ["POST", "GET"]
    allowed_origins = [local.app_origin]
    allowed_headers = ["*"]
    max_age_seconds = 3000
  }
}
