# The emails' sender, which SES must have verified. Set in the console, so no address lands in the repository or a log.
resource "aws_ssm_parameter" "email_from" {
  #checkov:skip=CKV2_AWS_34:the sender address, not a secret
  name        = "${module.names.parameter_paths.api}/email-from"
  description = "The sender of the account emails, an identity verified in SES"
  type        = "String"
  value       = local.placeholder_email_sender

  lifecycle {
    ignore_changes = [value]
  }
}
