data "aws_caller_identity" "current" {}

locals {
  # GitHub names the repository in its tokens with the owner's and the repository's ids as well, so a repository
  # created later under the same name cannot assume these roles.
  github_subject = "repo:MatheusZuchiBalbinot@104937774/archeion@1448814133"
  account_id     = data.aws_caller_identity.current.account_id
}
