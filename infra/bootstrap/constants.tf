module "names" {
  source = "../modules/names"
}

locals {
  project = module.names.project

  # GitHub names the repository in its tokens with the owner's and the repository's ids as well, so a repository
  # created later under the same name cannot assume these roles.
  github_subject = "repo:MatheusZuchiBalbinot@104937774/archeion@1448814133"

  # Who issues GitHub's job tokens, and the audience they carry when a job trades one for AWS credentials.
  github_token_host     = "token.actions.githubusercontent.com"
  github_token_audience = "sts.amazonaws.com"

  # The stacks the Infra workflow applies. This one is not among them, so no job can widen its own role.
  workflow_stacks = ["base", "edge", "compute"]

  # How long a workflow's credentials last: an hour covers its longest job, a release waiting on the machine.
  workflow_session_seconds = 3600

  # The one parameter the release document takes: a release tag such as v1.2.3.
  release_tag_pattern = "^v[0-9]+\\.[0-9]+\\.[0-9]+$"

  # How long the machine has to put a release in place before Session Manager stops it. The waits of release.sh fit
  # in it, and the Deploy workflow waits for it as long.
  release_timeout_seconds = 900

  # How long an overwritten state can be brought back.
  state_version_retention_days = 90

  # A multipart upload nobody finished is dropped after this.
  incomplete_upload_abort_days = 1
}
