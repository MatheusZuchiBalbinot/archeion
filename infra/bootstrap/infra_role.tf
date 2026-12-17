# The role the Infra workflow assumes. It lives in this stack, which only a person applies, so no job can widen it.

data "aws_iam_policy_document" "infra_assume" {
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

    # Only jobs of the infra environment, which waits for an approval.
    condition {
      test     = "StringEquals"
      variable = "${local.github_token_host}:sub"
      values   = ["${local.github_subject}:environment:infra"]
    }
  }
}

resource "aws_iam_role" "infra" {
  name                 = "github-actions-${local.project}-infra"
  description          = "Assumed by GitHub Actions to apply the base, edge and compute stacks"
  assume_role_policy   = data.aws_iam_policy_document.infra_assume.json
  max_session_duration = local.workflow_session_seconds
}

resource "aws_iam_role_policy_attachment" "infra_ec2" {
  role       = aws_iam_role.infra.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonEC2FullAccess"
}
