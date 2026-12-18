# A notice to the alarms' topic when a job of its own, such as the backup, fails.
data "aws_iam_policy_document" "instance_alarms" {
  statement {
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alarms.arn]
  }
}

resource "aws_iam_role_policy" "instance_alarms" {
  name   = "alarms"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_alarms.json
}
