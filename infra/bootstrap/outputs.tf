output "state_bucket" {
  description = "The bucket every stack's backend points at."
  value       = aws_s3_bucket.state.bucket
}

output "infra_role_arn" {
  description = "The role GitHub Actions assumes, kept as the infra environment's AWS_ROLE_ARN secret."
  value       = aws_iam_role.infra.arn
}

output "plan_role_arn" {
  description = "The read-only role the Infra workflow plans with, kept as the AWS_PLAN_ROLE_ARN repository secret."
  value       = aws_iam_role.plan.arn
}

output "deploy_role_arn" {
  description = "The role the Deploy workflow assumes, kept as the production environment's AWS_DEPLOY_ROLE_ARN secret."
  value       = aws_iam_role.deploy.arn
}
