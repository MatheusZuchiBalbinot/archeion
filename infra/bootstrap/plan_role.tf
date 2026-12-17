# The role the Infra workflow plans with, before anyone approves: it reads, and changes nothing. Only a job running from
# main may assume it, so only merged code ever does.

data "aws_iam_policy_document" "plan_assume" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "${local.github_token_host}:aud"
      values   = [local.github_token_audience]
    }

    condition {
      test     = "StringEquals"
      variable = "${local.github_token_host}:sub"
      values   = [local.plan_subject]
    }
  }
}

resource "aws_iam_role" "plan" {
  name                 = "github-actions-${local.project}-plan"
  description          = "Assumed by GitHub Actions to plan the base, edge and compute stacks"
  assume_role_policy   = data.aws_iam_policy_document.plan_assume.json
  max_session_duration = local.workflow_session_seconds
}

resource "aws_iam_role_policy_attachment" "plan_read_only" {
  role       = aws_iam_role.plan.name
  policy_arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
}
