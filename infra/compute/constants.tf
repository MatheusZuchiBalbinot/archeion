module "names" {
  source = "../modules/names"
}

locals {
  project = module.names.project

  # Standard credits: past its baseline, a runaway process slows down instead of running up a bill.
  machine_type    = "t4g.small"
  machine_credits = "standard"

  # The data disk outlives the machine; boot.sh finds it by its volume id, whatever the device name.
  disk_type        = "gp3"
  system_disk_gb   = 16
  data_disk_gb     = 10
  data_disk_device = "/dev/sdf"

  # Two hops, so the api and the worker reach the role's credentials from their containers.
  metadata_hop_limit = 2

  # HTTP stays open for Let's Encrypt's challenge and the redirect to HTTPS.
  https_port         = 443
  http_port          = 80
  every_ipv4_address = "0.0.0.0/0"

  # AWS's side failing moves the machine to another host; the machine's side failing reboots it.
  status_check_period_seconds = 60
  status_check_failed         = 1
  system_check_failures       = 2
  instance_check_failures     = 3

  # Letters and digits only, so it goes in a file as it is.
  portainer_password_length = 32

  # Until the real sender is set in the console, which this public repository never sees.
  placeholder_email_sender = "Archeion <no-reply@example.com>"

  # One mode per folder of deploy/aws. A file in a folder missing here stops the plan.
  folder_modes = {
    "etc/systemd/system" = "0644"
    "opt/archeion"       = "0600"
    "opt/archeion/bin"   = "0700"
    "opt/archeion/lib"   = "0600"
  }
  boot_settings_mode = "0600"
}
