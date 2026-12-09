output "vpc_id" {
  description = "The project's network."
  value       = aws_vpc.main.id
}

output "public_subnet_ids" {
  description = "The public subnets, one per zone, in a fixed order."
  value       = [for key in sort(keys(aws_subnet.public)) : aws_subnet.public[key].id]
}

output "instance_profile_name" {
  description = "The profile that gives the API machine its role."
  value       = aws_iam_instance_profile.instance.name
}

output "api_repository_url" {
  description = "Where the API's release images are, for the machine to pull from at boot."
  value       = aws_ecr_repository.api.repository_url
}
