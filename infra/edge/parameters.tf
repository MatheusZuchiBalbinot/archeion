# What the Deploy workflow reads to build, publish and check the site.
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
