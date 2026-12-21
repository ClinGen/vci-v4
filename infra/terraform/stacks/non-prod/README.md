# stacks / non-prod

Creates stacks in the non-prod account, using [`modules/stack`](../../modules/stack). A stack is a separate copy of VCI v4 with its own address, API and database: `dev`, or a temporary one for testing a branch.

Each stack is a Terraform **workspace** in this folder. The workspace name is the stack name, and each has its own state, so working on one stack can't change another.

Apply the account's [`network`](../../accounts/non-prod/network) and [`shared`](../../accounts/non-prod/shared) folders first.

## Files

| File | Purpose |
|---|---|
| `main.tf` | AWS provider (region, account guard, tags), the lists of protected stacks and stacks deployed from GitHub, and the stack module |
| `variables.tf` | `account_id` (required), `region` (default `us-west-2`) and `api_image_tag` (required on each plan) |
| `outputs.tf` | The stack's address and the names and commands needed to deploy it |
| `backend.tf` | Stores each stack's state in the account's state bucket |
| `terraform.tfvars.example` | Copy to `terraform.tfvars` and set the non-prod account ID |

## Protected stacks

Stacks listed in `protected_stacks` in `main.tf` (`dev`) can't be destroyed with `terraform destroy`, and the database setup task refuses to drop their database. Removing a stack from the list takes a pull request.

## Deploying from GitHub

Stacks listed in `github_deploy_stacks` in `main.tf` (`dev`) get a role that GitHub Actions can deploy with, from the GitHub environment of the same name. Every merge to `main` that passes CI deploys `dev`. Other stacks are deployed by hand. Setup is "Step 5: Deploying from GitHub" in [docs/deploy-how-it-works.md](../../../../docs/deploy-how-it-works.md).

## Running it

```bash
cd infra/terraform/stacks/non-prod
AWS_PROFILE=<your profile> terraform init -backend-config=../../accounts/non-prod/backend.hcl
AWS_PROFILE=<your profile> terraform workspace select dev
AWS_PROFILE=<your profile> terraform plan -var="api_image_tag=<tag>"
```

Creating, updating and deleting stacks are covered in [docs/deploy.md](../../../../docs/deploy.md).
