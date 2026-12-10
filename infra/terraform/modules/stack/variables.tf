variable "name" {
  description = "The stack's name, such as dev or test1. Starts every resource name, after shared_name."
  type        = string

  validation {
    condition     = var.name != "default"
    error_message = "Choose a stack with `terraform workspace select <stack>` (or `workspace new`); the default workspace isn't a stack."
  }

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{0,18}[a-z0-9]$", var.name))
    error_message = "Stack names are 2–20 characters: lowercase letters, digits and hyphens, starting with a letter."
  }
}

variable "shared_name" {
  description = "Name of the account's shared resources (VPC, cluster, registry, database server, load balancer)."
  type        = string
  default     = "vci-v4"
}

variable "api_image_tag" {
  description = "Tag of the API image in the registry for the task definitions Terraform creates, such as a git commit hash. Deploys decide which version the service runs."
  type        = string
}

variable "protected" {
  description = "Long-lived stack (dev, curation-test, prod). Terraform refuses to destroy it, and its frontend bucket isn't emptied on destroy."
  type        = bool
  default     = false
}

variable "use_spot" {
  description = "Run the API on Fargate Spot: up to 70% cheaper, but AWS can stop the container with two minutes' warning and ECS starts a new one."
  type        = bool
  default     = false
}

variable "api_cpu" {
  description = "CPU units for the API task (1024 = one vCPU)."
  type        = number
  default     = 256
}

variable "api_memory" {
  description = "Memory for the API task, in MB. Must be a size Fargate allows for api_cpu."
  type        = number
  default     = 512
}

variable "api_desired_count" {
  description = "Number of API containers to keep running."
  type        = number
  default     = 1
}

variable "log_retention_days" {
  description = "Days to keep the API's logs."
  type        = number
  default     = 30
}

variable "github_repository" {
  description = "GitHub repository (owner/name) that may deploy this stack from its GitHub environment of the same name, such as ClinGen/vci-v4. Null: no deploys from GitHub."
  type        = string
  default     = null

  validation {
    condition     = var.github_repository == null || can(regex("^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$", var.github_repository))
    error_message = "Use the owner/name form, such as ClinGen/vci-v4."
  }
}
