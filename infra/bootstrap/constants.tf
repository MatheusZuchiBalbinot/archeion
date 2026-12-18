module "names" {
  source = "../modules/names"
}

locals {
  project = module.names.project

  # With the owner's and the repository's ids, so a repository created later under the same name matches nothing.
  github_subject        = "repo:MatheusZuchiBalbinot@104937774/archeion@1448814133"
  github_token_host     = "token.actions.githubusercontent.com"
  github_token_audience = "sts.amazonaws.com"

  # The stacks the Infra workflow applies; this one is not among them.
  workflow_stacks = ["base", "edge", "compute"]

  # The Infra workflow's plan runs on main, before any approval.
  plan_subject = "${local.github_subject}:ref:refs/heads/main"

  # An hour covers the longest job, a release waiting on the machine.
  workflow_session_seconds = 3600

  # The machine's time to put a release in place: release.sh's waits fit in it, and the Deploy workflow waits as long.
  release_timeout_seconds = 900
  release_tag_pattern     = "^v[0-9]+\\.[0-9]+\\.[0-9]+$"

  # A new machine's boot, then the update itself.
  machine_update_timeout_seconds = 1200

  budget_spent_percentages   = [50, 80, 100]
  budget_forecast_percentage = 100

  state_version_retention_days = 90
  incomplete_upload_abort_days = 1
}
