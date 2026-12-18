locals {
  machine_files_script_source = "${path.module}/../../deploy/aws-boot${module.names.machine_files_script}"

  # boot.env: none of it is a secret.
  boot_settings = {
    ARCHEION_REGION           = var.region
    ARCHEION_API_PARAMETERS   = module.names.parameter_paths.api
    ARCHEION_API_LOG_GROUP    = local.base.log_groups["api"]
    ARCHEION_WORKER_LOG_GROUP = local.base.log_groups["worker"]
    ARCHEION_PUBLIC_IP        = local.base.address.public_ip
    ARCHEION_DATA_VOLUME      = replace(aws_ebs_volume.data.id, "-", "")
    ARCHEION_APP_ORIGIN       = local.edge.app_origin
    ARCHEION_SITE_BUCKET      = local.base.buckets["web"].name
    ARCHEION_FILES_BUCKET     = local.base.buckets["files"].name
    ARCHEION_FILES_ORIGIN     = "https://${local.base.buckets["files"].regional_domain_name}"
    ARCHEION_BACKUPS_BUCKET   = local.base.buckets["backups"].name
    ARCHEION_MACHINE_BUCKET   = local.base.buckets["machine"].name
    ARCHEION_MACHINE_BUNDLE   = module.names.machine_files_bundle
    ARCHEION_IMAGE_REPOSITORY = local.base.api_repository_url
    ARCHEION_APP_ROLE_ARN     = local.base.app_role_arn
    ARCHEION_DEFAULT_RELEASE  = var.default_release
  }

  # Only boot.env and the script that fetches the rest: the machine files come from the bundle the Infra workflow
  # publishes, so changing them updates this machine in place instead of replacing it.
  cloud_config = join("\n", ["#cloud-config", yamlencode({
    write_files = [
      {
        path        = "${module.names.machine_home}/boot.env"
        permissions = local.boot_settings_mode
        content     = join("", [for name, value in local.boot_settings : "${name}=${value}\n"])
      },
      {
        path        = module.names.machine_files_script
        permissions = local.machine_files_script_mode
        content     = file(local.machine_files_script_source)
      },
    ]
    runcmd = [
      [module.names.machine_files_script, "install"],
      ["${module.names.machine_home}/bin/boot.sh"],
    ]
  })])
}
