#!/usr/bin/env bash
# Creates, deploys and deletes VCI v4 stacks in an AWS account. Run from anywhere in the
# repository, with the AWS profile in front:
#
#   AWS_PROFILE=<profile> infra/stack.sh <command> <stack>
#
# Commands:
#   create <stack>             Create a stack and deploy the current commit to it. Safe to rerun
#                              if it stops partway.
#   deploy <stack>             Deploy the current commit's API, then its frontend
#   deploy-api <stack>         Deploy the current commit's API only
#   deploy-frontend <stack>    Build and upload the frontend only
#   plan <stack>               Preview infrastructure changes
#   apply <stack>              Apply infrastructure changes (Terraform shows the plan and asks)
#   create-database <stack>    Create the stack's database and login, or reset its password
#   status <stack>             Show what's running, and check the site
#   logs <stack> [container]   Follow the logs, optionally for one container: api, migrate, admin
#   delete <stack>             Drop the stack's database, then delete the stack (asks first)
#
# Stack names are 2-20 lowercase letters, digits and hyphens, starting with a letter. Stacks that
# GitHub deploys (dev) take every command except the deploys. Protected stacks (dev) can't be
# deleted. The API image is named after the current commit, so commit backend/ changes before
# deploying. The frontend is built from your working copy.
#
# Needs: Terraform with this folder initialized (docs/deploy.md), the AWS CLI, Docker, jq, and
# Node from .nvmrc (`nvm use`) for frontend deploys.

set -euo pipefail

REGION=us-west-2
PROJECT=vci-v4
ROOT=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
TF_DIR="$ROOT/infra/terraform/stacks/non-prod"

say() { printf '\n==> %s\n' "$*"; }
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }

usage() {
  sed -n '2,/^$/s/^# \{0,1\}//p' "$0"
  exit 1
}

# --- Checks ---

check_tools() {
  for tool in "$@"; do
    command -v "$tool" >/dev/null || die "$tool isn't installed (see docs/deploy.md, \"Before you start\")."
  done
}

check_stack_name() {
  [[ $STACK =~ ^[a-z][a-z0-9-]{0,18}[a-z0-9]$ ]] ||
    die "\"$STACK\" isn't a valid stack name: 2-20 lowercase letters, digits and hyphens, starting with a letter."
}

# Compare the profile's account with the one Terraform is allowed to use.
check_account() {
  [[ -n ${AWS_PROFILE:-} ]] || die "Put AWS_PROFILE=<profile> in front of the command."
  [[ -f $TF_DIR/terraform.tfvars ]] || die "$TF_DIR/terraform.tfvars is missing (see docs/deploy.md, \"Before you start\")."
  local expected actual
  expected=$(sed -n 's/^account_id *= *"\([0-9]*\)".*/\1/p' "$TF_DIR/terraform.tfvars")
  actual=$(aws sts get-caller-identity --query Account --output text) ||
    die "Couldn't sign in with profile $AWS_PROFILE."
  [[ $actual == "$expected" ]] ||
    die "Profile $AWS_PROFILE points at a different account than terraform.tfvars names."
}

# True when main.tf's list (protected_stacks or github_deploy_stacks) names the stack.
listed_in() {
  grep -q "\"$STACK\"" <<<"$(grep -E "^[[:space:]]*$1[[:space:]]*=" "$TF_DIR/main.tf")"
}

check_not_github_deployed() {
  ! listed_in github_deploy_stacks ||
    die "$STACK deploys from GitHub on every merge to main; it isn't deployed by hand."
}

# --- Terraform ---

# Runs Terraform on the stack's workspace without changing which one is selected.
tf() { TF_WORKSPACE=$STACK terraform -chdir="$TF_DIR" "$@"; }

workspace_exists() {
  grep -qx "$STACK" <<<"$(terraform -chdir="$TF_DIR" workspace list | tr -d ' *')"
}

