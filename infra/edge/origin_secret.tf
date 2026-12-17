# Proves to the API that a request came through the front door, Caddy on the machine: only then does it answer, in
# production, and take the viewer's address at its word for the rate limits. Caddy sends it as a header, read from
# Parameter Store before each release.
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
