locals {
  image_pull_actions = ["ecr:BatchCheckLayerAvailability", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"]
}

data "aws_iam_policy_document" "instance_pull" {
  statement {
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    actions   = local.image_pull_actions
    resources = [aws_ecr_repository.api.arn]
  }
}

resource "aws_iam_role_policy" "instance_pull" {
  name   = "pull-api-image"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_pull.json
}