check_stack_exists() {
  workspace_exists || die "There's no stack named $STACK. Create it with: infra/stack.sh create $STACK"
}

load_outputs() {
  OUTPUTS=$(tf output -json)
  [[ $(jq -r '.url.value // empty' <<<"$OUTPUTS") ]] ||
    die "Stack $STACK has no outputs; finish creating it with: infra/stack.sh create $STACK"
}

output() { jq -r --arg name "$1" '.[$name].value' <<<"$OUTPUTS"; }

# Terraform needs an image tag on every plan. Use the one it last used, as long as the registry
# still has it (it keeps the newest 100), or else the one the API runs now.
image_tag_for_terraform() {
  local tag
  tag=$(output api_image_tag)
  if ! image_exists "$tag"; then
    tag=$(aws ecs describe-task-definition --region "$REGION" --task-definition "$PROJECT-$STACK-api" \
      --query 'taskDefinition.containerDefinitions[0].image' --output text)
    tag=${tag##*:}
  fi
  echo "$tag"
}

# --- API image ---

image_exists() {
  aws ecr describe-images --region "$REGION" --repository-name "$PROJECT-api" \
    --image-ids "imageTag=$1" >/dev/null 2>&1
}

# Builds and pushes the current commit's image unless the registry already has it. Sets TAG and
# IMAGE. Same tag as the deploy workflow: the commit's first 12 characters.
ensure_image() {
  [[ -z $(git -C "$ROOT" status --porcelain -- backend) ]] ||
    die "backend/ has uncommitted changes. Commit them first: the API image is named after the commit."
  TAG=$(git -C "$ROOT" rev-parse HEAD | cut -c1-12)
  local repository
  repository=$(aws ecr describe-repositories --region "$REGION" --repository-names "$PROJECT-api" \
    --query 'repositories[0].repositoryUri' --output text)
  IMAGE="$repository:$TAG"
  if image_exists "$TAG"; then
    say "The API image for $TAG is already in the registry"
    return
  fi
  say "Building and pushing the API image $TAG"
  aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "${repository%%/*}"
  docker build --pull --platform linux/arm64 --target production -t "$IMAGE" "$ROOT/backend"
  docker push "$IMAGE"
}

# --- API ---

# Copies the latest version of a task definition with a new image and registers it, the same way
# the deploy workflow does. Prints the new version's ARN.
register_with_image() {
  aws ecs describe-task-definition --region "$REGION" --task-definition "$1" --query taskDefinition \
    | jq --arg image "$IMAGE" '
        .containerDefinitions |= map(.image = $image)
        | del(.taskDefinitionArn, .revision, .status, .requiresAttributes, .compatibilities,
              .registeredAt, .registeredBy, .deregisteredAt)' \
    > "$WORK_DIR/$1.json"
  aws ecs register-task-definition --region "$REGION" --cli-input-json "file://$WORK_DIR/$1.json" \
    --query taskDefinition.taskDefinitionArn --output text
}

# Waits until ECS has rolled the service onto the given task definition version. Fails if the
# rollout fails or ECS rolls back to the previous version.
wait_for_rollout() {
  local expected=$1 primary state deployed
  say "Waiting for the new API version to become healthy (migrations run first; up to 15 minutes)"
  for _ in $(seq 60); do
    # shellcheck disable=SC2016 # the backticks are JMESPath, not shell
    primary=$(aws ecs describe-services --region "$REGION" --cluster "$(output ecs_cluster_name)" \
      --services "$(output api_service_name)" \
      --query 'services[0].deployments[?status==`PRIMARY`] | [0].[taskDefinition, rolloutState]' --output text)
    read -r deployed state <<<"$primary"
    [[ $deployed == "$expected" ]] ||
      die "ECS rolled back to the previous version. See why with: infra/stack.sh logs $STACK"
    case $state in
      COMPLETED) echo "Healthy."; return ;;
      FAILED) die "The new version never became healthy. See why with: infra/stack.sh logs $STACK" ;;
    esac
    printf '.'
    sleep 15
  done
  die "Still not healthy after 15 minutes. Check: infra/stack.sh status $STACK"
}

