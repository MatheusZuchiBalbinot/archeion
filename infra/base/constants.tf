module "names" {
  source = "../modules/names"
}

locals {
  project = module.names.project

  # The project's network, and the bits a public subnet takes from it: a /24 per zone (network.tf).
  vpc_cidr               = "10.0.0.0/16"
  subnet_additional_bits = 8

  # Every IPv4 address: where the internet route goes.
  every_ipv4_address = "0.0.0.0/0"

  # Bucket names are global, so each one ends in this many random bytes, as hex (buckets.tf).
  bucket_suffix_bytes = 4

  # How long the nightly dumps are kept, and locked against being written over or deleted (backups.tf).
  backup_retention_days = 14

  # How long the containers' logs are kept: enough to look into a problem.
  log_retention_days = 14

  # The containers that send their output to CloudWatch Logs, each to a group of its own.
  logged_containers = ["api", "worker"]

  # Where the API keeps an upload until it confirms it, and how long one it never confirmed stays, as prepareBucket
  # does locally (files.tf).
  pending_upload_prefix = "pending/"
  pending_upload_days   = 1

  # A multipart upload nobody finished is dropped after this, in every bucket.
  incomplete_upload_abort_days = 1

  # The release images kept for a rollback, and how long a layer no tag uses stays (registry.tf).
  release_tag_glob    = "v*"
  kept_release_images = 10
  untagged_image_days = 1
}
