# Proves to the API that a request came through CloudFront: only then does it answer, in production, and take the
# viewer's address at its word for the rate limits. CloudFront sends it as a header, and the machine reads it from
# Parameter Store before each release.
resource "random_password" "origin_secret" {
  length  = 48
  special = false
}

resource "aws_ssm_parameter" "origin_secret" {
  name        = "/archeion/api/origin-secret"
  description = "The x-origin-verify header CloudFront sends to the API"
  type        = "SecureString"
  value       = random_password.origin_secret.result
}

# Everything the viewer sent, and the viewer's address, which the API counts its rate limits by.
resource "aws_cloudfront_origin_request_policy" "api" {
  name    = "archeion-api"
  comment = "All of the viewer's request, plus CloudFront-Viewer-Address"

  cookies_config {
    cookie_behavior = "all"
  }

  headers_config {
    header_behavior = "allViewerAndWhitelistCloudFront"

    headers {
      items = ["CloudFront-Viewer-Address"]
    }
  }

  query_strings_config {
    query_string_behavior = "all"
  }
}
