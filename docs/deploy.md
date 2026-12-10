# Deploying VCI v4 to AWS

The Terraform code lives in `infra/terraform`. Deploys to AWS by following the steps below.

## Layout

```
infra/terraform/
  modules/                 Reusable building blocks, used by the folders below
  accounts/<account>/      Things that exist once per AWS account
    bootstrap/             The bucket that holds Terraform's state
    network/               The vci-v4 VPC
    shared/                Image registry, container cluster, Postgres server, load balancer
  stacks/<account>/        One Terraform workspace per stack (dev, test1, …)
```

Each folder you run Terraform in has its own state, so working in one can never change another.

**A stack** is one complete copy of VCI v4: its own address, API and database. `dev` is long-lived; others can be created to test a branch and deleted afterwards. Stacks share the account's network, cluster, database server and load balancer, and each gets its own database on that server.

Some files stay on your machine and are ignored by Git. Copy them from their `.example` versions:

| File | Holds |
|------|-------|
| `terraform.tfvars`, in each folder you run Terraform in | The account ID. Terraform refuses to run against any other account |
| `accounts/<account>/backend.hcl` | The state bucket name, used by every folder in that account |

## Before you start

1. **Install the tools:**
   ```bash
   brew tap hashicorp/tap && brew install hashicorp/tap/terraform
   brew install awscli
   ```
2. **Check:** `terraform version` shows 1.17.1 or later, and `aws --version` prints a version.
3. **For step 4 and later**, you also need Docker running (to build the API image) and the Node version in `.nvmrc` (to build the frontend).

## Choosing the account (on every command)

Terraform uses the same AWS CLI profiles as v3's Serverless's `--aws-profile`. Name the profile on **each command** by putting `AWS_PROFILE=<profile>` in front of it, the way you'd pass `--aws-profile` to Serverless:

```bash
AWS_PROFILE=non-prod aws sts get-caller-identity
AWS_PROFILE=non-prod terraform plan
```

The commands below use `non-prod`. **Replace it with whatever your non-prod profile is called** on your machine. Profile names aren't stored anywhere in the repo.

`get-caller-identity` prints the `Account` the profile points at. Confirm it's the non-prod account before going further.


If you forget `AWS_PROFILE=` on a command, Terraform falls back to your default profile, and the safety net stops it. Each account folder refuses to run unless the profile's account matches the `account_id` in its `terraform.tfvars`, so you'll see `AWS account ID not allowed` rather than a change to the wrong account.

## Step 1: Creating a State bucket (non-prod S3 example)

Creates the private S3 bucket where Terraform keeps state for everything in the non-prod account.

1. **Go to the folder and set the account ID:**
   ```bash
   cd infra/terraform/accounts/non-prod/bootstrap
   cp terraform.tfvars.example terraform.tfvars
   ```
   Edit `terraform.tfvars` and set `account_id` to the `Account` value from `AWS_PROFILE=non-prod aws sts get-caller-identity`.

2. **Initialize:**
   ```bash
   AWS_PROFILE=non-prod terraform init
   ```
   Expect `Installed hashicorp/aws v6.69.1 (signed by HashiCorp)` and `Terraform has been successfully initialized!`

3. **Preview.** Nothing is created yet:
   ```bash
   AWS_PROFILE=non-prod terraform plan -out=bootstrap.tfplan
   ```
   Expect exactly **`Plan: 7 to add, 0 to change, 0 to destroy.`** The seven resources are:
   - the bucket, named `vci-v4-terraform-state-<account ID>-us-west-2`
   - its ownership controls, public access block, versioning, encryption, lifecycle rules and bucket policy

   **Stop if:**
   - **anything says `change` or `destroy`**
   - **you see `AWS account ID not allowed`:** the profile on the command points at a different account than `terraform.tfvars` names, or you left the profile off
   - **you see `AccessDenied`:** your role or an organization policy doesn't allow this

