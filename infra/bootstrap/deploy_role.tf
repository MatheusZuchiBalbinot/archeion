# The role the Deploy workflow assumes when a release tag is pushed: it pushes the API image to ECR, publishes the web
# app for the machine to serve, and has the machine run both through Session Manager. Like the infra role, it lives in
# this stack, out of reach of any job.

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

data "aws_iam_policy_document" "deploy" {
  statement {
    sid       = "RegistryLogin"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid = "PushTheApiImage"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:BatchGetImage",
      "ecr:CompleteLayerUpload",
      "ecr:DescribeImages",
      "ecr:GetDownloadUrlForLayer",
      "ecr:InitiateLayerUpload",
      "ecr:PutImage",
      "ecr:UploadLayerPart",
    ]
    resources = ["arn:aws:ecr:${var.region}:${local.account_id}:repository/${module.names.api_repository}"]
  }

  statement {
    sid       = "FindTheMachine"
    actions   = ["ec2:DescribeInstances"]
    resources = ["*"]
  }

  # The release document alone, and only on the API machine: no other command can be sent with this role.
  statement {
    sid       = "RunTheRelease"
    actions   = ["ssm:SendCommand"]
    resources = [aws_ssm_document.release.arn]
  }

  statement {
    sid       = "OnTheApiMachine"
    actions   = ["ssm:SendCommand"]
    resources = ["arn:aws:ec2:${var.region}:${local.account_id}:instance/*"]

    condition {
      test     = "StringEquals"
      variable = "ssm:resourceTag/Name"
      values   = [module.names.api_machine]
    }
  }

  # The web app's files, which the machine copies for Caddy at the release.
  statement {
    sid       = "ListTheSite"
    actions   = ["s3:ListBucket"]
    resources = ["arn:aws:s3:::${module.names.bucket_prefixes.web}-*"]
  }

  statement {
    sid       = "PublishTheSite"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["arn:aws:s3:::${module.names.bucket_prefixes.web}-*/*"]
  }

  # Where to publish it, the files' origin it is built with and the app's address to check it at, kept by Terraform.
  statement {
    sid       = "SiteParameters"
    actions   = ["ssm:GetParameter", "ssm:GetParameters"]
    resources = ["arn:aws:ssm:${var.region}:${local.account_id}:parameter${module.names.parameter_paths.web}/*"]
  }

  statement {
    sid       = "ReadTheResult"
    actions   = ["ssm:GetCommandInvocation", "ssm:ListCommandInvocations"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "deploy" {
  name   = "release"
  role   = aws_iam_role.deploy.id
  policy = data.aws_iam_policy_document.deploy.json
}
