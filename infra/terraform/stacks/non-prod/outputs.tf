output "url" {
  description = "The stack's address."
  value       = module.stack.url
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID, for clearing its cache after a frontend deploy."
  value       = module.stack.cloudfront_distribution_id
}

output "frontend_bucket" {
  description = "S3 bucket to upload the built React app to."
  value       = module.stack.frontend_bucket
}

output "ecs_cluster_name" {
  description = "ECS cluster the stack runs in."
  value       = module.stack.ecs_cluster_name
}

output "api_service_name" {
  description = "ECS service running the API."
  value       = module.stack.api_service_name
}

output "log_group" {
  description = "CloudWatch log group for the API, migrations and database setup task."
  value       = module.stack.log_group
}

output "api_image_tag" {
  description = "Tag of the API image Terraform last used. Stacks that deploy from GitHub may run a newer one."
  value       = module.stack.api_image_tag
}

output "database_name" {
  description = "The stack's database and login on the shared Postgres server."
  value       = module.stack.database_name
}

output "create_database_command" {
  description = "AWS CLI command that creates the stack's database and login."
  value       = module.stack.create_database_command
}

output "drop_database_command" {
  description = "AWS CLI command that drops the stack's database and login."
  value       = module.stack.drop_database_command
}

output "github_deploy_role_arn" {
  description = "Role GitHub Actions uses to deploy this stack (null for stacks not in github_deploy_stacks)."
  value       = module.stack.github_deploy_role_arn
}
