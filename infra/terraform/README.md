# Terraform

This folder describes VCI v4's AWS infrastructure as code: the network, container cluster, Postgres server, load balancer, and each stack's API service, database login and frontend hosting.

Terraform reads these files, compares them with what exists in AWS, and shows you the changes (`terraform plan`) before making them (`terraform apply`). Keeping the infrastructure in code means:

- every change is reviewed in a pull request, and Git records who changed what and why
- the same setup can be repeated: in the prod account, and for each new stack
- a stack can be deleted completely, because Terraform knows everything it created

Terraform builds the infrastructure; it doesn't deploy app code. New code reaches `dev` through GitHub Actions on every merge to `main` (see the [stack module](modules/stack)).

## Layout

```
modules/                 Reusable building blocks. You don't run Terraform here.
  state-bucket/          The S3 bucket that holds Terraform's state
  network/               A VPC with public and private subnets and flow logs
  shared/                What every stack in an account uses: registry, cluster, database server, load balancer
  stack/                 One stack: its API service, database login and frontend
accounts/<account>/      Things that exist once per AWS account (non-prod, prod)
  bootstrap/             Creates that account's state bucket
  network/               Creates that account's vci-v4 VPC
  shared/                Creates that account's shared resources
  backend.hcl.example    Template for the state bucket name
stacks/<account>/        Creates that account's stacks, one Terraform workspace per stack
checkov/                 Our own checkov rules, run by CI alongside checkov's built-in ones
```

More folders are added as the infrastructure grows. [docs/deploy-how-it-works.md](../../docs/deploy-how-it-works.md) explains how they fit together and how an account is set up.

You run Terraform in a folder under `accounts/` or `stacks/`. Each folder (and each stack's workspace) has its own **state**, Terraform's record of what it created, kept in the account's state bucket. A folder can only change what's in its own state, so working in one folder can't change another.

A **stack** is one complete copy of VCI v4 (address, API and database), such as `dev` or a temporary stack for testing a branch. Stacks in an account share the network, cluster, database server and load balancer, and each gets its own database on that server.

## Before you run anything

Follow [docs/deploy.md](../../docs/deploy.md). It covers installing the tools, choosing the AWS account with `AWS_PROFILE`, and the files you copy from their `.example` versions (Git ignores the copies).

## Conventions

- **Versions:** each folder pins the AWS provider in `versions.tf`, and `.terraform.lock.hcl` records the exact version and checksums. Commit lock files.
- **Account guard:** each folder only runs against the account ID in its `terraform.tfvars`.
- **Tags:** every resource gets `Project = "vci-v4"`, `ManagedBy = "terraform"` and the account name, set once in each folder's provider block.
- **Checks:** CI runs `terraform fmt -check`, `terraform validate` in every folder, and a [checkov](https://www.checkov.io) security scan on each pull request (the `terraform` job in `.github/workflows/ci.yml`). Run `terraform fmt -recursive` before pushing. A skipped checkov rule is written next to the resource with its reason.
- **Changes:** every infrastructure change goes through a pull request. Don't change Terraform-managed resources in the AWS console; the next plan would undo it.
