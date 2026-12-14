# What the base stack hands over: the site's and the files' buckets, and the machine's address.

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
}