4. **Create the bucket:**
   ```bash
   AWS_PROFILE=non-prod terraform apply bootstrap.tfplan
   ```
   Expect `Apply complete! Resources: 7 added, 0 changed, 0 destroyed.` and an output `state_bucket = "vci-v4-terraform-state-…"`.

5. **Record the bucket name for the account:**
   ```bash
   cp ../backend.hcl.example ../backend.hcl
   terraform output -raw state_bucket
   ```
   Put the printed name into `../backend.hcl` as the `bucket` value.

6. **Move this folder's state into the bucket.** Until now it has been in a local file. In `backend.tf`, uncomment the `terraform { backend "s3" { … } }` block by removing the leading `# ` from those lines, then run:
   ```bash
   AWS_PROFILE=non-prod terraform init -migrate-state -backend-config=../backend.hcl
   ```
   Answer `yes` when asked *Do you want to copy existing state to the new backend?* Expect `Successfully configured the backend "s3"!`

7. **Confirm:**
   ```bash
   AWS_PROFILE=non-prod terraform plan
   AWS_PROFILE=non-prod aws s3 ls "s3://$(AWS_PROFILE=non-prod terraform output -raw state_bucket)/accounts/non-prod/bootstrap/"
   ```
   Expect `No changes. Your infrastructure matches the configuration.`, and a listing showing `terraform.tfstate`.

8. **Remove the local copies, but only after step 7 succeeds:**
   ```bash
   rm terraform.tfstate terraform.tfstate.backup bootstrap.tfplan
   ```

9. **Commit** the uncommented `backend.tf`, so future runs use the bucket from the start.

The bucket is protected from deletion (`prevent_destroy`), on purpose: it holds the record of everything Terraform manages in the account.

## Step 2: Network

