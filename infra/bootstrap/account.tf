data "aws_caller_identity" "current" {}

locals {
  # From the credentials: the account id is never written in the repository.
  account_id = data.aws_caller_identity.current.account_id

  ecr_arn_start  = "arn:aws:ecr:${var.region}:${local.account_id}"
  ssm_arn_start  = "arn:aws:ssm:${var.region}:${local.account_id}"
  logs_arn_start = "arn:aws:logs:${var.region}:${local.account_id}"

  alarm_topic_arn = "arn:aws:sns:${var.region}:${local.account_id}:${module.names.alarm_topic}"
}
