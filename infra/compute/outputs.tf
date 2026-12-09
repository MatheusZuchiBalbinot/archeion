output "instance_id" {
  description = "The API machine, for Session Manager and Run Command."
  value       = aws_instance.api.id
}

output "public_ip" {
  description = "The machine's address, which changes when the machine is replaced."
  value       = aws_instance.api.public_ip
}

output "health_url" {
  description = "The API's health check, over plain HTTP until CloudFront."
  value       = "http://${aws_instance.api.public_ip}/api/health"
}
