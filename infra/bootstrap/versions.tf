terraform {
  required_version = ">= 1.10, < 2.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
  }
}

provider "aws" {
  region = var.region

  # Which folder to change a resource in.
  default_tags {
    tags = {
      Project   = local.project
      Stack     = "bootstrap"
      ManagedBy = "terraform"
    }
  }
}
