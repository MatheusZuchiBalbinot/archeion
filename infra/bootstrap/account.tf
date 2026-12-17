data "aws_caller_identity" "current" {}

locals {
  # Read from the credentials: the account id is never written in the repository.
  account_id = data.aws_caller_identity.current.account_id
}
