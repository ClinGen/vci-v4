# Deploying VCI v4

How to create, deploy and delete stacks in AWS. What happens underneath, and how the AWS account was set up, is in [deploy-how-it-works.md](deploy-how-it-works.md).

A **stack** is one complete copy of VCI v4 in AWS, with its own address, API and database. There are two kinds:

- **`dev`**, the shared development stack. GitHub deploys it on every merge to `main`, so we never deploy it by hand.
- **Your own stack**, for trying a big feature branch in AWS before it's merged. You create it, deploy to it and delete it with the commands below. Name it after the feature or branch, for example `proband-modal`.

Stacks live in the non-prod AWS account and share its network, container cluster, database server and load balancer. Each has its own database on that server.

## Before you start

Once per machine:

1. **Install the tools:** Terraform 1.17.1 or later, the AWS CLI, jq, Docker (running), and Node from `.nvmrc` through [nvm](https://github.com/nvm-sh/nvm). [just](https://github.com/casey/just) is optional.

   ```bash
   brew tap hashicorp/tap && brew install hashicorp/tap/terraform
   brew install awscli jq
   ```

2. **Get AWS access** to the non-prod account as an AWS CLI profile. Every command below starts with `AWS_PROFILE=<profile>`: replace `<profile>` with your profile's name. Profile names aren't stored in the repository. Check which account the profile points at:

   ```bash
   AWS_PROFILE=<profile> aws sts get-caller-identity
   ```

3. **Create the two local settings files.** Git ignores them; copy them from their `.example` versions:

   ```bash
   cd infra/terraform
   cp accounts/non-prod/backend.hcl.example accounts/non-prod/backend.hcl
   cp stacks/non-prod/terraform.tfvars.example stacks/non-prod/terraform.tfvars
   ```

   In `backend.hcl`, set `bucket` to the account's Terraform state bucket, `vci-v4-terraform-state-<account ID>-us-west-2`. In `terraform.tfvars`, set `account_id` to the `Account` that step 2 printed. Every command checks that your profile's account matches this ID before it does anything.

4. **Initialize Terraform** for the stacks folder:

   ```bash
   cd stacks/non-prod
   AWS_PROFILE=<profile> terraform init -backend-config=../../accounts/non-prod/backend.hcl
   ```

   Expect `Terraform has been successfully initialized!`

## The everyday flow

1. Work on a branch and open a pull request. CI runs the backend tests, the frontend checks, the Terraform checks and the security scans.
2. Merge into `main`. CI runs again, then deploys `dev`, in about 10 minutes. Watch it on GitHub under **Actions → CI**: open the run for your merge, and the **deploy-dev** job does the deploy.
3. To try a big branch in AWS before merging it, create your own stack, deploy to it as you go, and delete it once the branch is merged.

## Commands

Run them from anywhere in the repository. `just stack` and `infra/stack.sh` are the same command:

```bash
AWS_PROFILE=<profile> just stack <command> <stack>
AWS_PROFILE=<profile> infra/stack.sh <command> <stack>
```

| Command | What it does |
| --- | --- |
| `create <stack>` | Creates the stack and deploys the current commit to it. Safe to rerun if it stops partway |
| `deploy <stack>` | Deploys the current commit's API, then the frontend |
| `deploy-api <stack>` | Deploys the API only |
| `deploy-frontend <stack>` | Builds and uploads the frontend only |
| `status <stack>` | Shows which version is running, and checks the site |
| `logs <stack> [api\|migrate\|admin]` | Follows the last 30 minutes of logs, optionally for one container |
| `plan <stack>` | Previews infrastructure changes |
| `apply <stack>` | Applies infrastructure changes. Terraform shows the plan and asks first |
| `create-database <stack>` | Creates the stack's database and login, or resets the login's password |
| `delete <stack>` | Drops the stack's database, then deletes the stack. Asks first |

A stack name is 2–20 lowercase letters, digits and hyphens. It starts with a letter and ends with a letter or digit.

`dev` takes every command except the deploys (GitHub deploys it) and `delete` (it's protected).

## Create a stack

```bash
AWS_PROFILE=<profile> just stack create proband-modal
```

It:

1. builds the API image for the current commit and pushes it, unless the registry already has it
2. creates the stack in AWS. Terraform shows what it will create (22 resources) and asks you to type `yes`. This part takes 5–10 minutes, mostly for CloudFront
3. creates the stack's database
4. starts the API, which runs the database migrations first, and waits until it's healthy
5. builds and uploads the frontend, checks the site and prints its address

Commit your `backend/` changes first: the API image is named after the commit. The frontend is built from your working copy, uncommitted changes included.

If it stops partway, fix the cause and run the same command again. It skips what's already done.

## Deploy

```bash
AWS_PROFILE=<profile> just stack deploy proband-modal
```

A deploy works like GitHub's deploys to `dev`. The new API version starts next to the old one, runs migrations, and takes over once it's healthy. If it never becomes healthy, AWS keeps the previous version running, and the command stops and tells you where to look. Use `deploy-api` or `deploy-frontend` to deploy just one half.

## Check on a stack

```bash
AWS_PROFILE=<profile> just stack status proband-modal
AWS_PROFILE=<profile> just stack logs proband-modal api
```

`status` shows the address, the running image (named after its commit) and how many API tasks are running, then checks `/api/health` and the app.

## Change infrastructure

Infrastructure is Terraform code in `infra/terraform`, and changes to it go through a pull request like any other code. To apply a reviewed change to a stack:

```bash
AWS_PROFILE=<profile> just stack plan dev
AWS_PROFILE=<profile> just stack apply dev
```

Read the plan before you type `yes`. A change to a task definition, such as a new environment variable, takes effect at the stack's next deploy. The account's shared resources and network have their own Terraform folders ([deploy-how-it-works.md](deploy-how-it-works.md#setting-up-an-account)).

Don't change Terraform-managed resources in the AWS console: the next plan would undo it.

## Delete a stack

```bash
AWS_PROFILE=<profile> just stack delete proband-modal
```

Type the stack's name to confirm. The command drops the stack's database, then Terraform shows what it will delete and asks once more. `dev` is protected and can't be deleted.

## Monthly maintenance

The repository gets no automatic dependency pull requests, so once a month:

1. **Backend packages:** raise the versions in `backend/requirements.txt`, then regenerate `backend/constraints.txt` as its header says. In a new, empty Python 3.14 virtual environment in `backend/`, with the local database running (`docker compose up -d db`):

   ```bash
   pip install -r requirements-dev.txt
   DATABASE_URL=postgresql+psycopg://vci:vci-local-only@localhost:5433/vci pytest
   pip freeze > constraints.txt
   ```

   Leave out `-c constraints.txt` here, so pip picks the newest versions `requirements.txt` allows.
2. **Frontend packages:** in `frontend/`, `npm outdated` lists what's behind. Update, then run `npm audit`, `npm run lint`, `npm test` and `npm run build`.
3. **Open a pull request** with the updates. CI rescans everything: the production image with Trivy, the frontend packages with `npm audit`, and the Terraform with checkov.
4. **Merge it.** The deploy builds a fresh API image from the newest Python base image, and the Dockerfile installs Debian's security fixes released since that image was published.

## Troubleshooting

**The command stops with a message:**

| Message | What to do |
| --- | --- |
| `Put AWS_PROFILE=<profile> in front of the command.` | Add it, with your profile's name |
| `Couldn't sign in with profile …` | Check the profile's name and keys: `AWS_PROFILE=<profile> aws sts get-caller-identity` |
| `Profile … points at a different account than terraform.tfvars names.` | You used another account's profile, or `account_id` in `terraform.tfvars` is wrong |
| `… terraform.tfvars is missing` | Do [Before you start](#before-you-start), step 3 |
| `… isn't installed` | Install it ([Before you start](#before-you-start), step 1) |
| `backend/ has uncommitted changes.` | Commit them: the API image is named after the commit |
| `The frontend needs Node …` | Run `nvm use` in this terminal |
| `dev deploys from GitHub on every merge to main` | Merge to `main` instead |
| `There's no stack named …` | Check the name, or create the stack |
| `Stack … has no outputs` | `create` stopped before Terraform finished. Run `create` again |
| `create-database failed …` | The log printed above says why. It's safe to rerun |
| `ECS rolled back to the previous version.` or `The new version never became healthy.` | Read `just stack logs <stack> migrate`, then `logs <stack> api`. The previous version is still running |
| `Still not healthy after 15 minutes.` | Check `just stack status <stack>` and the logs |

**Terraform errors:**

- **`AWS account ID not allowed`:** the profile points at a different account than `terraform.tfvars` names, or you left `AWS_PROFILE` off.
- **`Error acquiring the state lock`:** another Terraform run on the same stack is in progress, or an interrupted one left its lock behind. Wait for it to finish. If you're certain nothing is running, `terraform force-unlock <lock ID>` in `infra/terraform/stacks/non-prod` releases it.
- **`AccessDenied`:** your AWS permissions, or an organization policy, don't allow the action.

**The GitHub deploy to `dev` failed:** open the failed run under **Actions → CI** and read the step that failed. `dev` keeps running the previous version. If **Deploy the API** failed, the new version never became healthy; `AWS_PROFILE=<profile> just stack logs dev migrate` and `logs dev api` show why.
