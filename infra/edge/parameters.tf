# What the Deploy workflow needs to build the site, publish it for the machine and check it from outside.
resource "aws_ssm_parameter" "web" {
  for_each = {
    app-origin   = local.app_origin
    bucket       = local.site.name
    files-origin = local.files_origin
  }

  name  = "${module.names.parameter_paths.web}/${each.key}"
  type  = "String"
  value = each.value
}
