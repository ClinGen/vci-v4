locals {
  # One-off run of the database setup task, in the same network as the API.
  # ACTION is replaced by create-database or drop-database.
  admin_task_command = join(" ", [
    "aws ecs run-task",
    "--region ${local.region}",
    "--cluster ${data.aws_ecs_cluster.main.cluster_name}",
    "--task-definition ${aws_ecs_task_definition.admin.family}",
    "--started-by ACTION",
    "--network-configuration 'awsvpcConfiguration={subnets=[${join(",", data.aws_subnets.public.ids)}],securityGroups=[${data.aws_security_group.api.id}],assignPublicIp=ENABLED}'",
    "--overrides '{\"containerOverrides\":[{\"name\":\"admin\",\"command\":[\"python\",\"-m\",\"app.admin\",\"ACTION\"]}]}'",
    "--query 'tasks[0].taskArn' --output text",
  ])
}

output "url" {
  description = "The stack's address."
  value       = "https://${aws_cloudfront_distribution.frontend.domain_name}"
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID, for clearing its cache after a frontend deploy."
  value       = aws_cloudfront_distribution.frontend.id
}

output "frontend_bucket" {
  description = "S3 bucket to upload the built React app to."
  value       = aws_s3_bucket.frontend.bucket
}

output "ecs_cluster_name" {
  description = "ECS cluster the stack runs in."
  value       = data.aws_ecs_cluster.main.cluster_name
}

output "api_service_name" {
  description = "ECS service running the API."
  value       = aws_ecs_service.api.name
}

output "log_group" {
  description = "CloudWatch log group for the API, migrations and database setup task."
  value       = aws_cloudwatch_log_group.api.name
}

output "api_image_tag" {
  description = "Tag of the API image Terraform last used. Stacks that deploy from GitHub may run a newer one."
  value       = var.api_image_tag
}

output "database_name" {
  description = "The stack's database and login on the shared Postgres server."
  value       = local.db_name
}

output "create_database_command" {
  description = "AWS CLI command that creates the stack's database and login. Prints the task's ARN."
  value       = replace(local.admin_task_command, "ACTION", "create-database")
}

output "drop_database_command" {
  description = "AWS CLI command that drops the stack's database and login. Refused for protected stacks."
  value       = replace(local.admin_task_command, "ACTION", "drop-database")
}

output "github_deploy_role_arn" {
  description = "Role GitHub Actions uses to deploy this stack (null when github_repository isn't set)."
  value       = local.github_deploy ? aws_iam_role.github_deploy[0].arn : null
}
