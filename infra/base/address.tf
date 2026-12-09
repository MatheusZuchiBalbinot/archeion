# A fixed address for the machine: CloudFront reaches it by the name AWS gives this address, which stays the same when
# the machine is replaced.
resource "aws_eip" "api" {
  domain = "vpc"

  tags = { Name = "archeion-api" }
}
