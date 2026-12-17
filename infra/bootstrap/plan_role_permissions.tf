# What the plan role may not read, on top of AWS's read-only policy: any object but the workflow stacks' states and the
# machine files. So no uploaded file, no backup and not this stack's own state.

data "aws_iam_policy_document" "plan" {
  statement {
    sid    = "NoObjectsButStatesAndMachineFiles"
    effect = "Deny"
    actions = [
      "s3:GetObject",
      "s3:GetObjectVersion",
      "s3:GetObjectAttributes",
      "s3:GetObjectVersionAttributes",
      "s3:GetObjectTorrent",
      "s3:GetObjectVersionTorrent",
    ]
    not_resources = concat(
      [for stack in local.workflow_stacks : "${aws_s3_bucket.state.arn}/${stack}/*"],
      ["arn:aws:s3:::${module.names.bucket_prefixes.machine}-*/*"],
    )
  }
}

resource "aws_iam_role_policy" "plan" {
  name   = "no-data"
  role   = aws_iam_role.plan.id
  policy = data.aws_iam_policy_document.plan.json
}
