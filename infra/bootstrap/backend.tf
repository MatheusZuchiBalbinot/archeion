# The bucket comes from -backend-config, so the account id stays out of the repository. The first apply ran with this
# file set aside, until the bucket existed; `terraform init -migrate-state` then moved the state into it.
terraform {
  backend "s3" {
    key          = "bootstrap/terraform.tfstate"
    region       = "us-east-2"
    encrypt      = true
    use_lockfile = true
  }
}
