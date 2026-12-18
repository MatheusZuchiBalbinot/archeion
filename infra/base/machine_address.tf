# The app's address, which Let's Encrypt certifies and which outlives the machine.
resource "aws_eip" "api" {
  #checkov:skip=CKV2_AWS_19:attached to the machine by the compute stack, which can replace the machine without losing the address
  domain = "vpc"

  tags = { Name = module.names.api_machine }
}
