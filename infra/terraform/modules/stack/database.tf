# The stack's database login, kept in Secrets Manager. The database itself is created on the
# shared server by the create-database task (see outputs), because Terraform runs outside the
# VPC and can't reach the server.

resource "aws_secretsmanager_secret" "database" {
  #checkov:skip=CKV_AWS_149:Encrypted with the AWS managed Secrets Manager key; a customer-managed KMS key adds cost without a requirement.
  #checkov:skip=CKV2_AWS_57:Not rotated automatically yet; increase password_version below and rerun create-database to change it.
  name        = "${var.shared_name}/${var.name}/database"
  description = "Database login for the ${var.name} stack"

  # Delete right away when the stack is destroyed, so a new stack can reuse the name.
  # Nothing is lost: create-database sets the login's password from a new secret.
  recovery_window_in_days = 0
}

# A new random password, generated while Terraform runs and never saved in its state or plan.
ephemeral "aws_secretsmanager_random_password" "database" {
  password_length     = 40
  exclude_punctuation = true
}

locals {
  # Increase to replace the password. Then run create-database and restart the API.
  password_version = 1
}

resource "aws_secretsmanager_secret_version" "database" {
  secret_id = aws_secretsmanager_secret.database.id

  # Write-only: sent to Secrets Manager when password_version changes, never stored by Terraform.
  secret_string_wo = jsonencode({
    username = local.db_name
    password = ephemeral.aws_secretsmanager_random_password.database.random_password
  })
  secret_string_wo_version = local.password_version
}
