# Lets GitHub Actions trade its job token for AWS credentials. AWS checks GitHub's certificate itself, so no
# thumbprint is kept here.
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://${local.github_token_host}"
  client_id_list = [local.github_token_audience]
}
