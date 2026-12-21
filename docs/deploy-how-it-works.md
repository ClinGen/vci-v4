# How deploys work

What's underneath the commands in [deploy.md](deploy.md): how the AWS infrastructure is organized, what CI and the deploy workflow do, what `infra/stack.sh` runs, and how an AWS account is set up from scratch. You don't need this to create, deploy or delete a stack.

## What runs where

```
Browser ── CloudFront ──┬── S3                   React app (static build)
                        └── /api/* ── ALB ── ECS Fargate (FastAPI) ── RDS Postgres
```

Each stack has its own CloudFront address. CloudFront serves the React app from the stack's S3 bucket and sends `/api/*` to the stack's API containers, through a load balancer shared by every stack in the account. The API runs on ECS Fargate and uses its own database on the account's shared Postgres server.

## The Terraform folders

Everything in AWS is defined in `infra/terraform`:

```
infra/terraform/
  modules/                 Reusable building blocks. You don't run Terraform here
  accounts/<account>/      Things that exist once per AWS account
    bootstrap/             The bucket that holds Terraform's state
    network/               The vci-v4 VPC
    shared/                Image registry, container cluster, Postgres server, load balancer, GitHub sign-in
  stacks/<account>/        One Terraform workspace per stack (dev, proband-modal, …)
  checkov/                 Our own security-scan rules, run by CI
```

Each folder's README describes what it creates. You run Terraform in a folder under `accounts/` or `stacks/`, and each folder has its own **state**, Terraform's record of what it created, kept in the account's state bucket ([S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3)). A folder can only change what's in its own state, so working in one folder can't change another.

Stacks are [Terraform workspaces](https://developer.hashicorp.com/terraform/language/state/workspaces) in `stacks/<account>/`. The workspace name is the stack name, and each workspace has its own state, at `stacks/non-prod/<stack>/terraform.tfstate` in the bucket. Stack code only looks up the account's shared resources by name and never changes them.

**Files that stay on your machine.** Git ignores them; copy them from their `.example` versions:

| File | Holds |
| --- | --- |
| `terraform.tfvars`, in each folder you run Terraform in | The account ID. Terraform refuses to run against any other account and stops with `AWS account ID not allowed` |
| `accounts/<account>/backend.hcl` | The state bucket's name, used by every folder in that account at `terraform init` |

**Guards against deleting the wrong thing:**

- The state bucket, the VPC, the database server and the load balancer have `prevent_destroy`, and the database server and load balancer also have AWS deletion protection.
- Stacks listed in `protected_stacks` in `stacks/non-prod/main.tf` (`dev`) can't be destroyed, and the database setup task refuses to drop their database. Removing a stack from that list takes a pull request.
- Terraform rejects the `default` workspace and invalid stack names.

## Who decides which version runs

Terraform creates each stack's task definitions (the containers' image and settings), but it doesn't switch the API service to new versions of them. Deploys do that: GitHub on `dev`, `infra/stack.sh` on other stacks. Both register a new version of the task definition with the new image, then point the service at it. Otherwise every `terraform apply` would put back the version Terraform last created and undo newer deploys.

Every Terraform plan on a stack still needs an image tag (`-var=api_image_tag=…`). `stack.sh plan` and `apply` pass the tag Terraform last used. The registry keeps only the newest 100 images, so if that tag is gone, they pass the tag of the image the API runs now.

## How the API starts

Each API task has two containers from the same image:

1. `migrate` runs `alembic upgrade head` and exits.
2. `api` starts only if `migrate` succeeded.

So every deploy brings the database up to date first, and a failed migration stops the deploy while the previous version keeps running. Migrations take a database lock, so two tasks starting together take turns.

ECS starts the new version next to the old one and moves traffic once the new one passes its health check. If it never becomes healthy, ECS's [deployment circuit breaker](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-circuit-breaker.html) rolls the service back to the previous version.

## The stack's database

