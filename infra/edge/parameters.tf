# What the Deploy workflow needs to publish the site and check it.
resource "aws_ssm_parameter" "web" {
  for_each = {
    app-origin      = local.app_origin
    bucket          = local.site.name
    distribution-id = aws_cloudfront_distribution.app.id
    files-origin    = local.files_origin
  }

  name  = "/archeion/web/${each.key}"
  type  = "String"
  value = each.value
}
