module "names" {
  source = "../modules/names"
}

locals {
  project = module.names.project

  # Letters and digits only, so it goes in a header as it is.
  origin_secret_length = 48

  # The browser posts the signed uploads and fetches the signed downloads.
  files_cors_methods         = ["POST", "GET"]
  files_cors_max_age_seconds = 3000
}