Terraform runs outside the VPC and can't reach the database server. A one-off **database setup task** therefore runs inside the VPC: `python -m app.admin create-database` ([backend/app/admin.py](../backend/app/admin.py)) creates the stack's database and login. It signs in with the server's admin login, which the API never sees.

- `create-database` is safe to rerun, and it also sets the login's password from the stack's secret.
- `drop-database` deletes the database and login, and refuses protected stacks.
- Terraform generates the password in AWS Secrets Manager as a write-only value, so it's never stored in Terraform's state.

On a new stack, the API's first start fails because its database doesn't exist yet. That's expected: `stack.sh create` runs the setup task next and then restarts the API.

## CI

`.github/workflows/ci.yml` runs on every pull request and every push to `main`:

| Job | Checks |
| --- | --- |
| `backend` | pytest against a Postgres service container, then builds the production image with `--pull` and scans it with Trivy (fails on fixable high or critical vulnerabilities) |
| `frontend` | `npm audit --audit-level=high`, lint, Vitest, then the type-checked build |
| `terraform` | `terraform fmt -check`, `terraform validate` in every folder, and a checkov scan with checkov's rules plus ours in `infra/terraform/checkov` |

A newer push cancels older checks on the same branch, except on `main`, where a run may be deploying, so newer runs wait their turn.

On a push to `main`, once all three jobs pass, the `deploy-dev` job calls the deploy workflow for `dev`.

## The deploy workflow

`.github/workflows/deploy.yml` deploys one stack, named by its GitHub environment (`dev`). One deploy per stack runs at a time, and it's never cancelled halfway. Its steps:

1. **Build the frontend** with `npm ci` and `npm run build`, before signing in to AWS, so package install scripts never see AWS credentials.
2. **Sign in to AWS** as the stack's deploy role (see [How GitHub signs in](#how-github-signs-in)).
3. **Read the stack's settings** from the SSM parameter `/vci-v4/stacks/dev/deploy-settings`, which Terraform writes: cluster, service, task definition names, registry, bucket, CloudFront distribution and address. This keeps those names and the account ID out of the public repository.
4. **Build and push the API image**, tagged with the commit's first 12 characters, unless the registry already has it. It builds on an ARM runner, like the Fargate containers.
5. **Deploy the API:** copy the latest version of the API task definition with the new image, deploy it and wait. The step fails if the circuit breaker rolls back.
6. **Update the database setup task** to the same image, only after the API succeeded.
7. **Upload the frontend.** Files in `assets/` have hashed names, so they're cached for a year. Everything else (`index.html`, icons) is checked on every visit, so visitors get the new version right away. New files go up before old ones are removed. Then CloudFront's cache is cleared.
8. **Check the site:** `/api/health` and `/` must answer.

The deploy role can push images, register task definitions, update the stack's API service, upload its frontend and clear its CloudFront cache. It can't change infrastructure or touch other stacks.

## What `infra/stack.sh` does

`just stack …` runs `infra/stack.sh …`. Before any command it checks that the tools are installed, that the stack name is valid, that `AWS_PROFILE` is set, and that the profile's account matches `terraform.tfvars`. It runs Terraform with `TF_WORKSPACE` set to the stack, so the workspace you have selected never changes. It reads `protected_stacks` and `github_deploy_stacks` from `stacks/non-prod/main.tf`: it refuses hand deploys to stacks GitHub deploys, and deletes of protected stacks.

- **`create`**:
  1. builds and pushes the image, if the registry doesn't have it
  2. creates the workspace if needed
  3. runs `terraform apply`
  4. runs the database setup task and prints its log
  5. restarts the API and waits for it
  6. uploads the frontend and checks the site

  For a stack GitHub deploys, it leaves the frontend to the next GitHub deploy. Each step is safe to repeat, so a failed `create` can be rerun.