Creates the `vci-v4` VPC that every stack in the account runs in: two public subnets for the API containers, two private subnets for the database and load balancer, and VPC flow logs. See [the folder's README](../infra/terraform/accounts/non-prod/network/README.md) for additional info.

This folder stores its state in the bucket from step 1 from the start, so there's no state to move.

1. **Go to the folder and set the account ID:**
   ```bash
   cd infra/terraform/accounts/non-prod/network
   cp terraform.tfvars.example terraform.tfvars
   ```
   Edit `terraform.tfvars` and set `account_id`, the same value as in `../bootstrap/terraform.tfvars`.

2. **Initialize:**
   ```bash
   AWS_PROFILE=non-prod terraform init -backend-config=../backend.hcl
   ```
   Expect `Successfully configured the backend "s3"!`, `Installed hashicorp/aws v6.69.1 (signed by HashiCorp)` and `Terraform has been successfully initialized!`

3. **Preview:**
   ```bash
   AWS_PROFILE=non-prod terraform plan -out=network.tfplan
   ```
   Expect exactly **`Plan: 21 to add, 0 to change, 0 to destroy.`** The 21 resources are:
   - the VPC `vci-v4`, its internet gateway, and its default security group. The default group already exists in every VPC; Terraform takes it over and removes its rules, which the plan shows as an add.
   - 2 public subnets, their route table, the route to the internet gateway and 2 route table associations
   - 2 private subnets, their route table and 2 route table associations
   - the flow log, and its bucket `vci-v4-flow-logs-<account ID>-us-west-2` with ownership controls, public access block, encryption, lifecycle rule and bucket policy

   **Stop if:**
   - **anything says `change` or `destroy`**
   - **you see `AWS account ID not allowed`:** the profile on the command points at a different account than `terraform.tfvars` names, or you left the profile off
   - **you see `AccessDenied`:** your role or an organization policy doesn't allow this

4. **Create the network:**
   ```bash
   AWS_PROFILE=non-prod terraform apply network.tfplan
   ```
   Expect `Apply complete! Resources: 21 added, 0 changed, 0 destroyed.` and outputs `vpc_id`, `public_subnet_ids`, `private_subnet_ids` and `flow_log_bucket`.

5. **Confirm:**
   ```bash
   AWS_PROFILE=non-prod terraform plan
   ```
   Expect `No changes. Your infrastructure matches the configuration.` This also confirms AWS didn't change the flow log bucket's policy when the flow log was created.

   In the AWS console (region us-west-2), **VPC → Your VPCs** shows `vci-v4` and its **Flow logs** tab shows one flow log with status `Active`. Flow logs only record traffic that happens, so the bucket stays empty until there's traffic in the VPC.

6. **Remove the saved plan:**
   ```bash
   rm network.tfplan
   ```

The VPC is protected from deletion (`prevent_destroy`), because every stack in the account depends on it.

## Step 3: Shared resources

Creates what every stack in the account uses: the image registry, the container cluster, the Postgres server, the internal load balancer, and the CloudFront connection to it. See [the folder's README](../infra/terraform/accounts/non-prod/shared/README.md) for more.

Step 2 must be applied first: this folder looks up the `vci-v4` VPC by name. The apply takes about 20–30 minutes, mostly waiting for the database server and the CloudFront VPC origin.

1. **Go to the folder and set the account ID:**
   ```bash
   cd infra/terraform/accounts/non-prod/shared
   cp terraform.tfvars.example terraform.tfvars
   ```
   Edit `terraform.tfvars` and set `account_id`, the same value as in `../network/terraform.tfvars`.

2. **Initialize:**
   ```bash
   AWS_PROFILE=non-prod terraform init -backend-config=../backend.hcl
   ```
   Expect `Successfully configured the backend "s3"!` and `Terraform has been successfully initialized!`

3. **Preview:**
   ```bash
   AWS_PROFILE=non-prod terraform plan -out=shared.tfplan
   ```
   Expect exactly **`Plan: 21 to add, 0 to change, 0 to destroy.`** The 21 resources are:
   - the image registry `vci-v4-api` and its cleanup rule
   - the ECS cluster `vci-v4` and its capacity providers
   - 3 security groups (`vci-v4-lb`, `vci-v4-api`, `vci-v4-db`) and their 6 rules
   - the Postgres server `vci-v4`, its subnet group, parameter group and log group
   - the load balancer `vci-v4` and its listener
   - the CloudFront VPC origin `vci-v4` and the SSM parameter that holds its ID

   **Stop if:**
   - **anything says `change` or `destroy`**
   - **you see `Expected private subnets in at least two availability zones`:** step 2 isn't applied, or was applied with a different name
   - **you see `AWS account ID not allowed`:** the profile on the command points at a different account than `terraform.tfvars` names, or you left the profile off
   - **you see `AccessDenied`:** your role or an organization policy doesn't allow this

4. **Create the resources:**
   ```bash
   AWS_PROFILE=non-prod terraform apply shared.tfplan
   ```
   Expect `Apply complete! Resources: 21 added, 0 changed, 0 destroyed.` and outputs `ecr_repository_url`, `ecs_cluster_name`, `db_instance_identifier`, `db_admin_secret_arn`, `load_balancer_name` and `vpc_origin_parameter`.

   If the apply stops partway with an error, nothing is lost: fix the cause, then run `plan -out=shared.tfplan` and `apply shared.tfplan` again. Terraform only creates what's still missing.

5. **Confirm:**
   ```bash
   AWS_PROFILE=non-prod terraform plan
   ```
   Expect `No changes. Your infrastructure matches the configuration.`

   In the AWS console (region us-west-2):
   - **RDS → Databases** shows `vci-v4` with status `Available`
   - **CloudFront → VPC origins** shows `vci-v4` with status `Deployed`
   - **EC2 → Load Balancers** shows `vci-v4` as `Internal` and `Active`

6. **Remove the saved plan:**
   ```bash
   rm shared.tfplan
   ```

The database server and load balancer are protected from deletion, because every stack in the account depends on them. While nothing uses them, the load balancer returns 404 to everything.

## Step 4: The dev stack

Creates the `dev` stack and deploys the app to it. See [the folder's README](../infra/terraform/stacks/non-prod/README.md) for more.

Steps 1–3 must be applied first. Run every command from the repository root unless a step says otherwise, all in the same terminal, because later steps reuse values (`TAG`, `URL`) that earlier ones set.

1. **Build the API image and push it to the registry.** Commit any `backend/` changes first: the image is named after the current commit, and a name can't be reused once it's pushed.
   ```bash
   TAG=$(git rev-parse --short=12 HEAD)
   REPO=$(cd infra/terraform/accounts/non-prod/shared && AWS_PROFILE=non-prod terraform output -raw ecr_repository_url)
   AWS_PROFILE=non-prod aws ecr get-login-password --region us-west-2 | docker login --username AWS --password-stdin "${REPO%%/*}"
   docker build --platform linux/arm64 --target production -t "$REPO:$TAG" backend
   docker push "$REPO:$TAG"
   ```
   Expect `Login Succeeded`, then the push ending in `<tag>: digest: sha256:…`.

   If the push says the tag already exists, that commit's image is already in the registry; carry on.

2. **Set up the folder and create the `dev` workspace:**
   ```bash
   cd infra/terraform/stacks/non-prod
   cp terraform.tfvars.example terraform.tfvars
   ```
   Edit `terraform.tfvars` and set `account_id`, the same value as in the other folders. Then:
   ```bash
   AWS_PROFILE=non-prod terraform init -backend-config=../../accounts/non-prod/backend.hcl
   AWS_PROFILE=non-prod terraform workspace new dev
   ```
   Expect `Terraform has been successfully initialized!` and `Created and switched to workspace "dev"!`

3. **Preview:**
   ```bash
   AWS_PROFILE=non-prod terraform plan -var="api_image_tag=$TAG" -out=dev.tfplan
   ```
   Expect exactly **`Plan: 23 to add, 0 to change, 0 to destroy.`** The 23 resources are:
   - the database login secret `vci-v4/dev/database` and its value. The plan shows the password as write-only; Terraform never stores it
   - the log group `/ecs/vci-v4-dev`
   - the API's task definition, service, target group and listener rule, its execution role, and that role's two policies
   - the database setup task definition, its execution role, and that role's two policies
   - the frontend bucket with ownership controls, public access block, encryption and bucket policy
   - the CloudFront distribution, its origin access control and its routing function
   - `module.stack.terraform_data.protected[0]`, which stops `terraform destroy` on `dev`

   **Stop if:**
   - **anything says `change` or `destroy`**
   - **you see `the default workspace isn't a stack`:** run `terraform workspace select dev`
   - **an error mentions `aws_ecr_image`:** the tag isn't in the registry. Check that step 1's push succeeded and that `echo $TAG` prints a tag
   - **you see `AWS account ID not allowed`:** the profile on the command points at a different account than `terraform.tfvars` names, or you left the profile off
   - **you see `AccessDenied`:** your role or an organization policy doesn't allow this

4. **Create the stack.** This takes about 5–10 minutes, mostly for the CloudFront distribution:
   ```bash
   AWS_PROFILE=non-prod terraform apply dev.tfplan
   ```
   Expect `Apply complete! Resources: 23 added, 0 changed, 0 destroyed.` and outputs including `url`.

   The API doesn't start yet: its database doesn't exist, so the `migrate` container fails, and ECS stops trying after three attempts. The next two steps fix that.

5. **Create the stack's database.** Print the command:
   ```bash
   AWS_PROFILE=non-prod terraform output -raw create_database_command
   ```
   Copy the printed command, put `AWS_PROFILE=non-prod` and a space in front of it, and run it. It prints the task's ARN (`arn:aws:ecs:…`). Wait for the task to finish and check its result, pasting the ARN in both places:
   ```bash
   AWS_PROFILE=non-prod aws ecs wait tasks-stopped --region us-west-2 --cluster vci-v4 --tasks <task ARN>
   AWS_PROFILE=non-prod aws ecs describe-tasks --region us-west-2 --cluster vci-v4 --tasks <task ARN> --query 'tasks[0].containers[0].exitCode'
   ```
   Expect `0`. The log shows `Database and login vci_dev are ready.`:
   ```bash
   AWS_PROFILE=non-prod aws logs tail /ecs/vci-v4-dev --region us-west-2 --since 15m
   ```
   If the exit code isn't `0`, the log says why. The task is safe to run again.

6. **Start the API.** This tells ECS to try again now that the database exists, then waits until the API is healthy (up to 10 minutes):
   ```bash
   AWS_PROFILE=non-prod aws ecs update-service --region us-west-2 --cluster vci-v4 --service vci-v4-dev-api --force-new-deployment --query 'service.serviceName'
   AWS_PROFILE=non-prod aws ecs wait services-stable --region us-west-2 --cluster vci-v4 --services vci-v4-dev-api
   ```
   Expect `"vci-v4-dev-api"`, then the wait returning without output. If it ends with `Waiter ServicesStable failed`, check the log from step 5 for the `migrate` and `api` containers' errors.

7. **Build the frontend and upload it.** Files in `assets/` have hashed names, so they're cached for a year. Everything else (`index.html`, icons) is checked on every visit, so visitors pick up a new deploy right away. New files go up before old ones are removed. These are the same commands the deploy workflow runs:
   ```bash
   BUCKET=$(AWS_PROFILE=non-prod terraform output -raw frontend_bucket)
   DIST=$(AWS_PROFILE=non-prod terraform output -raw cloudfront_distribution_id)
   cd ../../../../frontend
   nvm use
   npm ci && npm run build
   AWS_PROFILE=non-prod aws s3 sync dist/assets "s3://$BUCKET/assets" --cache-control "public,max-age=31536000,immutable"
   AWS_PROFILE=non-prod aws s3 sync dist "s3://$BUCKET" --exclude "assets/*" --cache-control "no-cache" --delete
   AWS_PROFILE=non-prod aws s3 sync dist/assets "s3://$BUCKET/assets" --delete
   AWS_PROFILE=non-prod aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" --query 'Invalidation.Status'
   cd ../infra/terraform/stacks/non-prod
   ```
   `nvm use` switches this terminal to the Node version in `.nvmrc`. Expect `upload:` lines for the files in `dist/`, then `"InProgress"`.

8. **Confirm:**
   ```bash
   URL=$(AWS_PROFILE=non-prod terraform output -raw url)
   curl -s "$URL/api/health"
   echo "$URL"
   ```
   Expect `{"status":"ok","database":"ok"}`. Open the printed address in a browser: the app loads. Open `<address>/classification` directly and reload; the page still loads.

   Variant lookup on the search page doesn't work yet; it moves to the API when live data arrives.

   In the AWS console (region us-west-2):
   - **ECS → Clusters → vci-v4 → Services** shows `vci-v4-dev-api` with 1/1 tasks running
   - **EC2 → Target groups → vci-v4-dev** shows one `Healthy` target

9. **Confirm and clean up:**
   ```bash
   AWS_PROFILE=non-prod terraform plan -var="api_image_tag=$TAG"
   rm dev.tfplan
   ```
   Expect `No changes. Your infrastructure matches the configuration.`

## Step 5: Deploying from GitHub

Lets GitHub Actions deploy the `dev` stack without storing AWS keys in GitHub. Steps 1–5 set up how GitHub signs in and check that it works; steps 6–8 turn on automatic deploys, so every merge to `main` that passes CI deploys `dev`.

How it works: when a workflow job runs, GitHub gives it a token that says which repository and GitHub environment the job belongs to, and signs it. AWS checks the signature with the account's **GitHub sign-in** (an IAM OIDC identity provider), and the stack's **deploy role** only accepts tokens for `ClinGen/vci-v4`'s `dev` environment. The job then gets AWS credentials that expire within an hour. The `dev` environment's settings in GitHub decide which branches can use it. See [GitHub's guide](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws) and [AWS's](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_create_oidc.html).

The deploy role can push API images, start new versions of the `dev` API and upload the `dev` frontend. It can't change infrastructure or touch other stacks.

1. **Check whether the account already has a GitHub sign-in.** In the AWS console, go to **IAM → Identity providers**. An account can only have one for GitHub.
   - **If `token.actions.githubusercontent.com` isn't listed,** carry on. `create_github_oidc_provider = true` in `infra/terraform/accounts/non-prod/shared/main.tf` creates it.
   - **If it's listed,** something else already uses it. Set `create_github_oidc_provider = false` there and commit. The stack finds the existing one either way.

2. **Create the GitHub sign-in:**
   ```bash
   cd infra/terraform/accounts/non-prod/shared
   AWS_PROFILE=non-prod terraform plan -out=shared.tfplan
   ```
   Expect exactly **`Plan: 1 to add, 0 to change, 0 to destroy.`**: `module.shared.aws_iam_openid_connect_provider.github[0]`. With `create_github_oidc_provider = false`, expect `No changes` instead and skip the apply.

   **Stop if** anything says `change` or `destroy`.
   ```bash
   AWS_PROFILE=non-prod terraform apply shared.tfplan && rm shared.tfplan
   ```
   Expect `Apply complete! Resources: 1 added, 0 changed, 0 destroyed.` If it fails with `EntityAlreadyExists`, the account already has one; go back to 5.1.

3. **Create the `dev` deploy role.** The plan keeps the image `dev` runs now:
   ```bash
   cd ../../../stacks/non-prod
   AWS_PROFILE=non-prod terraform workspace select dev
   AWS_PROFILE=non-prod terraform plan -var="api_image_tag=$(AWS_PROFILE=non-prod terraform output -raw api_image_tag)" -out=dev.tfplan
   ```
   Expect exactly **`Plan: 2 to add, 0 to change, 0 to destroy.`**: the role `vci-v4-dev-github-deploy` and its policy `deploy-app-and-frontend`.

   **Stop if:**
   - **anything says `change` or `destroy`**
   - **an error mentions `aws_iam_openid_connect_provider`:** the GitHub sign-in doesn't exist; finish 5.2
   ```bash
   AWS_PROFILE=non-prod terraform apply dev.tfplan && rm dev.tfplan
   AWS_PROFILE=non-prod terraform output -raw github_deploy_role_arn
   ```
   Expect `Apply complete! Resources: 2 added, 0 changed, 0 destroyed.`, then the role's ARN (`arn:aws:iam::…:role/vci-v4-dev-github-deploy`). Keep it for the next step.

4. **Create the `dev` environment in GitHub.** On GitHub, in the repository's **Settings → Environments**, choose **New environment** and name it `dev`. The name must match the stack's. Then:
   - **Deployment branches and tags:** choose **Selected branches and tags**, then **Add deployment branch or tag rule**, and enter `main`. Jobs on any other branch can't use the environment, so they can't get the role.
   - **Environment secrets:** choose **Add environment secret**, name it `AWS_ROLE_ARN`, and paste the ARN from 5.3. The ARN isn't a password, but it contains the account ID, and GitHub hides secret values in the public workflow logs.
   - **Required reviewers:** leave this off, so merges to `main` deploy right away.

5. **Check that GitHub can sign in.** Merge the change that adds `.github/workflows/aws-sign-in-check.yml` into `main`. Then on GitHub, go to **Actions → AWS sign-in check → Run workflow**, keep **Branch: main**, and run it. It signs in and prints the role it got, without deploying anything.

   Expect both steps to pass, and **Show the role** to print `arn:aws:sts::***:assumed-role/vci-v4-dev-github-deploy/GitHubActions`. The `***` is the account ID, hidden.

   **If it fails:**
   - **`Not authorized to perform sts:AssumeRoleWithWebIdentity`:** GitHub's token didn't match what the role accepts. Check that the environment is named exactly `dev` and that `AWS_ROLE_ARN` is the ARN from 5.3. If both are right, paste the log: the organization may use GitHub's newer token format, which the role would need to accept.
   - **`Branch "…" is not allowed to deploy to dev`:** run it from `main`.
   - **`Credentials could not be loaded`:** the `AWS_ROLE_ARN` secret is missing or isn't in the `dev` environment.

6. **Prepare `dev` for automatic deploys.** Do this before merging the deploy workflow, which reads what this step creates. From the repository root:
   ```bash
   cd infra/terraform/stacks/non-prod
   AWS_PROFILE=non-prod terraform workspace select dev
   AWS_PROFILE=non-prod terraform plan -var="api_image_tag=$(AWS_PROFILE=non-prod terraform output -raw api_image_tag)" -out=dev.tfplan
   ```
   Expect exactly **`Plan: 1 to add, 1 to change, 0 to destroy.`**:
   - added: the SSM parameter `/vci-v4/stacks/dev/deploy-settings`, which holds the names the deploy workflow needs (cluster, service, bucket, CloudFront distribution, address)
   - changed: the role's policy `deploy-app-and-frontend`, to allow reading that parameter

   The same change stops Terraform from switching the API service back to its own task definition after a deploy. That's a setting on how Terraform plans, so it doesn't show in the plan.

   **Stop if** anything says `destroy`, or something other than the policy says `change`.
   ```bash
   AWS_PROFILE=non-prod terraform apply dev.tfplan && rm dev.tfplan
   ```
   Expect `Apply complete! Resources: 1 added, 1 changed, 0 destroyed.`

7. **Merge and watch the first deploy.** Open a pull request with the deploy workflow (`.github/workflows/deploy.yml` and the `deploy-dev` job in `ci.yml`), wait for `backend` and `frontend` to pass, and merge it. On GitHub, go to **Actions → CI** and open the run for the merge: after `backend` and `frontend`, **deploy-dev / deploy** starts. It takes about 10 minutes.

   Expect every step to pass, **Deploy the API** to log `Deployment … verified: rolloutState=COMPLETED`, and **Check the site** to end with `Deployed <commit> to https://….cloudfront.net`. Then open the address: the app loads.

   Then check that Terraform agrees with what CI deployed:
   ```bash
   AWS_PROFILE=non-prod terraform plan -var="api_image_tag=$(AWS_PROFILE=non-prod terraform output -raw api_image_tag)"
   ```
   Expect `No changes. Your infrastructure matches the configuration.`

   **If it fails:**
   - **`ParameterNotFound` or `not authorized to perform: ssm:GetParameter`:** step 6 wasn't applied.
   - **`Deployment … FAILED`, or `rolled back by the deployment circuit breaker`:** the new version never got healthy, and `dev` keeps running the previous one. The log says why: `AWS_PROFILE=non-prod aws logs tail /ecs/vci-v4-dev --region us-west-2 --since 30m`.
   - **any other `AccessDenied`:** paste the log; the role may be missing a permission.

## Working with stacks

Every command below runs in `infra/terraform/stacks/non-prod`. Check which stack you're on first:

```bash
terraform workspace show
```

Switch with `AWS_PROFILE=non-prod terraform workspace select <stack>`.

`dev` deploys from GitHub on every merge to `main`, so its API and frontend need no commands. Terraform plans for `dev` still need an `api_image_tag`: use `$(AWS_PROFILE=non-prod terraform output -raw api_image_tag)`, the tag Terraform last used. The registry keeps the newest 100 images, so if the plan says that tag isn't in the registry, use the image `dev` runs now:
```bash
TAG=$(AWS_PROFILE=non-prod aws ecs describe-task-definition --region us-west-2 --task-definition vci-v4-dev-api --query 'taskDefinition.containerDefinitions[0].image' --output text)
TAG=${TAG##*:}
```
That plan replaces the task definitions with copies using the newer image (`2 to add, 2 to destroy`), which doesn't restart anything.

### Deploying a new API version

For stacks other than `dev`:

1. Commit, then build and push the image as in step 4.1. `TAG` is the new commit.
2. Plan and apply:
   ```bash
   AWS_PROFILE=non-prod terraform plan -var="api_image_tag=$TAG" -out=stack.tfplan
   AWS_PROFILE=non-prod terraform apply stack.tfplan && rm stack.tfplan
   ```
   Expect `2 to add, 0 to change, 2 to destroy`. The API and database setup task definitions are replaced by new versions with the new image (the old versions are retired, not running containers).
3. Switch the service to the new version, and wait until it's healthy (up to 10 minutes), using the stack's name:
   ```bash
   AWS_PROFILE=non-prod aws ecs update-service --region us-west-2 --cluster vci-v4 --service vci-v4-<stack>-api --task-definition vci-v4-<stack>-api --query 'service.taskDefinition'
   AWS_PROFILE=non-prod aws ecs wait services-stable --region us-west-2 --cluster vci-v4 --services vci-v4-<stack>-api
   ```
   Naming the task definition without a version number picks its latest version. Expect the new version's ARN (`…:task-definition/vci-v4-<stack>-api:<number>`), then the wait returning without output.

ECS starts the new version alongside the old one. Migrations run first, and traffic moves over once the new version is healthy. If it never gets healthy, ECS goes back to the previous version on its own.

### Deploying a new frontend

For stacks other than `dev`, repeat step 4.7.

### Creating another stack

1. Pick a name: 2–20 lowercase letters, digits and hyphens, such as `test1`. `default` isn't allowed.
2. `AWS_PROFILE=non-prod terraform workspace new test1`
3. Follow step 4 from 4.3, with the new name in place of `dev` (in the plan file name and in `vci-v4-<name>-api` and `/ecs/vci-v4-<name>`). Expect 22 resources, not 23: only protected stacks get the protection resource. Any image already in the registry can be reused.

### Deleting a stack

Protected stacks (`dev`) can't be deleted this way. Terraform stops with `Instance cannot be destroyed`, and the database task refuses to drop their database.

1. **Drop the stack's database first.** Destroying the stack removes the task that does it:
   ```bash
   AWS_PROFILE=non-prod terraform output -raw drop_database_command
   ```
   Run the printed command with `AWS_PROFILE=non-prod` and a space in front, then wait and check the exit code as in step 4.5. Expect `0`, and `Database and login vci_<name> are dropped.` in the log.
2. **Destroy the stack's resources:**
   ```bash
   AWS_PROFILE=non-prod terraform destroy -var="api_image_tag=$(AWS_PROFILE=non-prod terraform output -raw api_image_tag)"
   ```
   Check that the plan lists only the stack's resources (`22 to destroy`), then type `yes`. This takes about 5–10 minutes.
3. **Remove the workspace:**
   ```bash
   AWS_PROFILE=non-prod terraform workspace select dev
   AWS_PROFILE=non-prod terraform workspace delete <name>
   ```

## Next steps

| Step | Builds |
| ---- | ------ |
| 5 (rest) | CI infrastructure and dependency scans |

## Checks run before each step

Before a step is handed over, its code is checked locally without AWS credentials, using the same Terraform version:
- `terraform fmt` for formatting
- `terraform validate` for syntax and references
- a [checkov](https://www.checkov.io) security scan
- for backend changes, the backend tests, which include the database setup command run as a non-superuser admin like RDS's

Any skipped checkov rule is marked in the code with its reason.
