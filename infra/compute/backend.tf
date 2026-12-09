# The bucket comes from `-backend-config="bucket=archeion-tfstate-<account id>"`, so the account id stays out of
# the repository.
terraform {
  backend "s3" {
    key          = "compute/terraform.tfstate"
    region       = "us-east-2"
    encrypt      = true
    use_lockfile = true
  }
}
