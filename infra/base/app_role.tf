# The role the API and the worker run with. The machine's role assumes it and hands its credentials to their
# containers (deploy/aws/opt/archeion/bin/app-credentials.sh), so a compromised container gets this one alone.

data "aws_iam_policy_document" "app_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "AWS"
      identifiers = [aws_iam_role.instance.arn]
    }
  }
}

resource "aws_iam_role" "app" {
  name               = "${local.project}-app"
  description        = "The API's and the worker's role, handed to them by the API machine"
  assume_role_policy = data.aws_iam_policy_document.app_assume.json

  # Without it, the Infra workflow may not change the role.
  permissions_boundary = "${local.account_arn}:policy/${module.names.permissions_boundary}"
}
