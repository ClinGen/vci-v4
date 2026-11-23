# Shared resources are looked up by name and never changed here, so working on a stack
# can't affect the network, the database server or another stack.

locals {
  prefix   = "${var.shared_name}-${var.name}"     # vci-v4-dev
  db_name  = "vci_${replace(var.name, "-", "_")}" # vci_dev: the stack's database and login
  api_port = 8000                                 # backend/Dockerfile
  image    = "${data.aws_ecr_repository.api.repository_url}:${var.api_image_tag}"
  region   = data.aws_region.current.region
  account  = data.aws_caller_identity.current.account_id
}

data "aws_caller_identity" "current" {}

data "aws_region" "current" {}

data "aws_vpc" "main" {
  tags = {
    Name = var.shared_name
  }
}

data "aws_subnets" "public" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.main.id]
  }

  tags = {
    Tier = "public"
  }

  lifecycle {
    postcondition {
      condition     = length(self.ids) >= 2
      error_message = "Expected public subnets in at least two availability zones. Apply the account's network folder first."
    }
  }
}

data "aws_security_group" "api" {
  name   = "${var.shared_name}-api"
  vpc_id = data.aws_vpc.main.id
}

data "aws_ecs_cluster" "main" {
  cluster_name = var.shared_name
}

data "aws_ecr_repository" "api" {
  name = "${var.shared_name}-api"
}

# Fails the plan early if the image tag hasn't been pushed.
data "aws_ecr_image" "api" {
  repository_name = data.aws_ecr_repository.api.name
  image_tag       = var.api_image_tag
}

data "aws_lb" "main" {
  name = var.shared_name
}

data "aws_lb_listener" "http" {
  load_balancer_arn = data.aws_lb.main.arn
  port              = 80
}

data "aws_db_instance" "main" {
  db_instance_identifier = var.shared_name
}

# Published by the shared folder; there's no lookup for VPC origins by name.
data "aws_ssm_parameter" "vpc_origin_id" {
  name = "/${var.shared_name}/shared/cloudfront-vpc-origin-id"
}

# Long-lived stacks can't be destroyed: `terraform destroy` stops at this resource.
# Destroying one takes removing it from the protected list in a reviewed pull request.
resource "terraform_data" "protected" {
  count = var.protected ? 1 : 0
  input = var.name

  lifecycle {
    prevent_destroy = true
  }
}
