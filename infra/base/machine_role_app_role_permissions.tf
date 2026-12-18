# The machine hands the API and the worker the narrower app role. No container reaches the machine's own role.
data "aws_iam_policy_document" "instance_app_role" {
  statement {
    actions   = ["sts:AssumeRole"]
    resources = [aws_iam_role.app.arn]
  }
}

resource "aws_iam_role_policy" "instance_app_role" {
  name   = "hand-out-the-app-role"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_app_role.json
}
