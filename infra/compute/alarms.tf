# A failure of AWS's hardware: the machine moves to another host, with its disks and its address.
resource "aws_cloudwatch_metric_alarm" "system_check" {
  alarm_name          = "${module.names.api_machine}-system-check"
  alarm_description   = "AWS's side of the API machine failed; it is recovered onto another host"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_System"
  dimensions          = { InstanceId = aws_instance.api.id }
  statistic           = "Maximum"
  period              = local.status_check_period_seconds
  evaluation_periods  = local.system_check_failures
  threshold           = local.status_check_failed
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:recover"]
}

# The machine itself stopped answering (out of memory, a stuck kernel): a reboot.
resource "aws_cloudwatch_metric_alarm" "instance_check" {
  alarm_name          = "${module.names.api_machine}-instance-check"
  alarm_description   = "The API machine stopped answering its status check; it is rebooted"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_Instance"
  dimensions          = { InstanceId = aws_instance.api.id }
  statistic           = "Maximum"
  period              = local.status_check_period_seconds
  evaluation_periods  = local.instance_check_failures
  threshold           = local.status_check_failed
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:reboot"]
}
