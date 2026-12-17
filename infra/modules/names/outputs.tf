# The names the stacks have to agree on, in one place: one stack creates a resource under a name and another grants a
# role on it, or the machine and the workflows find it by it. Every stack reads them through `module "names"`, so a
# name changed here changes in each stack's next plan. The backends keep their own literals, which Terraform requires,
# and the workflows and the machine's scripts repeat the few they use, each pointing back here.

locals {
  project = "archeion"
}

output "project" {
  description = "What every name of the project starts with, and the tag that marks its resources."
  value       = local.project
}

output "state_bucket_prefix" {
  description = "The state bucket's name before the account id, which completes it outside the repository."
  value       = "${local.project}-tfstate"
}

output "permissions_boundary" {
  description = "The policy every project role carries as its ceiling, named outside the project's role pattern."
  value       = "permissions-boundary-${local.project}"
}

output "api_machine" {
  description = "The API machine's Name tag: the Deploy workflow finds it by this, and may send a release there only."
  value       = "${local.project}-api"
}

output "api_repository" {
  description = "The ECR repository of the API's release images."
  value       = "${local.project}-api"
}

output "release_document" {
  description = "The Session Manager document that puts a release on the API machine."
  value       = "${local.project}-release"
}

output "machine_home" {
  description = "The API machine's folder of compose, scripts and settings, as deploy/aws/opt/archeion mirrors it."
  value       = "/opt/${local.project}"
}

output "bucket_prefixes" {
  description = "The buckets' names before their random suffix, by role: the site, the uploads and the dumps."
  value = {
    web     = "${local.project}-web"
    files   = "${local.project}-files"
    backups = "${local.project}-backups"
  }
}

output "parameter_paths" {
  description = "Where settings live in Parameter Store: the project's, the API machine's and the Deploy workflow's."
  value = {
    project = "/${local.project}"
    api     = "/${local.project}/api"
    web     = "/${local.project}/web"
  }
}

output "log_group_path" {
  description = "The path the containers' log groups are under, as in /archeion/api."
  value       = "/${local.project}"
}

output "machine_image_parameters" {
  description = "The public Parameter Store path under which AWS names its latest Amazon Linux images."
  value       = "/aws/service/ami-amazon-linux-latest"
}

output "machine_image" {
  description = "The image of the API machine under that path: Amazon Linux 2023 for Graviton."
  value       = "al2023-ami-kernel-default-arm64"
}
