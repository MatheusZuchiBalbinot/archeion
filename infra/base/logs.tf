# The containers' output, sent by Docker's awslogs driver. Two weeks are enough to look into a problem.
resource "aws_cloudwatch_log_group" "containers" {
  for_each = toset(["api", "worker"])

  name              = "/archeion/${each.key}"
  retention_in_days = 14
}
