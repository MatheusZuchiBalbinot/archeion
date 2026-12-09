output "state_bucket" {
  description = "The bucket every stack's backend points at."
  value       = aws_s3_bucket.state.bucket
}

output "infra_role_arn" {
  description = "The role GitHub Actions assumes, kept as the infra environment's AWS_ROLE_ARN secret."
  value       = aws_iam_role.infra.arn
}

output "deploy_role_arn" {
  description = "The role the Deploy workflow assumes, kept as the production environment's AWS_DEPLOY_ROLE_ARN secret."
  value       = aws_iam_role.deploy.arn
}
