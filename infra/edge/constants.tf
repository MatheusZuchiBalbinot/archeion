module "names" {
  source = "../modules/names"
}

locals {
  project = module.names.project

  # The secret Caddy sends the API with every request: long enough that guessing it is hopeless, and letters and
  # digits only, so it goes in a header as it is (origin_secret.tf).
  origin_secret_length = 48

  # What the browser does with the files' bucket: posts the signed uploads and fetches the signed downloads, and how
  # long it may reuse the bucket's CORS answer before asking again (files.tf).
  files_cors_methods         = ["POST", "GET"]
  files_cors_max_age_seconds = 3000
}
