# The bucket comes from -backend-config, so the account id stays out of the repository.
terraform {
  backend "s3" {
    key          = "edge/terraform.tfstate"
    region       = "us-east-2"
    encrypt      = true
    use_lockfile = true
  }
}
