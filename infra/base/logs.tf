# The containers' output, sent by Docker's awslogs driver. Kept for log_retention_days.
resource "aws_cloudwatch_log_group" "containers" {
  for_each = toset(local.logged_containers)

  name              = "${module.names.log_group_path}/${each.key}"
  retention_in_days = local.log_retention_days
}
