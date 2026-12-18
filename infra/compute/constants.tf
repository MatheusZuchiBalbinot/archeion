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

  # One hop: a container's request, a hop further, never gets the machine's token (guard-metadata.sh drops it before).
  metadata_hop_limit = 1

  # HTTP stays open for Let's Encrypt's challenge and the redirect to HTTPS.
  https_port         = 443
  http_port          = 80
  every_ipv4_address = "0.0.0.0/0"

  # AWS's side failing moves the machine to another host; the machine's side failing reboots it.
  status_check_period_seconds = 60
  status_check_failed         = 1
  system_check_failures       = 2
  instance_check_failures     = 3

  # Each alarm's notice links to its page here (docs/runbooks).
  runbooks_url = "https://github.com/MatheusZuchiBalbinot/archeion/blob/main/docs/runbooks"

  # Until the real sender is set in the console, which this public repository never sees.
  placeholder_email_sender = "Archeion <no-reply@example.com>"

  boot_settings_mode        = "0600"
  machine_files_script_mode = "0700"
}
