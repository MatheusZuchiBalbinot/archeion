output "app_origin" {
  description = "The app's address."
  value       = local.app_origin
}

output "distribution_id" {
  description = "The distribution in front of the site and the API."
  value       = aws_cloudfront_distribution.app.id
}
