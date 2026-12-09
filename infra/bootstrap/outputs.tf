output "state_bucket" {
  description = "The bucket every stack's backend points at."
  value       = aws_s3_bucket.state.bucket
}
