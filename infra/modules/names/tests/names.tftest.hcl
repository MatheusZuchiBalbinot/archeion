# The names every stack agrees on through this module, and the few that the workflows, the scripts and the API repeat
# as literals because they cannot load it. A rename here that misses one of them fails this test.

run "names_follow_the_project" {
  command = plan

  assert {
    condition     = alltrue([for prefix in values(output.bucket_prefixes) : startswith(prefix, "${output.project}-")])
    error_message = "Every bucket starts with the project's name, which the infra role's permissions match on."
  }

  # With the random suffix base adds: a dash and eight hex characters.
  assert {
    condition     = alltrue([for prefix in values(output.bucket_prefixes) : length("${prefix}-0123abcd") <= 63])
    error_message = "A bucket's name, with its random suffix, has to fit in S3's 63 characters."
  }

  assert {
    condition     = !startswith(output.permissions_boundary, "${output.project}-")
    error_message = "The boundary's name stays outside the pattern of the roles the Infra workflow may change."
  }

  assert {
    condition     = alltrue([for path in values(output.parameter_paths) : startswith(path, "/${output.project}")])
    error_message = "Every Parameter Store path is under the project's, which the roles' permissions match on."
  }
}

run "the_workflows_repeat_the_same_names" {
  command = plan

  assert {
    condition = alltrue([
      for workflow in ["infra-plan.yml", "infra-apply.yml"] : alltrue([
        strcontains(file("../../../.github/workflows/${workflow}"), "STATE_BUCKET_PREFIX: ${output.state_bucket_prefix}\n"),
        strcontains(file("../../../.github/workflows/${workflow}"), "API_MACHINE: ${output.api_machine}\n"),
        strcontains(file("../../../.github/workflows/${workflow}"), "MACHINE_UPDATE_DOCUMENT: ${output.machine_update_document}\n"),
        strcontains(file("../../../.github/workflows/${workflow}"), "MACHINE_FILES_BUNDLE: ${output.machine_files_bundle}\n"),
      ])
    ])
    error_message = "The Infra workflows' names differ from infra/modules/names."
  }

  assert {
    condition = alltrue([
      strcontains(file("../../../.github/workflows/deploy-image.yml"), "REPOSITORY: ${output.api_repository}\n"),
      strcontains(file("../../../.github/workflows/deploy-release.yml"), "REPOSITORY: ${output.api_repository}\n"),
      strcontains(file("../../../.github/workflows/deploy-release.yml"), "API_MACHINE: ${output.api_machine}\n"),
      strcontains(file("../../../.github/workflows/deploy-release.yml"), "RELEASE_DOCUMENT: ${output.release_document}\n"),
      strcontains(file("../../../.github/workflows/deploy-release.yml"), "WEB_PARAMETERS: ${output.parameter_paths.web}\n"),
      strcontains(file("../../../.github/workflows/deploy-site.yml"), "WEB_PARAMETERS: ${output.parameter_paths.web}\n"),
    ])
    error_message = "The Deploy workflows' names differ from infra/modules/names."
  }
}

run "the_scripts_and_the_api_repeat_the_same_names" {
  command = plan

  assert {
    condition     = strcontains(file("../../../infra/bootstrap/apply.sh"), "readonly STATE_BUCKET_PREFIX=${output.state_bucket_prefix}\n")
    error_message = "infra/bootstrap/apply.sh names the state bucket differently."
  }

  assert {
    condition     = strcontains(file("../../../deploy/aws/opt/archeion/lib/machine.sh"), "readonly HOME_DIR=${output.machine_home}\n")
    error_message = "The machine's scripts live somewhere else than machine_home."
  }

  assert {
    condition     = strcontains(file("../../../deploy/aws/opt/archeion/bin/disk-metrics.sh"), "readonly METRIC_NAMESPACE=${output.metric_namespaces.machine}\n")
    error_message = "disk-metrics.sh sends to another namespace than the disk alarm watches."
  }

  assert {
    condition     = strcontains(file("../../../apps/api/src/interfaces/http/requestMetrics.ts"), "const METRIC_NAMESPACE = '${output.metric_namespaces.api}';")
    error_message = "requestMetrics.ts writes to another namespace than the API's alarms watch."
  }
}
