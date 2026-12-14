# Lets GitHub Actions trade its job token for AWS credentials. AWS checks GitHub's certificate itself, so no
# thumbprint is kept here.
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}
