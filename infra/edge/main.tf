data "aws_caller_identity" "current" {}

data "terraform_remote_state" "base" {
  backend = "s3"

  config = {
    bucket = "archeion-tfstate-${data.aws_caller_identity.current.account_id}"
    key    = "base/terraform.tfstate"
    region = var.region
  }
}

locals {
  site  = data.terraform_remote_state.base.outputs.buckets["web"]
  files = data.terraform_remote_state.base.outputs.buckets["files"]

  # Where the browser reaches the files: signed uploads post to it and signed downloads come from it.
  files_origin = "https://${local.files.regional_domain_name}"
  app_origin   = "https://${aws_cloudfront_distribution.app.domain_name}"
}

# Proves to the API that a request came through CloudFront, which makes the viewer's address its word for the rate
# limits. CloudFront sends it as a header, and the machine reads it from Parameter Store at boot.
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

# CloudFront reads the site's bucket by signing each request; the bucket stays private.
resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "archeion-site"
  description                       = "CloudFront reading the site's bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# The site is a single page: a path without a file extension is a route of the app, so it gets index.html, as
# try_files does in the demo's nginx.
resource "aws_cloudfront_function" "single_page" {
  name    = "archeion-single-page"
  comment = "Routes of the app get index.html"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = <<-EOT
    function handler(event) {
      const request = event.request;
      const lastSegment = request.uri.split('/').pop();

      if (!lastSegment.includes('.')) {
        request.uri = '/index.html';
      }

      return request;
    }
  EOT
}

# The headers apps/web/src/securityHeaders.ts gives for production, with the files' bucket as the storage.
resource "aws_cloudfront_response_headers_policy" "site" {
  name    = "archeion-site"
  comment = "The web app's security headers"

  security_headers_config {
    content_security_policy {
      override = true
      content_security_policy = join("; ", [
        "default-src 'self'",
        "script-src 'self'",
        "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: ${local.files_origin}",
        "media-src 'self' ${local.files_origin}",
        "font-src 'self' data:",
        "connect-src 'self' ${local.files_origin}",
        "frame-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ])
    }

    content_type_options {
      override = true
    }

    referrer_policy {
      override        = true
      referrer_policy = "strict-origin-when-cross-origin"
    }

    strict_transport_security {
      override                   = true
      access_control_max_age_sec = 63072000
      include_subdomains         = true
      preload                    = false
    }
  }

  custom_headers_config {
    items {
      header   = "Permissions-Policy"
      value    = "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
      override = true
    }

    items {
      header   = "Cross-Origin-Opener-Policy"
      value    = "same-origin"
      override = true
    }
  }
}

data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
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

resource "aws_cloudfront_distribution" "app" {
  enabled             = true
  comment             = "Archeion: the site, and the API under /api"
  default_root_object = "index.html"
  http_version        = "http2and3"
  is_ipv6_enabled     = true
  price_class         = "PriceClass_100"

  origin {
    origin_id                = "site"
    domain_name              = local.site.regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  # Plain HTTP to the machine, whose port 80 only CloudFront's addresses reach.
  origin {
    origin_id   = "api"
    domain_name = data.terraform_remote_state.base.outputs.address.public_dns

    custom_header {
      name  = "x-origin-verify"
      value = random_password.origin_secret.result
    }

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "http-only"
      origin_ssl_protocols   = ["TLSv1.2"]
      origin_read_timeout    = 60
    }
  }

  default_cache_behavior {
    target_origin_id           = "site"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.site.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.single_page.arn
    }
  }

  # Never cached. The API compresses its own answers, and its event stream must not wait for a buffer.
  ordered_cache_behavior {
    path_pattern             = "/api/*"
    target_origin_id         = "api"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = false
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = aws_cloudfront_origin_request_policy.api.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

# CloudFront reads the site, only through this distribution, and only over TLS.
data "aws_iam_policy_document" "site" {
  statement {
    sid       = "CloudFrontReads"
    actions   = ["s3:GetObject"]
    resources = ["${local.site.arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.app.arn]
    }
  }

  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [local.site.arn, "${local.site.arn}/*"]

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

resource "aws_s3_bucket_policy" "site" {
  bucket = local.site.name
  policy = data.aws_iam_policy_document.site.json
}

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

# What the Deploy workflow needs to publish the site and check it.
resource "aws_ssm_parameter" "web" {
  for_each = {
    app-origin      = local.app_origin
    bucket          = local.site.name
    distribution-id = aws_cloudfront_distribution.app.id
    files-origin    = local.files_origin
  }

  name  = "/archeion/web/${each.key}"
  type  = "String"
  value = each.value
}
