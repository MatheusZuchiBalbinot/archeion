variable "region" {
  description = "The project's Region, which the account fixes."
  type        = string
  default     = "us-east-2"
}

variable "repository" {
  description = "The public repository the machine clones the API from."
  type        = string
  default     = "https://github.com/MatheusZuchiBalbinot/archeion.git"
}

variable "app_ref" {
  description = "The release tag the machine builds. Changing it replaces the machine, and its data with it."
  type        = string
  default     = "v0.1.0"

  validation {
    condition     = can(regex("^v[0-9]+\\.[0-9]+\\.[0-9]+$", var.app_ref))
    error_message = "app_ref must be a release tag such as v1.2.3."
  }
}
