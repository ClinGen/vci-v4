# One stack per Terraform workspace; the workspace name is the stack name.
#   terraform workspace new test1      create a stack
#   terraform workspace select dev     work on an existing one

locals {
  # Long-lived stacks. Terraform refuses to destroy them, and their database can't be dropped.
  # Destroying one takes removing it here in a reviewed pull request.
  protected_stacks = ["dev"]

  # Stacks GitHub Actions deploys to, from the GitHub environment of the same name.
  github_deploy_stacks = ["dev"]
}

# Credentials come from AWS_PROFILE on each command (AWS_PROFILE=<your profile> terraform plan).
provider "aws" {
  region              = var.region
  allowed_account_ids = [var.account_id]

  default_tags {
    tags = {
      Project   = "vci-v4"
      ManagedBy = "terraform"
      Account   = "non-prod"
      Component = "stack"
      Stack     = terraform.workspace
    }
  }
}

module "stack" {
  source = "../../modules/stack"

  name          = terraform.workspace
  api_image_tag = var.api_image_tag
  protected     = contains(local.protected_stacks, terraform.workspace)
  use_spot      = true # Non-prod: cheaper, and a brief restart when AWS reclaims capacity is fine

  github_repository = contains(local.github_deploy_stacks, terraform.workspace) ? "ClinGen/vci-v4" : null
}
