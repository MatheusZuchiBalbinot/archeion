locals {
  # deploy/aws mirrors the machine's file system: each file there lands at the same path on the machine.
  machine_files_dir = "${path.module}/../../deploy/aws"
  machine_files     = fileset(local.machine_files_dir, "**")

  # One mode per folder: the scripts run as root, systemd reads the units, and the rest is root's alone. A file in a
  # folder missing here stops the plan, so none lands with a mode nobody chose.
  folder_modes = {
    "etc/systemd/system" = "0644"
    "opt/archeion"       = "0600"
    "opt/archeion/bin"   = "0700"
  }

  # What the machine's scripts read from /opt/archeion/boot.env. None of it is a secret.
  boot_settings = {
    ARCHEION_REGION           = var.region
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
        path        = "/opt/archeion/boot.env"
        permissions = "0600"
        content     = join("", [for name, value in local.boot_settings : "${name}=${value}\n"])
      }],
      [for entry in local.machine_files : {
        path        = "/${entry}"
        permissions = local.folder_modes[dirname(entry)]
        content     = file("${local.machine_files_dir}/${entry}")
      }],
      # The same roles as locally, whose placeholder passwords boot.sh replaces.
      [{
        path        = "/opt/archeion/roles.sql.template"
        permissions = "0600"
        content     = file("${path.module}/../../deploy/local/postgres/01-roles.sql")
      }],
    )
    runcmd = [["/opt/archeion/bin/boot.sh"]]
  })])
}
