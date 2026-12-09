output "instance_id" {
  description = "The API machine, for Session Manager and Run Command."
  value       = aws_instance.api.id
}

output "data_volume_id" {
  description = "The disk with the database and the machine's secrets, which outlives the machine."
  value       = aws_ebs_volume.data.id
}

output "health_url" {
  description = "The API's health check, through CloudFront: the machine itself only answers CloudFront."
  value       = "${local.edge.app_origin}/api/health"
}
