
data "aws_caller_identity" "current" {}

data "terraform_remote_state" "base" {
  backend = "s3"

  config = {
    bucket = "${module.names.state_bucket_prefix}-${data.aws_caller_identity.current.account_id}"
    key    = "base/terraform.tfstate"
    region = var.region
  }
}

locals {
  site  = data.terraform_remote_state.base.outputs.buckets["web"]
  files = data.terraform_remote_state.base.outputs.buckets["files"]

  # Caddy serves HTTPS with a certificate for the address itself.
  app_origin = "https://${data.terraform_remote_state.base.outputs.address.public_ip}"

  files_origin = "https://${local.files.regional_domain_name}"
}
