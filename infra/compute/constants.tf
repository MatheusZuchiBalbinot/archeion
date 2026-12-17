module "names" {
  source = "../modules/names"
}

locals {
  project = module.names.project

  # The machine: a Graviton with two cores and 2 GB, with credits it spends only above its baseline (machine.tf).
  machine_type    = "t4g.small"
  machine_credits = "standard"

  # Its disks: the system's, replaced with the machine, and the data disk with the database and the secrets, which
  # outlives it (data_disk.tf). The data disk shows up under this device name; boot.sh finds it by its volume id.
  disk_type        = "gp3"
  system_disk_gb   = 16
  data_disk_gb     = 10
  data_disk_device = "/dev/sdf"

  # Hops a metadata response may take: two, so the containers reach the role's credentials through IMDSv2.
  metadata_hop_limit = 2

  # Caddy's ports, open to every address: HTTPS, and HTTP for Let's Encrypt's challenge and the redirect (firewall.tf).
  https_port         = 443
  http_port          = 80
  every_ipv4_address = "0.0.0.0/0"

  # The status checks AWS runs once a minute, and how many failed ones in a row make it act: a recovery onto another
  # host for its own side, a reboot for the machine's (alarms.tf).
  status_check_period_seconds = 60
  status_check_failed         = 1
  system_check_failures       = 2
  instance_check_failures     = 3

  # Portainer's admin password: letters and digits, so it goes in a file as it is (settings.tf).
  portainer_password_length = 32

  # The emails' sender until the real one is set in the console, which this public repository never sees.
  placeholder_email_sender = "Archeion <no-reply@example.com>"

  # One mode per folder of deploy/aws: the scripts run as root, systemd reads the units, and the rest is root's alone.
  # A file in a folder missing here stops the plan, so none lands with a mode nobody chose (cloud_init.tf).
  folder_modes = {
    "etc/systemd/system" = "0644"
    "opt/archeion"       = "0600"
    "opt/archeion/bin"   = "0700"
    "opt/archeion/lib"   = "0600"
  }

  # The files Terraform writes beside them: the values it knows, and the roles the database starts with.
  boot_settings_mode = "0600"
}
