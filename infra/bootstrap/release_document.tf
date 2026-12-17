# The one thing the Deploy workflow may have the machine do: run its release script with a version, which Session
# Manager checks against the pattern before anything runs.
resource "aws_ssm_document" "release" {
  name            = module.names.release_document
  document_type   = "Command"
  document_format = "YAML"

  content = yamlencode({
    schemaVersion = "2.2"
    description   = "Puts a release of Archeion on the API machine"
    parameters = {
      version = {
        type           = "String"
        description    = "The release tag, like v1.2.3"
        allowedPattern = local.release_tag_pattern
      }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "release"
      inputs = {
        timeoutSeconds = tostring(local.release_timeout_seconds)
        runCommand     = ["${module.names.machine_home}/bin/release.sh {{ version }}"]
      }
    }]
  })
}
