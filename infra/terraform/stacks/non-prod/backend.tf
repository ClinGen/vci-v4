# Each stack is a Terraform workspace with its own state, stored in the account's state bucket at
#   stacks/non-prod/<stack>/terraform.tfstate
# The bucket name comes from the account's backend.hcl:
#   AWS_PROFILE=<your profile> terraform init -backend-config=../../accounts/non-prod/backend.hcl

terraform {
  backend "s3" {
    key                  = "terraform.tfstate"
    workspace_key_prefix = "stacks/non-prod"
    region               = "us-west-2"
    encrypt              = true
    use_lockfile         = true
  }
}
