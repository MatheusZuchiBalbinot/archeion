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

  # The service levels: 99.5% of the requests without a server error, and 95% of them under half a second. The error
  # alarm fires when an hour burns the month's error budget 14.4 times as fast (a 7.2% error rate), and only once
  # enough requests came in for a rate to mean something.
  error_budget_percent      = 0.5
  fast_burn_rate            = 14.4
  burn_window_seconds       = 3600
  minimum_requests_per_hour = 20
  latency_target_ms         = 500
  latency_percentile        = "p95"
  latency_period_seconds    = 300
  slow_periods              = 3

  # The disks: a notice with a fifth of the disk still free, after two readings in a row.
  disk_metric_period_seconds = 300
  disk_full_percent          = 80
  disk_full_readings         = 2
  watched_mounts             = ["/", "/data"]

  # Each alarm's notice links to its page here (docs/runbooks).
  runbooks_url = "https://github.com/MatheusZuchiBalbinot/archeion/blob/main/docs/runbooks"

  # Until the real sender is set in the console, which this public repository never sees.
  placeholder_email_sender = "Archeion <no-reply@example.com>"

  boot_settings_mode        = "0600"
  machine_files_script_mode = "0700"
}
