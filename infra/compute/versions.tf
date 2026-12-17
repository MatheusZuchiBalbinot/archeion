terraform {
  required_version = ">= 1.10, < 2.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
  }
}

provider "aws" {
  region = var.region

  # Every resource says which stack owns it, and so which folder to change it in.
  default_tags {
    tags = {
      Project   = local.project
      Stack     = "compute"
      ManagedBy = "terraform"
    }
  }
}
