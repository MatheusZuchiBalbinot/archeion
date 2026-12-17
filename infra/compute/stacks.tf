# What the stacks before this one hand over: the base's network, role, registry, buckets and address, and the edge's
# address of the app.

data "aws_caller_identity" "current" {}

data "terraform_remote_state" "stack" {
  for_each = toset(["base", "edge"])

  backend = "s3"

  config = {
    bucket = "${module.names.state_bucket_prefix}-${data.aws_caller_identity.current.account_id}"
    key    = "${each.key}/terraform.tfstate"
    region = var.region
  }
}

locals {
  base = data.terraform_remote_state.stack["base"].outputs
  edge = data.terraform_remote_state.stack["edge"].outputs
}
