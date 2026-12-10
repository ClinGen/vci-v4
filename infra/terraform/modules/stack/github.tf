# --- Deploying from GitHub Actions ---
# A role that GitHub Actions can use to deploy this stack, only from the GitHub environment
# named after the stack (for example `dev`) in github_repository. The environment's settings
# in GitHub decide which branches can deploy. The role can update this stack's app and
# frontend, and nothing else: no infrastructure changes, no other stacks.

locals {
  github_deploy = var.github_repository != null
}

# The account's GitHub Actions sign-in, created by the shared folder (or already there).
data "aws_iam_openid_connect_provider" "github" {
  count = local.github_deploy ? 1 : 0
  url   = "https://token.actions.githubusercontent.com"
}

# Who can use the role.
data "aws_iam_policy_document" "github_trust" {
  count = local.github_deploy ? 1 : 0

  statement {
    sid     = "GitHubEnvironment"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [data.aws_iam_openid_connect_provider.github[0].arn]
    }

    # Tokens meant for AWS...
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    # ...from a job in this repository that uses the stack's environment.
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:${var.github_repository}:environment:${var.name}"]
    }
  }
}

resource "aws_iam_role" "github_deploy" {
  count = local.github_deploy ? 1 : 0

  name                 = "${local.prefix}-github-deploy"
  description          = "Lets GitHub Actions deploy the ${var.name} stack from ${var.github_repository}'s ${var.name} environment"
  assume_role_policy   = data.aws_iam_policy_document.github_trust[0].json
  max_session_duration = 3600 # One hour, the shortest AWS allows for a role's maximum
}

# What the role can do.
data "aws_iam_policy_document" "github_deploy" {
  count = local.github_deploy ? 1 : 0

  statement {
    sid       = "ReadDeploySettings"
    actions   = ["ssm:GetParameter"]
    resources = [aws_ssm_parameter.deploy_settings[0].arn]
  }

  # Push API images. Signing in to the registry can't be limited to one repository.
  statement {
    sid       = "SignInToRegistry"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid = "PushApiImages"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:InitiateLayerUpload",
      "ecr:UploadLayerPart",
      "ecr:CompleteLayerUpload",
      "ecr:PutImage",
      "ecr:BatchGetImage",
      "ecr:DescribeImages", # to skip the build when the commit's image is already there
    ]
    resources = [data.aws_ecr_repository.api.arn]
  }

  # Register new revisions of the stack's task definitions with the new image.
  # AWS doesn't support limiting these two to one task definition.
  statement {
    sid = "RegisterTaskDefinitions"
    actions = [
      "ecs:RegisterTaskDefinition",
      "ecs:DescribeTaskDefinition",
    ]
    resources = ["*"]
  }

  # New task definitions name the stack's execution roles, so registering them and starting
  # the service with them needs permission to hand those roles to ECS, and only to ECS.
  statement {
    sid       = "PassExecutionRolesToEcs"
    actions   = ["iam:PassRole"]
    resources = [aws_iam_role.api_execution.arn, aws_iam_role.admin_execution.arn]

    condition {
      test     = "StringEquals"
      variable = "iam:PassedToService"
      values   = ["ecs-tasks.amazonaws.com", "ecs.amazonaws.com"]
    }
  }

  statement {
    sid = "DeployApiService"
    actions = [
      "ecs:UpdateService",
      "ecs:DescribeServices",
    ]
    resources = [aws_ecs_service.api.id]
  }

  # Upload the built frontend, and remove files from older builds.
  statement {
    sid       = "ListFrontendBucket"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.frontend.arn]
  }

  statement {
    sid = "UploadFrontend"
    actions = [
      "s3:PutObject",
      "s3:DeleteObject",
    ]
    resources = ["${aws_s3_bucket.frontend.arn}/*"]
  }

  statement {
    sid = "RefreshFrontendCache"
    actions = [
      "cloudfront:CreateInvalidation",
      "cloudfront:GetInvalidation",
    ]
    resources = [aws_cloudfront_distribution.frontend.arn]
  }
}

# The names the deploy workflow needs
resource "aws_ssm_parameter" "deploy_settings" {
  #checkov:skip=CKV2_AWS_34:Holds resource names
  count = local.github_deploy ? 1 : 0

  name        = "/${var.shared_name}/stacks/${var.name}/deploy-settings"
  description = "Names the ${var.name} stack's deploy workflow uses"
  type        = "String"
  value = jsonencode({
    cluster                  = data.aws_ecs_cluster.main.cluster_name
    apiService               = aws_ecs_service.api.name
    apiTaskFamily            = aws_ecs_task_definition.api.family
    adminTaskFamily          = aws_ecs_task_definition.admin.family
    imageRepository          = data.aws_ecr_repository.api.repository_url
    frontendBucket           = aws_s3_bucket.frontend.bucket
    cloudfrontDistributionId = aws_cloudfront_distribution.frontend.id
    url                      = "https://${aws_cloudfront_distribution.frontend.domain_name}"
  })
}

resource "aws_iam_role_policy" "github_deploy" {
  count = local.github_deploy ? 1 : 0

  name   = "deploy-app-and-frontend"
  role   = aws_iam_role.github_deploy[0].id
  policy = data.aws_iam_policy_document.github_deploy[0].json
}
