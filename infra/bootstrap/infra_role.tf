# The role GitHub Actions assumes to plan and apply the base, edge and compute stacks. It lives in this stack, which
# only a person applies, so a job cannot widen its own permissions.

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

    # Only jobs of the infra environment, which runs from main and waits for an approval.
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

# The network and the machines.
resource "aws_iam_role_policy_attachment" "infra_ec2" {
  role       = aws_iam_role.infra.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonEC2FullAccess"
}

data "aws_iam_policy_document" "infra" {
  statement {
    sid       = "StateList"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.state.arn]
  }

  # The states of the stacks it applies, with their lock files. This stack's own state stays out of reach.
  statement {
    sid       = "StateObjects"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = [for stack in local.workflow_stacks : "${aws_s3_bucket.state.arn}/${stack}/*"]
  }

  # The public parameter that names the latest Amazon Linux image.
  statement {
    sid       = "ImageParameter"
    actions   = ["ssm:GetParameter", "ssm:GetParameters"]
    resources = ["arn:aws:ssm:${var.region}::parameter${module.names.machine_image_parameters}/*"]
  }

  # The project's roles, always with the boundary on them.
  statement {
    sid = "ProjectRolesWithBoundary"
    actions = [
      "iam:CreateRole",
      "iam:PutRolePermissionsBoundary",
      "iam:AttachRolePolicy",
      "iam:DetachRolePolicy",
      "iam:PutRolePolicy",
      "iam:DeleteRolePolicy",
    ]
    resources = ["arn:aws:iam::${local.account_id}:role/${local.project}-*"]

    condition {
      test     = "StringEquals"
      variable = "iam:PermissionsBoundary"
      values   = [aws_iam_policy.boundary.arn]
    }
  }

  statement {
    sid = "ProjectRoles"
    actions = [
      "iam:GetRole",
      "iam:GetRolePolicy",
      "iam:ListRolePolicies",
      "iam:ListAttachedRolePolicies",
      "iam:ListInstanceProfilesForRole",
      "iam:ListRoleTags",
      "iam:TagRole",
      "iam:UntagRole",
      "iam:UpdateRole",
      "iam:UpdateRoleDescription",
      "iam:UpdateAssumeRolePolicy",
      "iam:DeleteRole",
      "iam:PassRole",
    ]
    resources = ["arn:aws:iam::${local.account_id}:role/${local.project}-*"]
  }

  # The project's image registries.
  statement {
    sid       = "ProjectRegistries"
    actions   = ["ecr:*"]
    resources = ["arn:aws:ecr:${var.region}:${local.account_id}:repository/${local.project}-*"]
  }

  # The site's, the files' and the backups' buckets; the state's bucket matches none of these names.
  statement {
    sid     = "ProjectBuckets"
    actions = ["s3:*"]
    resources = flatten([
      for role in ["web", "files", "backups"] :
      ["arn:aws:s3:::${module.names.bucket_prefixes[role]}-*", "arn:aws:s3:::${module.names.bucket_prefixes[role]}-*/*"]
    ])
  }

  # CloudFront, parked until the account is verified: the edge stack had a distribution with its policies and function,
  # and needs this to take down what is left of them.
  statement {
    sid       = "Cdn"
    actions   = ["cloudfront:*"]
    resources = ["*"]
  }

  # The settings the machine and the release read at run time: the origin secret, the site's bucket.
  statement {
    sid = "ProjectParameters"
    actions = [
      "ssm:PutParameter",
      "ssm:GetParameter",
      "ssm:GetParameters",
      "ssm:DeleteParameter",
      "ssm:AddTagsToResource",
      "ssm:RemoveTagsFromResource",
      "ssm:ListTagsForResource",
    ]
    resources = ["arn:aws:ssm:${var.region}:${local.account_id}:parameter${module.names.parameter_paths.project}/*"]
  }

  statement {
    sid       = "ListProjectResources"
    actions   = ["ssm:DescribeParameters", "logs:DescribeLogGroups", "cloudwatch:DescribeAlarms"]
    resources = ["*"]
  }

  statement {
    sid       = "ProjectLogs"
    actions   = ["logs:*"]
    resources = ["arn:aws:logs:${var.region}:${local.account_id}:log-group:${module.names.log_group_path}/*"]
  }

  statement {
    sid = "ProjectAlarms"
    actions = [
      "cloudwatch:PutMetricAlarm",
      "cloudwatch:DeleteAlarms",
      "cloudwatch:TagResource",
      "cloudwatch:UntagResource",
      "cloudwatch:ListTagsForResource",
    ]
    resources = ["arn:aws:cloudwatch:${var.region}:${local.account_id}:alarm:${local.project}-*"]
  }

  # An alarm that reboots or recovers the machine acts through this role, which AWS creates the first time.
  statement {
    sid       = "AlarmActionsRole"
    actions   = ["iam:CreateServiceLinkedRole"]
    resources = ["arn:aws:iam::${local.account_id}:role/aws-service-role/events.amazonaws.com/*"]

    condition {
      test     = "StringEquals"
      variable = "iam:AWSServiceName"
      values   = ["events.amazonaws.com"]
    }
  }

  statement {
    sid       = "ProjectInstanceProfiles"
    actions   = ["iam:*InstanceProfile*"]
    resources = ["arn:aws:iam::${local.account_id}:instance-profile/${local.project}-*"]
  }

  statement {
    sid       = "KeepTheBoundary"
    effect    = "Deny"
    actions   = ["iam:DeleteRolePermissionsBoundary"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "infra" {
  name   = "terraform"
  role   = aws_iam_role.infra.id
  policy = data.aws_iam_policy_document.infra.json
}
