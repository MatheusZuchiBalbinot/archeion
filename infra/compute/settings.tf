# Portainer's admin password, which the machine reads at each release. Read it in the console, under Parameter Store.
resource "random_password" "portainer" {
  length  = 32
  special = false
}

resource "aws_ssm_parameter" "portainer_password" {
  name        = "/archeion/api/portainer-password"
  description = "The admin password of Portainer on the API machine"
  type        = "SecureString"
  value       = random_password.portainer.result
}

# The emails' sender, which SES must have verified. Its value is set in the console, so no address is written in this
# public repository or in a workflow's log; until then the emails fail in the worker's log.
resource "aws_ssm_parameter" "email_from" {
  name        = "/archeion/api/email-from"
  description = "The sender of the account emails, an identity verified in SES"
  type        = "String"
  value       = "Archeion <no-reply@example.com>"

  lifecycle {
    ignore_changes = [value]
  }
}
