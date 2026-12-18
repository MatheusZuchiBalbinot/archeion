# The disks' use, every five minutes (disk-metrics.sh), in the machine's own namespace only.
data "aws_iam_policy_document" "instance_metrics" {
  statement {
    actions   = ["cloudwatch:PutMetricData"]
    resources = ["*"]

    condition {
      test     = "StringEquals"
      variable = "cloudwatch:namespace"
      values   = [module.names.metric_namespaces.machine]
    }
  }
}

resource "aws_iam_role_policy" "instance_metrics" {
  name   = "metrics"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_metrics.json
}
