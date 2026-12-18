# The app's address, which Let's Encrypt certifies and which outlives the machine.
resource "aws_eip" "api" {
  domain = "vpc"

  tags = { Name = module.names.api_machine }
}
