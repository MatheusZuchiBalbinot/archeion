# The month's spending ceiling, with notices on the alarms' topic, which the base stack creates and lets Budgets publish
# to. Here rather than in a workflow's stack: an account-wide setting, and the workflow roles never touch billing.
# No cost allocation tag: the account is linked to a student program's, and only that account may turn tags on.
resource "aws_budgets_budget" "monthly" {
  name         = "${local.project}-monthly"
  budget_type  = "COST"
  limit_amount = var.monthly_budget_usd
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  dynamic "notification" {
    for_each = local.budget_spent_percentages

    content {
      comparison_operator       = "GREATER_THAN"
      threshold                 = notification.value
      threshold_type            = "PERCENTAGE"
      notification_type         = "ACTUAL"
      subscriber_sns_topic_arns = [local.alarm_topic_arn]
    }
  }

  notification {
    comparison_operator       = "GREATER_THAN"
    threshold                 = local.budget_forecast_percentage
    threshold_type            = "PERCENTAGE"
    notification_type         = "FORECASTED"
    subscriber_sns_topic_arns = [local.alarm_topic_arn]
  }
}
