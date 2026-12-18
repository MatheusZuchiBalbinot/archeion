data "aws_availability_zones" "available" {
  #checkov:skip=CKV_AWS_394:only the first two zones are used and the subnets are created once
  state = "available"
}

locals {
  # Public only, with no NAT gateway. The second zone is for a managed database later, which asks for two.
  zones = data.aws_availability_zones.available.names

  first_subnet_cidr  = cidrsubnet(local.vpc_cidr, local.subnet_additional_bits, 0)
  second_subnet_cidr = cidrsubnet(local.vpc_cidr, local.subnet_additional_bits, 1)

  public_subnets = {
    a = { cidr = local.first_subnet_cidr, zone = local.zones[0] }
    b = { cidr = local.second_subnet_cidr, zone = local.zones[1] }
  }
}

resource "aws_vpc" "main" {
  cidr_block           = local.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = { Name = local.project }
}

# No rules: nothing gets in or out through the default group by accident.
resource "aws_default_security_group" "main" {
  vpc_id = aws_vpc.main.id

  tags = { Name = "${local.project}-default-closed" }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = { Name = local.project }
}

resource "aws_subnet" "public" {
  #checkov:skip=CKV_AWS_130:public on purpose, with no NAT gateway; the firewall only lets 80 and 443 in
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
