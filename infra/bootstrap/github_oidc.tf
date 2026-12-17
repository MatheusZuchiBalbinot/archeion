# GitHub's job tokens, traded for AWS credentials. AWS checks GitHub's certificate itself: no thumbprint here.
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://${local.github_token_host}"
  client_id_list = [local.github_token_audience]
}
