# A fixed address for the machine, which stays the same when the machine is replaced: the app's address, and the one
# Let's Encrypt certifies.
resource "aws_eip" "api" {
  domain = "vpc"

  tags = { Name = module.names.api_machine }
}
