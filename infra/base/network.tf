data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  # Public only, with no NAT gateway: the machine reaches the internet through its own public address. The
  # second subnet, in another zone, is for a managed database later, which asks for two.
  zones = data.aws_availability_zones.available.names

  public_subnets = {
    a = { cidr = cidrsubnet(local.vpc_cidr, local.subnet_additional_bits, 0), zone = local.zones[0] }
    b = { cidr = cidrsubnet(local.vpc_cidr, local.subnet_additional_bits, 1), zone = local.zones[1] }
  }
}

resource "aws_vpc" "main" {
  cidr_block           = local.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = { Name = local.project }
}

# Without rules: nothing uses the default group, so nothing gets in or out through it by accident.
resource "aws_default_security_group" "main" {
  vpc_id = aws_vpc.main.id

  tags = { Name = "${local.project}-default-closed" }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = { Name = local.project }
}

resource "aws_subnet" "public" {
  for_each = local.public_subnets

  vpc_id                  = aws_vpc.main.id
  cidr_block              = each.value.cidr
  availability_zone       = each.value.zone
  map_public_ip_on_launch = true

  tags = { Name = "${local.project}-public-${each.key}" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = local.every_ipv4_address
    gateway_id = aws_internet_gateway.main.id
  }

  tags = { Name = "${local.project}-public" }
}

resource "aws_route_table_association" "public" {
  for_each = aws_subnet.public

  subnet_id      = each.value.id
  route_table_id = aws_route_table.public.id
}
