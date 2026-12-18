# What the Infra workflow may change: the project's resources, always under the permissions boundary.

locals {
  project_parameters_arns = "${local.ssm_arn_start}:parameter${module.names.parameter_paths.project}/*"
  project_log_groups_arns = "${local.logs_arn_start}:log-group:${module.names.log_group_path}/*"
}

data "aws_iam_policy_document" "infra" {
  statement {
    sid       = "StateList"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.state.arn]
  }

  # This stack's own state stays out of reach.
  statement {
    sid       = "StateObjects"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = [for stack in local.workflow_stacks : "${aws_s3_bucket.state.arn}/${stack}/*"]
  }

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

  statement {
    sid       = "ProjectRegistries"
    actions   = ["ecr:*"]
    resources = ["arn:aws:ecr:${var.region}:${local.account_id}:repository/${local.project}-*"]
  }

  # The state's bucket matches none of these names.
  statement {
    sid     = "ProjectBuckets"
    actions = ["s3:*"]
    resources = flatten([
      for prefix in values(module.names.bucket_prefixes) :
      ["arn:aws:s3:::${prefix}-*", "arn:aws:s3:::${prefix}-*/*"]
    ])
  }

  # The update document alone, and only on the API machine.
  statement {
    sid       = "UpdateTheMachineFiles"
    actions   = ["ssm:SendCommand"]
    resources = [aws_ssm_document.machine_update.arn]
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
    sid       = "FollowTheUpdate"
    actions   = ["ssm:GetCommandInvocation"]
    resources = ["*"]
  }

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
    resources = [local.project_parameters_arns]
  }

  statement {
    sid       = "ListProjectResources"
    actions   = ["ssm:DescribeParameters", "logs:DescribeLogGroups", "cloudwatch:DescribeAlarms"]
    resources = ["*"]
  }

  statement {
    sid       = "ProjectLogs"
    actions   = ["logs:*"]
    resources = [local.project_log_groups_arns]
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

  # Dashboards are global: their ARN has no Region.
  statement {
    sid       = "ProjectDashboards"
    actions   = ["cloudwatch:PutDashboard", "cloudwatch:GetDashboard", "cloudwatch:DeleteDashboards"]
    resources = ["arn:aws:cloudwatch::${local.account_id}:dashboard/${local.project}*"]
  }

  # The topic the alarms and the machine's failed jobs notify; whoever reads them subscribes by hand.
  statement {
    sid = "ProjectTopics"
    actions = [
      "sns:CreateTopic",
      "sns:DeleteTopic",
      "sns:SetTopicAttributes",
      "sns:Get*",
      "sns:List*",
      "sns:TagResource",
      "sns:UntagResource",
    ]
    resources = ["arn:aws:sns:${var.region}:${local.account_id}:${local.project}-*"]
  }

  # The role an alarm reboots or recovers the machine through, which AWS creates the first time.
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
