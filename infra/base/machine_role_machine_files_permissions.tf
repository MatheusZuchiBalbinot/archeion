# The bundle of the machine files, by version, as the machine's update fetches it.
data "aws_iam_policy_document" "instance_machine_files" {
  statement {
    actions   = ["s3:GetObject", "s3:GetObjectVersion"]
    resources = ["${aws_s3_bucket.project["machine"].arn}/${module.names.machine_files_bundle}"]
  }
}

resource "aws_iam_role_policy" "instance_machine_files" {
  name   = "machine-files"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.instance_machine_files.json
}
