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

output "app_role_arn" {
  description = "The API's and the worker's role, which the machine assumes for them."
  value       = aws_iam_role.app.arn
}

output "api_repository_url" {
  description = "Where the API's release images are, for the machine to pull from at each release."
  value       = aws_ecr_repository.api.repository_url
}

output "address" {
  description = "The machine's fixed address: its allocation, the address itself and the name AWS gives it."
  value = {
    allocation_id = aws_eip.api.allocation_id
    public_ip     = aws_eip.api.public_ip
    public_dns    = aws_eip.api.public_dns
  }
}

output "buckets" {
  description = "The project's buckets by role: web, files, backups and machine."
  value = {
    for name, bucket in aws_s3_bucket.project : name => {
      name                 = bucket.bucket
      arn                  = bucket.arn
      regional_domain_name = bucket.bucket_regional_domain_name
    }
  }
}

output "log_groups" {
  description = "Where each container's output goes."
  value       = { for name, group in aws_cloudwatch_log_group.containers : name => group.name }
}

output "machine_bucket" {
  description = "Where the Infra workflow publishes the machine files, for the machine to fetch."
  value       = aws_s3_bucket.project["machine"].bucket
}

output "alarm_topic_arn" {
  description = "The topic the alarms notify, when they fire and when they clear."
  value       = aws_sns_topic.alarms.arn
}
