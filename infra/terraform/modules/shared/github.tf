# --- GitHub Actions sign-in ---

resource "aws_iam_openid_connect_provider" "github" {
  count = var.create_github_oidc_provider ? 1 : 0

  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
  # No thumbprints: AWS checks GitHub's certificate against its own trusted authorities.

  lifecycle {
    prevent_destroy = true
  }
}
