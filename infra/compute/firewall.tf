resource "aws_security_group" "api" {
  name        = module.names.api_machine
  description = "The API machine"
  vpc_id      = local.base.vpc_id

  tags = { Name = module.names.api_machine }
}

# Caddy is the only thing listening outside the machine. No port 22: Session Manager reaches it from the inside.
resource "aws_vpc_security_group_ingress_rule" "api_https" {
  security_group_id = aws_security_group.api.id
  description       = "HTTPS to Caddy"
  ip_protocol       = "tcp"
  from_port         = local.https_port
  to_port           = local.https_port
  cidr_ipv4         = local.every_ipv4_address
}

resource "aws_vpc_security_group_ingress_rule" "api_http" {
  #checkov:skip=CKV_AWS_260:Caddy answers the certificate challenge and redirects to HTTPS on port 80
  security_group_id = aws_security_group.api.id
  description       = "HTTP to Caddy, for the certificate and the redirect"
  ip_protocol       = "tcp"
  from_port         = local.http_port
  to_port           = local.http_port
  cidr_ipv4         = local.every_ipv4_address
}

# HTTPS out only: packages, images, Let's Encrypt and the AWS endpoints, Session Manager's among them. The VPC's DNS
# and Amazon's time service answer on addresses the group does not filter.
resource "aws_vpc_security_group_egress_rule" "api_https_out" {
  security_group_id = aws_security_group.api.id
  description       = "HTTPS out"
  ip_protocol       = "tcp"
  from_port         = local.https_port
  to_port           = local.https_port
  cidr_ipv4         = local.every_ipv4_address
}
