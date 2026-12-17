module "names" {
  source = "../modules/names"
}

locals {
  project = module.names.project

  # A /24 per zone.
  vpc_cidr               = "10.0.0.0/16"
  subnet_additional_bits = 8
  every_ipv4_address     = "0.0.0.0/0"

  bucket_suffix_bytes          = 4
  backup_retention_days        = 14
  log_retention_days           = 14
  logged_containers            = ["api", "worker"]
  incomplete_upload_abort_days = 1

  # As the API's prepareBucket.
  pending_upload_prefix = "pending/"
  pending_upload_days   = 1

  release_tag_glob    = "v*"
  kept_release_images = 10
  untagged_image_days = 1
}
