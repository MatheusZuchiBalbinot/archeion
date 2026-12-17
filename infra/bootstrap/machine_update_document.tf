# The one thing the Infra workflow may have the machine do: fetch the machine files it published last and put them into
# effect, through the script Terraform wrote at the boot (infra/compute/cloud_init.tf).
resource "aws_ssm_document" "machine_update" {
  name            = module.names.machine_update_document
  document_type   = "Command"
  document_format = "YAML"

  content = yamlencode({
    schemaVersion = "2.2"
    description   = "Puts the latest machine files of Archeion into effect on the API machine"
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "update"
      inputs = {
        timeoutSeconds = tostring(local.machine_update_timeout_seconds)
        runCommand     = ["${module.names.machine_files_script} update"]
      }
    }]
  })
}
