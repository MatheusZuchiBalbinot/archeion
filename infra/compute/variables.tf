variable "region" {
  description = "The project's Region, which the account fixes."
  type        = string
  default     = "us-east-2"
}

variable "default_release" {
  description = "The release a new machine boots with when Parameter Store has none recorded yet."
  type        = string
  default     = "v0.2.0"

  validation {
    condition     = can(regex("^v[0-9]+\\.[0-9]+\\.[0-9]+$", var.default_release))
    error_message = "default_release must be a release tag such as v1.2.3."
  }
}
