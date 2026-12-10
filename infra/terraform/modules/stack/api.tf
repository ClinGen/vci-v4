# The stack's API: one ECS service behind the shared load balancer.
# Each task runs two containers from the same image:
#   migrate  runs `alembic upgrade head` and exits
#   api      starts only if migrate succeeded, then serves requests on port 8000

resource "aws_cloudwatch_log_group" "api" {
  #checkov:skip=CKV_AWS_158:CloudWatch Logs encrypts log data by default; a customer-managed KMS key adds cost without a requirement.
  #checkov:skip=CKV_AWS_338:Application logs are for debugging; log_retention_days sets how long they're kept.
  name              = "/ecs/${local.prefix}"
  retention_in_days = var.log_retention_days
}

locals {
  log_configuration = {
    logDriver = "awslogs"
    options = {
      awslogs-group         = aws_cloudwatch_log_group.api.name
      awslogs-region        = local.region
      awslogs-stream-prefix = "ecs" # Streams are named ecs/<container>/<task ID>
    }
  }

  # How every container reaches Postgres. The app's DATABASE_URL is left empty, so the Postgres
  # driver reads the standard PG* variables. verify-full checks the server's certificate against
  # the RDS certificates in the image (backend/certs).
  postgres_environment = [
    { name = "PGHOST", value = data.aws_db_instance.main.address },
    { name = "PGPORT", value = tostring(data.aws_db_instance.main.port) },
    { name = "PGSSLMODE", value = "verify-full" },
    { name = "PGSSLROOTCERT", value = "/app/certs/rds-us-west-2-bundle.pem" },
  ]

  # The app container's root filesystem is read-only; /tmp is the only writable folder.
  tmp_volume = "tmp"
  read_only_filesystem = {
    readonlyRootFilesystem = true
    mountPoints            = [{ sourceVolume = local.tmp_volume, containerPath = "/tmp", readOnly = false }]
  }

  stack_login = [
    { name = "PGUSER", valueFrom = "${aws_secretsmanager_secret.database.arn}:username::" },
    { name = "PGPASSWORD", valueFrom = "${aws_secretsmanager_secret.database.arn}:password::" },
  ]
  api_environment = concat(local.postgres_environment, [
    { name = "DATABASE_URL", value = "postgresql+psycopg://" },
    { name = "PGDATABASE", value = local.db_name },
  ])
}

# --- Permissions ---
# The execution role is what ECS uses to start a task: pull the image, write logs, and read
# the secrets it injects. The app itself gets no AWS permissions (no task role) until it needs some.

data "aws_iam_policy_document" "ecs_tasks_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "api_execution" {
  name               = "${local.prefix}-api-execution"
  description        = "Starts the ${var.name} stack's API tasks"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
}

resource "aws_iam_role_policy_attachment" "api_execution" {
  role       = aws_iam_role.api_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "api_secrets" {
  statement {
    sid       = "ReadThisStacksDatabaseLogin"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.database.arn]
  }
}

resource "aws_iam_role_policy" "api_secrets" {
  name   = "read-database-login"
  role   = aws_iam_role.api_execution.id
  policy = data.aws_iam_policy_document.api_secrets.json
}

# --- Task definition ---

resource "aws_ecs_task_definition" "api" {
  family                   = "${local.prefix}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.api_cpu
  memory                   = var.api_memory
  execution_role_arn       = aws_iam_role.api_execution.arn

  runtime_platform {
    cpu_architecture        = "ARM64" # Graviton: up to 20% cheaper than x86 on Fargate
    operating_system_family = "LINUX"
  }

  volume {
    name = local.tmp_volume
  }

  container_definitions = jsonencode([
    merge(local.read_only_filesystem, {
      name             = "migrate"
      image            = local.image
      essential        = false
      command          = ["alembic", "upgrade", "head"]
      environment      = local.api_environment
      secrets          = local.stack_login
      logConfiguration = local.log_configuration
    }),
    merge(local.read_only_filesystem, {
      name             = "api"
      image            = local.image
      essential        = true
      portMappings     = [{ containerPort = local.api_port, protocol = "tcp" }]
      dependsOn        = [{ containerName = "migrate", condition = "SUCCESS" }]
      environment      = local.api_environment
      secrets          = local.stack_login
      logConfiguration = local.log_configuration
    }),
  ])

  # The stack's password must exist before a task can read it.
  depends_on = [aws_secretsmanager_secret_version.database]
}

# --- Load balancer ---

