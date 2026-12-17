# The role the Deploy workflow assumes for a release tag. Like the infra role, it lives out of any job's reach.

data "aws_iam_policy_document" "deploy_assume" {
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

    # Only jobs of the production environment, which accepts nothing but release tags.
    condition {
      test     = "StringEquals"
      variable = "${local.github_token_host}:sub"
      values   = ["${local.github_subject}:environment:production"]
    }
  }
}

resource "aws_iam_role" "deploy" {
  name                 = "github-actions-${local.project}-deploy"
  description          = "Assumed by GitHub Actions to release a tag of the API"
  assume_role_policy   = data.aws_iam_policy_document.deploy_assume.json
  max_session_duration = local.workflow_session_seconds
}
