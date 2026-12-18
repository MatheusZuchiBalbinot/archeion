# What the Deploy workflow may do: push the image, publish the site and send the machine the release.

locals {
  api_repository_arn  = "${local.ecr_arn_start}:repository/${module.names.api_repository}"
  web_parameters_arns = "${local.ssm_arn_start}:parameter${module.names.parameter_paths.web}/*"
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
    resources = [local.api_repository_arn]
  }

  statement {
    sid       = "FindTheMachine"
    actions   = ["ec2:DescribeInstances"]
    resources = ["*"]
  }

  # The release document alone, and only on the API machine.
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

  statement {
    sid       = "SiteParameters"
    actions   = ["ssm:GetParameter", "ssm:GetParameters"]
    resources = [local.web_parameters_arns]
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