resource "aws_lb_target_group" "api" {
  #checkov:skip=CKV_AWS_378:Load balancer to container traffic stays inside the VPC; HTTPS here would need the app to serve TLS with its own certificate.
  name                 = local.prefix
  port                 = local.api_port
  protocol             = "HTTP"
  target_type          = "ip"
  vpc_id               = data.aws_vpc.main.id
  deregistration_delay = 30 # Seconds to finish open requests before an old container stops

  # /api/health also checks the database, so a container that can't reach it gets replaced.
  health_check {
    path                = "/api/health"
    matcher             = "200"
    interval            = 15
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }
}

# The stack's one rule on the shared listener: requests for its CloudFront hostname come here.
# The priority is left unset, so AWS gives it the next free one.
resource "aws_lb_listener_rule" "api" {
  listener_arn = data.aws_lb_listener.http.arn

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  condition {
    host_header {
      values = [aws_cloudfront_distribution.frontend.domain_name]
    }
  }

  tags = {
    Name = local.prefix
  }
}

# --- Service ---

resource "aws_ecs_service" "api" {
  #checkov:skip=CKV_AWS_333:No NAT gateway: the container reaches ECR, Secrets Manager and outside APIs through its public IP. The shared API security group accepts traffic only from the load balancer.
  name            = "${local.prefix}-api"
  cluster         = data.aws_ecs_cluster.main.arn
  task_definition = aws_ecs_task_definition.api.arn
  desired_count   = var.api_desired_count

  capacity_provider_strategy {
    capacity_provider = var.use_spot ? "FARGATE_SPOT" : "FARGATE"
    weight            = 1
  }

  network_configuration {
    subnets          = data.aws_subnets.public.ids
    security_groups  = [data.aws_security_group.api.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = local.api_port
  }

  # Time for migrations and startup before load balancer health checks count.
  health_check_grace_period_seconds = 60

  # Start the new version alongside the old one, and switch back if it never gets healthy.
  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  propagate_tags          = "SERVICE"
  enable_ecs_managed_tags = true

  # The target group must be attached to the listener before a service can use it.
  depends_on = [aws_lb_listener_rule.api]

  # Deploys choose which task definition version runs: GitHub Actions on stacks that deploy
  # from GitHub, `aws ecs update-service` on others (docs/deploy.md). Without this, the next
  # apply would switch the service back to the version Terraform created.
  lifecycle {
    ignore_changes = [task_definition]
  }
}

# --- Database setup task ---
# A one-off task that creates or drops the stack's database and login on the shared server
# (backend/app/admin.py). It signs in with the server's admin login, which the API never sees.
# Run it with the create_database_command and drop_database_command outputs.

resource "aws_iam_role" "admin_execution" {
  name               = "${local.prefix}-admin-execution"
  description        = "Starts the ${var.name} stack's database setup task"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
}

resource "aws_iam_role_policy_attachment" "admin_execution" {
  role       = aws_iam_role.admin_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "admin_secrets" {
  statement {
    sid     = "ReadAdminAndStackLogins"
    actions = ["secretsmanager:GetSecretValue"]
    resources = [
      aws_secretsmanager_secret.database.arn,
      data.aws_db_instance.main.master_user_secret[0].secret_arn,
    ]
  }
}

resource "aws_iam_role_policy" "admin_secrets" {
  name   = "read-database-logins"
  role   = aws_iam_role.admin_execution.id
  policy = data.aws_iam_policy_document.admin_secrets.json
}

resource "aws_ecs_task_definition" "admin" {
  family                   = "${local.prefix}-admin"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 256
  memory                   = 512
  execution_role_arn       = aws_iam_role.admin_execution.arn

  runtime_platform {
    cpu_architecture        = "ARM64"
    operating_system_family = "LINUX"
  }

  volume {
    name = local.tmp_volume
  }

  container_definitions = jsonencode([
    merge(local.read_only_filesystem, {
      name      = "admin"
      image     = local.image
      essential = true
      # Replaced by the command in the create/drop outputs.
      command = ["python", "-m", "app.admin", "--help"]
      environment = concat(local.postgres_environment, [
        { name = "PGDATABASE", value = "postgres" },
        { name = "STACK_DB_NAME", value = local.db_name },
      ])
      secrets = [
        { name = "PGUSER", valueFrom = "${data.aws_db_instance.main.master_user_secret[0].secret_arn}:username::" },
        { name = "PGPASSWORD", valueFrom = "${data.aws_db_instance.main.master_user_secret[0].secret_arn}:password::" },
        { name = "STACK_DB_PASSWORD", valueFrom = "${aws_secretsmanager_secret.database.arn}:password::" },
      ]
      logConfiguration = local.log_configuration
    }),
  ])

  # The stack's password must exist before the task can read it.
  depends_on = [aws_secretsmanager_secret_version.database]
}
