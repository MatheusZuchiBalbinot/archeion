# Where the alarms and the machine's failed jobs send their notices. Whoever reads them subscribes by hand, in the
# console, so no address lives in the repository; a new subscription waits for its confirmation link.
resource "aws_sns_topic" "alarms" {
  #checkov:skip=CKV_AWS_26:CloudWatch alarms cannot publish to a topic under the AWS managed key, and notices hold no personal data
  name = module.names.alarm_topic
}

data "aws_iam_policy_document" "alarms_topic" {
  statement {
    sid       = "AlarmsOfThisAccount"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alarms.arn]

    principals {
      type        = "Service"
      identifiers = ["cloudwatch.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [local.account_id]
    }
  }
}

data "aws_iam_policy_document" "budget_notices" {
  statement {
    sid       = "BudgetsOfThisAccount"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alarms.arn]

    principals {
      type        = "Service"
      identifiers = ["budgets.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [local.account_id]
    }
  }
}

data "aws_iam_policy_document" "alarms_topic_access" {
  source_policy_documents = [
    data.aws_iam_policy_document.alarms_topic.json,
    data.aws_iam_policy_document.budget_notices.json,
  ]
}

resource "aws_sns_topic_policy" "alarms" {
  arn    = aws_sns_topic.alarms.arn
  policy = data.aws_iam_policy_document.alarms_topic_access.json
}

# The machine reads the topic from here, beside its other settings, so its boot settings never change for it.
resource "aws_ssm_parameter" "alarm_topic" {
  #checkov:skip=CKV2_AWS_34:a topic ARN, not a secret
  name        = "${module.names.parameter_paths.api}/alarm-topic"
  description = "The topic the API machine notifies when a job of its own fails"
  type        = "String"
  value       = aws_sns_topic.alarms.arn
}
