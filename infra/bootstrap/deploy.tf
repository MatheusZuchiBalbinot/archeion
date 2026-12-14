# The role the Deploy workflow assumes when a release tag is pushed: it pushes the API image to ECR, has the machine
# run it through Session Manager, and publishes the web app behind CloudFront. Like the infra role, it lives in this
# stack, out of reach of any job.

data "aws_iam_policy_document" "deploy_assume" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    # Only jobs of the production environment, which accepts nothing but release tags.
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["${local.github_subject}:environment:production"]
    }
  }
}

resource "aws_iam_role" "deploy" {
  name                 = "github-actions-archeion-deploy"
  description          = "Assumed by GitHub Actions to release a tag of the API"
  assume_role_policy   = data.aws_iam_policy_document.deploy_assume.json
  max_session_duration = 3600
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
    resources = ["arn:aws:ecr:${var.region}:${local.account_id}:repository/archeion-api"]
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
      values   = ["archeion-api"]
    }
  }

  # The web app's files, and the distribution's cache of them.
  statement {
    sid       = "ListTheSite"
    actions   = ["s3:ListBucket"]
    resources = ["arn:aws:s3:::archeion-web-*"]
  }

  statement {
    sid       = "PublishTheSite"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["arn:aws:s3:::archeion-web-*/*"]
  }

  statement {
    sid       = "RefreshTheSite"
    actions   = ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation"]
    resources = ["arn:aws:cloudfront::${local.account_id}:distribution/*"]
  }

  # Where to publish it: the site's bucket, the distribution and the files' origin, kept by Terraform.
  statement {
    sid       = "SiteParameters"
    actions   = ["ssm:GetParameter", "ssm:GetParameters"]
    resources = ["arn:aws:ssm:${var.region}:${local.account_id}:parameter/archeion/web/*"]
  }

  statement {
    sid       = "ReadTheResult"
    actions   = ["ssm:GetCommandInvocation", "ssm:ListCommandInvocations"]
    resources = ["*"]
  }
}

# The one thing the Deploy workflow may have the machine do: run its release script with a version, which Session
# Manager checks against the pattern before anything runs.
resource "aws_ssm_document" "release" {
  name            = "archeion-release"
  document_type   = "Command"
  document_format = "YAML"

  content = yamlencode({
    schemaVersion = "2.2"
    description   = "Puts a release of Archeion on the API machine"
    parameters = {
      version = {
        type           = "String"
        description    = "The release tag, like v1.2.3"
        allowedPattern = "^v[0-9]+\\.[0-9]+\\.[0-9]+$"
      }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "release"
      inputs = {
        timeoutSeconds = "900"
        runCommand     = ["/opt/archeion/bin/release.sh {{ version }}"]
      }
    }]
  })
}

resource "aws_iam_role_policy" "deploy" {
  name   = "release"
  role   = aws_iam_role.deploy.id
  policy = data.aws_iam_policy_document.deploy.json
}
