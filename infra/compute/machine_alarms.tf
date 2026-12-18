locals {
  system_check_runbook   = "${local.runbooks_url}/archeion-api-system-check.md"
  instance_check_runbook = "${local.runbooks_url}/archeion-api-instance-check.md"
  disk_runbook           = "${local.runbooks_url}/archeion-api-disk.md"
}

# AWS's hardware failed: the machine moves to another host, with its disks and its address. Both alarms also tell the
# alarms' topic when they fire and when they clear.
resource "aws_cloudwatch_metric_alarm" "system_check" {
  alarm_name          = "${module.names.api_machine}-system-check"
  alarm_description   = "AWS's side of the API machine failed; it is recovered onto another host. ${local.system_check_runbook}"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_System"
  dimensions          = { InstanceId = aws_instance.api.id }
  statistic           = "Maximum"
  period              = local.status_check_period_seconds
  evaluation_periods  = local.system_check_failures
  threshold           = local.status_check_failed
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:recover", local.base.alarm_topic_arn]
  ok_actions          = [local.base.alarm_topic_arn]
}

# The machine stopped answering (out of memory, a stuck kernel): a reboot.
resource "aws_cloudwatch_metric_alarm" "instance_check" {
  alarm_name          = "${module.names.api_machine}-instance-check"
  alarm_description   = "The API machine stopped answering its status check; it is rebooted. ${local.instance_check_runbook}"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_Instance"
  dimensions          = { InstanceId = aws_instance.api.id }
  statistic           = "Maximum"
  period              = local.status_check_period_seconds
  evaluation_periods  = local.instance_check_failures
  threshold           = local.status_check_failed
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:reboot", local.base.alarm_topic_arn]
  ok_actions          = [local.base.alarm_topic_arn]
}

# A disk filling up, the usual incident of a single machine (disk-metrics.sh).
resource "aws_cloudwatch_metric_alarm" "disk_full" {
  for_each = toset(local.watched_mounts)

  alarm_name          = "${module.names.api_machine}-disk-${each.key == "/" ? "system" : "data"}"
  alarm_description   = "The ${each.key} disk is over ${local.disk_full_percent}% full. ${local.disk_runbook}"
  namespace           = module.names.metric_namespaces.machine
  metric_name         = "disk_used_percent"
  dimensions          = { mount = each.key }
  statistic           = "Maximum"
  period              = local.disk_metric_period_seconds
  evaluation_periods  = local.disk_full_readings
  threshold           = local.disk_full_percent
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "missing"
  alarm_actions       = [local.base.alarm_topic_arn]
  ok_actions          = [local.base.alarm_topic_arn]
}
