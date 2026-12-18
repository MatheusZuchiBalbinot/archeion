variable "region" {
  description = "The project's Region, which the account fixes."
  type        = string
  default     = "us-east-2"
}

variable "monthly_budget_usd" {
  description = "The month's spending ceiling, in dollars; notices go out at half of it, at 80% and when the forecast passes it."
  type        = string
  default     = "30"
}
