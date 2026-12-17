locals {
  # deploy/aws mirrors the machine's file system: each file there lands at the same path on the machine.
  machine_files_dir = "${path.module}/../../deploy/aws"
  machine_files     = fileset(local.machine_files_dir, "**")

  # What the machine's scripts read from /opt/archeion/boot.env. None of it is a secret.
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
    ARCHEION_IMAGE_REPOSITORY = local.base.api_repository_url
    ARCHEION_DEFAULT_RELEASE  = var.default_release
  }

  cloud_config = join("\n", ["#cloud-config", yamlencode({
    write_files = concat(
      [{
        path        = "${module.names.machine_home}/boot.env"
        permissions = local.boot_settings_mode
        content     = join("", [for name, value in local.boot_settings : "${name}=${value}\n"])
      }],
      [for entry in local.machine_files : {
        path        = "/${entry}"
        permissions = local.folder_modes[dirname(entry)]
        content     = file("${local.machine_files_dir}/${entry}")
      }],
      # The same roles as locally, whose placeholder passwords boot.sh replaces.
      [{
        path        = "${module.names.machine_home}/roles.sql.template"
        permissions = local.boot_settings_mode
        content     = file("${path.module}/../../deploy/local/postgres/01-roles.sql")
      }],
    )
    runcmd = [["${module.names.machine_home}/bin/boot.sh"]]
  })])
}
