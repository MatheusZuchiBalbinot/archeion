resource "aws_security_group" "api" {
  name        = "archeion-api"
  description = "The API machine"
  vpc_id      = local.base.vpc_id

  tags = { Name = "archeion-api" }
}

# Caddy, the front door: HTTPS for everyone, and HTTP for Let's Encrypt's challenge and the redirect to HTTPS. Nothing
# else listens outside the machine, and no port 22: Session Manager reaches it from the inside.
resource "aws_vpc_security_group_ingress_rule" "api_https" {
  security_group_id = aws_security_group.api.id
  description       = "HTTPS to Caddy"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_ingress_rule" "api_http" {
  security_group_id = aws_security_group.api.id
  description       = "HTTP to Caddy, for the certificate and the redirect"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  cidr_ipv4         = "0.0.0.0/0"
}

# Packages, base images, the repository and the AWS endpoints, Session Manager's among them.
resource "aws_vpc_security_group_egress_rule" "api_all" {
  security_group_id = aws_security_group.api.id
  description       = "Everything out"
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}
