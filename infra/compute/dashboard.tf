# One screen for the app: what visitors get from the API, then the machine under it. Versioned here, so a widget
# changed in the console comes back on the next apply.
locals {
  dashboard_region = var.region
  machine_id       = aws_instance.api.id

  requests_metric      = [local.api_namespace, "duration_ms", { stat = "SampleCount", label = "Requests" }]
  server_errors_metric = [local.api_namespace, "server_errors", { stat = "Sum", label = "Server errors" }]
  latency_p50_metric   = [local.api_namespace, "duration_ms", { stat = "p50", label = "p50" }]
  latency_p95_metric   = [local.api_namespace, "duration_ms", { stat = "p95", label = "p95" }]
  latency_p99_metric   = [local.api_namespace, "duration_ms", { stat = "p99", label = "p99" }]

  cpu_metric         = ["AWS/EC2", "CPUUtilization", "InstanceId", local.machine_id, { label = "CPU %" }]
  cpu_credits_metric = ["AWS/EC2", "CPUCreditBalance", "InstanceId", local.machine_id, { label = "CPU credits" }]

  disk_used_metrics = [
    for mount in local.watched_mounts :
    [module.names.metric_namespaces.machine, "disk_used_percent", "mount", mount, { label = mount }]
  ]

  latency_target_line = { label = "Target", value = local.latency_target_ms }
  disk_full_line      = { label = "Alarm", value = local.disk_full_percent }

  dashboard_widgets = [
    { title = "Requests and server errors", metrics = [local.requests_metric, local.server_errors_metric], annotations = {} },
    {
      title       = "API latency (ms)"
      metrics     = [local.latency_p50_metric, local.latency_p95_metric, local.latency_p99_metric]
      annotations = { horizontal = [local.latency_target_line] }
    },
    { title = "Machine CPU", metrics = [local.cpu_metric, local.cpu_credits_metric], annotations = {} },
    { title = "Disks used (%)", metrics = local.disk_used_metrics, annotations = { horizontal = [local.disk_full_line] } },
  ]

  widget_width    = 12
  widget_height   = 6
  widgets_per_row = 2
}

resource "aws_cloudwatch_dashboard" "app" {
  dashboard_name = local.project

  dashboard_body = jsonencode({
    widgets = [
      for index, widget in local.dashboard_widgets : {
        type   = "metric"
        width  = local.widget_width
        height = local.widget_height
        x      = (index % local.widgets_per_row) * local.widget_width
        y      = floor(index / local.widgets_per_row) * local.widget_height

        properties = {
          title       = widget.title
          region      = local.dashboard_region
          metrics     = widget.metrics
          annotations = widget.annotations
          view        = "timeSeries"
          stat        = "Average"
          period      = local.latency_period_seconds
        }
      }
    ]
  })
}