deploy_api() {
  ensure_image
  say "Deploying API $TAG"
  local api_arn
  api_arn=$(register_with_image "$PROJECT-$STACK-api")
  aws ecs update-service --region "$REGION" --cluster "$(output ecs_cluster_name)" \
    --service "$(output api_service_name)" --task-definition "$api_arn" >/dev/null
  wait_for_rollout "$api_arn"
  # After the API succeeds, so the database setup task runs the same code.
  register_with_image "$PROJECT-$STACK-admin" >/dev/null
}

# Restarts the API on the version it already has, after its database has been created.
start_api() {
  say "Starting the API"
  local arn
  arn=$(aws ecs update-service --region "$REGION" --cluster "$(output ecs_cluster_name)" \
    --service "$(output api_service_name)" --force-new-deployment \
    --query service.taskDefinition --output text)
  wait_for_rollout "$arn"
}

# Runs the database setup task (create-database or drop-database) and waits for its result.
run_database_task() {
  local action=$1 command arn task_id exit_code
  say "Running $action"
  command=$(output "${action//-/_}_command")
  arn=$(eval "$command")
  [[ $arn == arn:* ]] || die "The $action task didn't start."
  task_id=${arn##*/}
  aws ecs wait tasks-stopped --region "$REGION" --cluster "$(output ecs_cluster_name)" --tasks "$arn"
  exit_code=$(aws ecs describe-tasks --region "$REGION" --cluster "$(output ecs_cluster_name)" --tasks "$arn" \
    --query 'tasks[0].containers[0].exitCode' --output text)
  aws logs tail "$(output log_group)" --region "$REGION" --since 1h --format short \
    --log-stream-names "ecs/admin/$task_id" || true
  [[ $exit_code == 0 ]] || die "$action failed (exit code $exit_code); the log above says why. It's safe to rerun."
}

# --- Frontend ---

deploy_frontend() {
  check_tools node npm
  local wanted
  wanted=$(tr -d 'v[:space:]' <"$ROOT/.nvmrc")
  [[ $(node --version) == "v$wanted".* ]] ||
    die "The frontend needs Node $wanted; this terminal has $(node --version). Run nvm use first."
  say "Building the frontend"
  (cd "$ROOT/frontend" && npm ci && npm run build)

  # Files in assets/ have hashed names, so they're cached for a year. Everything else is checked on
  # every visit. New files go up before old ones are removed. Same as the deploy workflow.
  say "Uploading the frontend"
  local bucket dist
  bucket=$(output frontend_bucket)
  dist="$ROOT/frontend/dist"
  aws s3 sync "$dist/assets" "s3://$bucket/assets" --region "$REGION" --cache-control "public,max-age=31536000,immutable" --no-progress
  aws s3 sync "$dist" "s3://$bucket" --region "$REGION" --exclude "assets/*" --cache-control "no-cache" --delete --no-progress
  aws s3 sync "$dist/assets" "s3://$bucket/assets" --region "$REGION" --delete --no-progress
  aws cloudfront create-invalidation --distribution-id "$(output cloudfront_distribution_id)" --paths "/*" \
    --query Invalidation.Status --output text
}

check_site() {
  local url
  url=$(output url)
  say "Checking $url"
  curl --fail --silent --show-error --retry 5 --retry-all-errors --retry-delay 10 "$url/api/health"
  echo
  curl --fail --silent --show-error --output /dev/null "$url/"
  echo "The app loads: $url"
}

# --- Commands ---

cmd_create() {
  ensure_image
  if ! workspace_exists; then
    say "Creating workspace $STACK"
    local previous
    previous=$(terraform -chdir="$TF_DIR" workspace show)
    terraform -chdir="$TF_DIR" workspace new "$STACK"
    terraform -chdir="$TF_DIR" workspace select "$previous" >/dev/null
  fi
  say "Creating the stack's infrastructure (about 5-10 minutes after you confirm)"
  tf apply -var="api_image_tag=$TAG"
  load_outputs
  run_database_task create-database
  start_api
  if listed_in github_deploy_stacks; then
    echo "The API is running. GitHub uploads $STACK's frontend on the next merge to main."
    return
  fi
  deploy_frontend
  check_site
}

cmd_delete() {
  listed_in protected_stacks && die "$STACK is protected and can't be deleted."
  load_outputs
  printf 'This drops the database of stack %s, then deletes the stack. Terraform shows what it will\n' "$STACK"
  printf 'delete and asks once more after the database is dropped. Type the stack name to go ahead: '
  local answer
  read -r answer
  [[ $answer == "$STACK" ]] || die "Not deleted."
  run_database_task drop-database
  say "Deleting the stack's infrastructure"
  tf destroy -var="api_image_tag=$(image_tag_for_terraform)"
  say "Removing workspace $STACK"
  [[ $(terraform -chdir="$TF_DIR" workspace show) == "$STACK" ]] &&
    terraform -chdir="$TF_DIR" workspace select dev
  terraform -chdir="$TF_DIR" workspace delete "$STACK"
  echo "Stack $STACK is deleted."
}

cmd_status() {
  local service task_definition image
  service=$(aws ecs describe-services --region "$REGION" --cluster "$(output ecs_cluster_name)" \
    --services "$(output api_service_name)" --query 'services[0]')
  task_definition=$(jq -r .taskDefinition <<<"$service")
  image=$(aws ecs describe-task-definition --region "$REGION" --task-definition "$task_definition" \
    --query 'taskDefinition.containerDefinitions[0].image' --output text)
  echo "Stack:       $STACK"
  echo "Address:     $(output url)"
  echo "API image:   ${image##*:} (task definition version ${task_definition##*:})"
  jq -r '"API tasks:   \(.runningCount) running of \(.desiredCount)",
         "Last deploy: \(.deployments[] | select(.status == "PRIMARY") | .rolloutState)"' <<<"$service"
  check_site
}

cmd_logs() {
  local prefix=()
  case ${1:-} in
    "") ;;
    api | migrate | admin) prefix=(--log-stream-name-prefix "ecs/$1") ;;
    *) die "Unknown container \"$1\": choose api, migrate or admin." ;;
  esac
  # ${prefix[@]+…}: macOS's bash 3.2 treats an empty array as unset under set -u.
  aws logs tail "$(output log_group)" --region "$REGION" --since 30m --follow --format short ${prefix[@]+"${prefix[@]}"}
}

# --- Main ---

[[ $# -ge 2 ]] || usage
COMMAND=$1
STACK=$2
shift 2

check_tools terraform aws jq git
check_stack_name
check_account

WORK_DIR=$(mktemp -d)
trap 'rm -rf "$WORK_DIR"' EXIT

case $COMMAND in
  create)
    check_tools docker
    cmd_create
    ;;
  deploy | deploy-api | deploy-frontend)
    check_not_github_deployed
    check_stack_exists
    load_outputs
    case $COMMAND in
      deploy) check_tools docker; deploy_api; deploy_frontend ;;
      deploy-api) check_tools docker; deploy_api ;;
      deploy-frontend) deploy_frontend ;;
    esac
    check_site
    ;;
  plan | apply)
    check_stack_exists
    load_outputs
    tf "$COMMAND" -var="api_image_tag=$(image_tag_for_terraform)"
    ;;
  create-database)
    check_stack_exists
    load_outputs
    run_database_task create-database
    ;;
  status)
    check_stack_exists
    load_outputs
    cmd_status
    ;;
  logs)
    check_stack_exists
    load_outputs
    cmd_logs "$@"
    ;;
  delete)
    check_stack_exists
    cmd_delete
    ;;
  *) usage ;;
esac
