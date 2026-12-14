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
