# A failure of AWS's hardware: the machine moves to another host, with its disks and its address.
resource "aws_cloudwatch_metric_alarm" "system_check" {
  alarm_name          = "archeion-api-system-check"
  alarm_description   = "AWS's side of the API machine failed; it is recovered onto another host"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_System"
  dimensions          = { InstanceId = aws_instance.api.id }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 2
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:recover"]
}

# The machine itself stopped answering (out of memory, a stuck kernel): a reboot.
resource "aws_cloudwatch_metric_alarm" "instance_check" {
  alarm_name          = "archeion-api-instance-check"
  alarm_description   = "The API machine stopped answering its status check; it is rebooted"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_Instance"
  dimensions          = { InstanceId = aws_instance.api.id }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 3
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:reboot"]
}
