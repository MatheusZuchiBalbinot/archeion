# The bucket comes from `-backend-config="bucket=archeion-tfstate-<account id>"`, so the account id stays out of
# the repository. The first apply runs with this file set aside, the state kept locally until the bucket exists;
# `terraform init -migrate-state` then moves it into the bucket.
terraform {
  backend "s3" {
    key          = "bootstrap/terraform.tfstate"
    region       = "us-east-2"
    encrypt      = true
    use_lockfile = true
  }
}
