# stack

Creates one stack: a complete, separate copy of VCI v4 with its own address, API and database, running on the account's shared resources (see [`modules/shared`](../shared)). Stacks only look shared resources up by name and never change them.

## What it creates

| Part | Purpose |
|---|---|
| CloudFront distribution | The stack's address, `https://<id>.cloudfront.net`. Sends `/api/*` to the API and everything else to the React app |
| S3 bucket and CloudFront Function | Hold the built React app. The function serves `index.html` for app routes such as `/classification` |
| ECS service `<shared_name>-<name>-api` | Keeps the API running, behind the shared load balancer. Each task runs migrations first, then the API |
| Load balancer target group and listener rule | Send requests for the stack's CloudFront hostname to its API |
| Secrets Manager secret `<shared_name>/<name>/database` | The stack's database login. Terraform generates the password and never stores it |
| Database setup task | A one-off task that creates or drops the stack's database and login on the shared server |
| CloudWatch log group `/ecs/<shared_name>-<name>` | Logs from the API, migrations and database setup task |
| Deploy role `<shared_name>-<name>-github-deploy` and SSM parameter `/<shared_name>/stacks/<name>/deploy-settings` (optional) | Let GitHub Actions deploy the stack's API and frontend. See below |

## How a task starts

Each API task has two containers from the same image:

1. `migrate` runs `alembic upgrade head` and exits.
2. `api` starts only if `migrate` succeeded.

So every deploy brings the database up to date first, and a failed migration stops the deploy while the previous version keeps running. Migrations take a database lock, so two tasks starting together take turns.

## Who decides which version runs

Terraform creates the task definitions (the containers' image and settings), but it doesn't switch the service to new versions of them. Deploys do that: GitHub Actions on stacks that deploy from GitHub, `aws ecs update-service` on others ([docs/deploy.md](../../../../docs/deploy.md)). Otherwise every `terraform apply` would put back the version Terraform last created, undoing newer deploys.

So a Terraform change to a task definition, such as a new environment variable, takes effect on the next deploy.

The containers' file systems are read-only apart from `/tmp`, and they connect to Postgres with encryption and certificate checks.

## The stack's database

Terraform runs outside the VPC and can't reach the database server, so the database is created by a task that runs inside it: `python -m app.admin create-database` ([backend/app/admin.py](../../../../backend/app/admin.py)). The task signs in with the server's admin login, which the API never sees. It's safe to rerun, and it also sets the login's password from the stack's secret.

`drop-database` deletes the database and login, and refuses protected stacks.

The `create_database_command` and `drop_database_command` outputs print the AWS CLI command for each.

## Deploying from GitHub

With `github_repository` set, the stack gets a role that GitHub Actions can use, but only from a job in that repository that uses the GitHub environment named after the stack (for example `dev`). The environment's settings in GitHub decide which branches can deploy. It uses the account's GitHub sign-in from [`modules/shared`](../shared).

The role can push API images, register new versions of the stack's task definitions, update its API service, upload its frontend and clear its CloudFront cache. It can't change infrastructure or touch other stacks.

The deploy workflow ([.github/workflows/deploy.yml](../../../../.github/workflows/deploy.yml)) reads the stack's names (cluster, service, bucket, CloudFront distribution, address) from the SSM parameter `/<shared_name>/stacks/<name>/deploy-settings`. Each deploy starts from the latest version of each task definition and only swaps the image.

## Inputs

| Name | Default | Description |
|---|---|---|
| `name` | | Stack name: 2–20 lowercase letters, digits and hyphens. Can't be `default` |
| `shared_name` | `vci-v4` | Name of the account's shared resources |
| `api_image_tag` | | API image tag for the task definitions Terraform creates. Must exist in the registry |
| `protected` | `false` | Terraform refuses to destroy the stack, and its bucket isn't emptied on destroy |
| `use_spot` | `false` | Run the API on Fargate Spot (cheaper; AWS can stop it, and ECS starts a new one) |
| `api_cpu` | `256` | CPU units for the API task (1024 = one vCPU) |
| `api_memory` | `512` | Memory for the API task, in MB |
| `api_desired_count` | `1` | Number of API containers |
| `log_retention_days` | `30` | Days to keep logs |
| `github_repository` | `null` | Repository (`owner/name`) that may deploy the stack from GitHub. `null`: no deploy role |

## Outputs

| Name | Description |
|---|---|
| `url` | The stack's address |
| `cloudfront_distribution_id` | For clearing CloudFront's cache after a frontend deploy |
| `frontend_bucket` | Where to upload the built React app |
| `ecs_cluster_name`, `api_service_name` | For restarting the API |
| `log_group` | Where the logs are |
| `api_image_tag` | The image tag Terraform last used. Stacks that deploy from GitHub may run a newer one |
| `database_name` | The stack's database and login name |
| `create_database_command`, `drop_database_command` | AWS CLI commands for the database setup task |
| `github_deploy_role_arn` | The deploy role, for the GitHub environment's `AWS_ROLE_ARN` secret (`null` without `github_repository`) |

## Used by

`stacks/<account>`.
