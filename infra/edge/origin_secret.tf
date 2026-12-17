# Caddy sends it with every request, so the API answers only what came through Caddy and trusts the client address it
# passes on for the rate limits.
resource "random_password" "origin_secret" {
  length  = local.origin_secret_length
  special = false
}

resource "aws_ssm_parameter" "origin_secret" {
  name        = "${module.names.parameter_paths.api}/origin-secret"
  description = "The x-origin-verify header Caddy sends to the API"
  type        = "SecureString"
  value       = random_password.origin_secret.result
}
