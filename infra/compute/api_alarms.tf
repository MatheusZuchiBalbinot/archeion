# What a visitor feels, from the API's own request lines (requestMetrics.ts), for the API as a whole.
locals {
  api_namespace = module.names.metric_namespaces.api

  fast_burn_error_percent = local.error_budget_percent * local.fast_burn_rate

  errors_runbook  = "${local.runbooks_url}/archeion-api-errors.md"
  latency_runbook = "${local.runbooks_url}/archeion-api-latency.md"
}

resource "aws_cloudwatch_metric_alarm" "api_errors" {
  alarm_name          = "${module.names.api_machine}-errors"
  alarm_description   = "An hour of server errors burned the month's error budget too fast. ${local.errors_runbook}"
  comparison_operator = "GreaterThanThreshold"
  threshold           = local.fast_burn_error_percent
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [local.base.alarm_topic_arn]
  ok_actions          = [local.base.alarm_topic_arn]

  metric_query {
    id          = "error_rate"
    label       = "Server errors, % of requests"
    expression  = "IF(requests >= ${local.minimum_requests_per_hour}, 100 * errors / requests, 0)"
    return_data = true
  }

  metric_query {
    id = "errors"

    metric {
      namespace   = local.api_namespace
      metric_name = "server_errors"
      stat        = "Sum"
      period      = local.burn_window_seconds
    }
  }

  metric_query {
    id = "requests"

    metric {
      namespace   = local.api_namespace
      metric_name = "duration_ms"
      stat        = "SampleCount"
      period      = local.burn_window_seconds
    }
  }
}

resource "aws_cloudwatch_metric_alarm" "api_latency" {
  alarm_name                            = "${module.names.api_machine}-latency"
  alarm_description                     = "The API's ${local.latency_percentile} stayed above ${local.latency_target_ms} ms. ${local.latency_runbook}"
  namespace                             = local.api_namespace
  metric_name                           = "duration_ms"
  extended_statistic                    = local.latency_percentile
  period                                = local.latency_period_seconds
  evaluation_periods                    = local.slow_periods
  threshold                             = local.latency_target_ms
  comparison_operator                   = "GreaterThanThreshold"
  treat_missing_data                    = "notBreaching"
  evaluate_low_sample_count_percentiles = "ignore"
  alarm_actions                         = [local.base.alarm_topic_arn]
  ok_actions                            = [local.base.alarm_topic_arn]
}