- **`deploy`, `deploy-api`, `deploy-frontend`** do what the deploy workflow does:
  - The image is built with `docker build --pull --platform linux/arm64 --target production`, and only if the registry doesn't have that commit's image. It refuses if `backend/` has uncommitted changes, because the image is named after the commit.
  - The API is deployed by registering a new task definition version and updating the service. It then waits until ECS reports the rollout `COMPLETED`, and stops if ECS fails or rolls back.
  - The frontend is built from your working copy, with the same upload and cache rules as the workflow. It checks your Node version against `.nvmrc` first.
- **`delete`** asks you to type the stack's name, then:
  1. runs `drop-database`
  2. runs `terraform destroy`, which shows what it will delete and asks again
  3. deletes the workspace
- **`status`** prints the address, the running image and the task count, then checks the site.
- **`logs`** tails the stack's CloudWatch log group, `/ecs/vci-v4-<stack>`, optionally for one container's streams (`ecs/api`, `ecs/migrate`, `ecs/admin`).

## How GitHub signs in

GitHub Actions deploys without AWS keys stored in GitHub. When a job runs, GitHub gives it a signed token that says which repository and which GitHub environment the job belongs to. AWS checks the signature with the account's **GitHub sign-in** (an IAM OIDC identity provider, created in `accounts/non-prod/shared`). The stack's **deploy role** only accepts tokens for `ClinGen/vci-v4`'s environment of the same name. The job then gets AWS credentials that expire within an hour. See [GitHub's guide](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws) and [AWS's](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_create_oidc.html).

The GitHub environment's settings decide which branches can use it ([deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)), so only jobs on `main` can get the role.

## Setting up an account

These steps set up the non-prod account. They only need to be done once per account; the folder names below are the non-prod ones.

Each folder is run the same way: preview the changes, check them, apply them, then confirm there's nothing left to change.

```bash
cd infra/terraform/accounts/non-prod/<folder>
cp terraform.tfvars.example terraform.tfvars    # set account_id
AWS_PROFILE=<profile> terraform init -backend-config=../backend.hcl
AWS_PROFILE=<profile> terraform plan -out=folder.tfplan
AWS_PROFILE=<profile> terraform apply folder.tfplan
AWS_PROFILE=<profile> terraform plan            # expect: No changes
rm folder.tfplan
```

Before applying, check that the plan only adds things, with the number of resources given below. **Stop** if anything says `change` or `destroy`. Also stop if you see `AWS account ID not allowed` (wrong profile, or no `AWS_PROFILE`) or `AccessDenied` (your permissions or an organization policy).

If an apply stops partway, nothing is lost. Fix the cause and run `plan` and `apply` again: Terraform only creates what's still missing.

### Step 1: State bucket

`accounts/non-prod/bootstrap` creates the S3 bucket where Terraform keeps state for everything in the account. It needs one extra move, because the bucket has to exist before state can be stored in it:

1. With `backend.tf` still commented out, run `terraform init` without `-backend-config`. Then plan and apply: **7 resources**, the bucket `vci-v4-terraform-state-<account ID>-us-west-2` and its settings.
2. Copy `../backend.hcl.example` to `../backend.hcl`, and set `bucket` to the name `terraform output -raw state_bucket` prints.
3. Uncomment the `backend "s3"` block in `backend.tf`, then move the state into the bucket:

   ```bash
   AWS_PROFILE=<profile> terraform init -migrate-state -backend-config=../backend.hcl
   ```

   Answer `yes` to *Do you want to copy existing state to the new backend?*
4. Confirm `terraform plan` shows `No changes`, then delete the local `terraform.tfstate`, `terraform.tfstate.backup` and plan file.
5. Commit the uncommented `backend.tf`.

### Step 2: Network

`accounts/non-prod/network` creates the `vci-v4` VPC that every stack in the account runs in, with public and private subnets and VPC flow logs: **21 resources**. One of them, the VPC's default security group, exists in every VPC already; Terraform takes it over, which the plan shows as an add.

In the AWS console (us-west-2), **VPC → Your VPCs** shows `vci-v4`, and its **Flow logs** tab shows one flow log with status `Active`.

### Step 3: Shared resources

`accounts/non-prod/shared` creates what every stack in the account uses:

- the image registry `vci-v4-api`
- the ECS cluster
- the Postgres server
- the internal load balancer
- the CloudFront connection to it (a VPC origin)
- the account's GitHub sign-in

That's **22 resources**. The apply takes 20–30 minutes, mostly waiting for the database server and the VPC origin.

An account can have only one GitHub sign-in. Before the first apply, look in **IAM → Identity providers**:

- If `token.actions.githubusercontent.com` is already listed, set `create_github_oidc_provider = false` in `main.tf` (expect 21 resources).
- Otherwise leave it `true`.

In the AWS console:

- **RDS → Databases** shows `vci-v4` as `Available`.
- **CloudFront → VPC origins** shows `vci-v4` as `Deployed`.
- **EC2 → Load Balancers** shows `vci-v4` as `Internal` and `Active`.

While no stack exists, the load balancer answers 404 to everything.

### Step 4: The dev stack

Copy `stacks/non-prod/terraform.tfvars.example` to `terraform.tfvars`, set `account_id`, and run `terraform init` there ([deploy.md, Before you start](deploy.md#before-you-start)). Then create the stack:

```bash
AWS_PROFILE=<profile> just stack create dev
```

Terraform's plan has **26 resources**:

- the 22 every stack has
- the guard that stops `terraform destroy` on a protected stack
- GitHub's deploy role and its policy
- the deploy settings parameter

Because GitHub deploys `dev`, `create` doesn't upload the frontend; the first GitHub deploy does. Print the role's ARN for the next step:

```bash
AWS_PROFILE=<profile> TF_WORKSPACE=dev terraform -chdir=infra/terraform/stacks/non-prod output -raw github_deploy_role_arn
```

### Step 5: Deploying from GitHub

1. **Create the `dev` environment.** On GitHub, go to the repository's **Settings → Environments → New environment**, and name it `dev`. The name must match the stack's. Then:
   - **Deployment branches and tags:** choose **Selected branches and tags** and add `main`. Jobs on other branches can't use the environment, so they can't get the role.
   - **Environment secrets:** add `AWS_ROLE_ARN`, with the ARN from step 4. The ARN isn't a password, but it contains the account ID, and GitHub hides secret values in the public workflow logs.
   - **Required reviewers:** leave this off, so merges to `main` deploy right away.
2. **Check that GitHub can sign in.** On GitHub, go to **Actions → AWS sign-in check → Run workflow** and keep **Branch: main**. It signs in and prints the role it got, without deploying anything. Expect **Show the role** to print `arn:aws:sts::***:assumed-role/vci-v4-dev-github-deploy/GitHubActions`; the `***` is the account ID, hidden. If it fails:
   - **`Not authorized to perform sts:AssumeRoleWithWebIdentity`:** the token didn't match what the role accepts. Check that the environment is named exactly `dev` and that `AWS_ROLE_ARN` is the role's ARN. If both are right, the organization may have switched to GitHub's newer token subject format, which the role's trust policy would need to accept.
   - **`Branch "…" is not allowed to deploy to dev`:** run it from `main`.
   - **`Credentials could not be loaded`:** the `AWS_ROLE_ARN` secret is missing, or isn't in the `dev` environment.
3. **Protect `main`.** In **Settings → Branches**, add a classic branch protection rule for `main` ([about protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)):
   - **Require a pull request before merging**
   - **Require status checks to pass before merging**, with the checks `backend`, `frontend` and `terraform`
4. **Watch the first deploy.** Merge a pull request into `main`, then open the run under **Actions → CI**. After the three checks, **deploy-dev / deploy** runs for about 10 minutes. Expect **Deploy the API** to log `rolloutState=COMPLETED`, and **Check the site** to end with `Deployed <commit> to https://….cloudfront.net`. Then confirm that Terraform agrees with what GitHub deployed:

   ```bash
   AWS_PROFILE=<profile> just stack plan dev
   ```

   Expect `No changes. Your infrastructure matches the configuration.`
