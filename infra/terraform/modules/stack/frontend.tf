# The stack's public address: one CloudFront distribution that serves
#   /api/*        the stack's API, through the shared VPC origin and load balancer
#   everything else  the React app's files, from a private S3 bucket
# The browser calls the API on the same address it loaded the app from, so no CORS setup is needed.

# --- Bucket for the built React app ---

resource "aws_s3_bucket" "frontend" {
  #checkov:skip=CKV_AWS_18:Access logging isn't needed for built app files anyone can download through CloudFront.
  #checkov:skip=CKV_AWS_144:Cross-region replication isn't needed; the files are rebuilt from Git.
  #checkov:skip=CKV_AWS_145:Encrypted with S3-managed keys; a customer-managed KMS key adds cost without a requirement.
  #checkov:skip=CKV_AWS_21:Versioning isn't needed; every deploy uploads a full build from Git.
  #checkov:skip=CKV2_AWS_62:No event notifications are needed.
  #checkov:skip=CKV2_AWS_61:Deploys replace files; there's nothing to expire.
  bucket = "${local.prefix}-frontend-${local.account}-${local.region}"

  # Temporary stacks are emptied on destroy. Protected stacks keep their files.
  force_destroy = !var.protected
}

resource "aws_s3_bucket_ownership_controls" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Only this stack's CloudFront distribution can read the files.
data "aws_iam_policy_document" "frontend_bucket" {
  statement {
    sid       = "CloudFrontReadsFiles"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.frontend.arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.frontend.arn]
    }
  }

  statement {
    sid     = "DenyInsecureTransport"
    effect  = "Deny"
    actions = ["s3:*"]
    resources = [
      aws_s3_bucket.frontend.arn,
      "${aws_s3_bucket.frontend.arn}/*",
    ]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "frontend" {
  bucket = aws_s3_bucket.frontend.id
  policy = data.aws_iam_policy_document.frontend_bucket.json

  depends_on = [aws_s3_bucket_public_access_block.frontend]
}

# --- CloudFront ---

resource "aws_cloudfront_origin_access_control" "frontend" {
  name                              = "${local.prefix}-frontend"
  description                       = "Lets the ${var.name} stack's distribution read its S3 bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_function" "spa_routing" {
  name    = "${local.prefix}-spa-routing"
  comment = "Serves index.html for the React app's routes"
  runtime = "cloudfront-js-2.0"
  code    = file("${path.module}/spa-routing.js")
  publish = true
}

# AWS managed policies, looked up by name.
data "aws_cloudfront_cache_policy" "caching_optimized" {
  name = "Managed-CachingOptimized"
}

data "aws_cloudfront_cache_policy" "caching_disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_viewer" {
  name = "Managed-AllViewer"
}

data "aws_cloudfront_response_headers_policy" "security_headers" {
  name = "Managed-SecurityHeadersPolicy"
}

locals {
  frontend_origin = "frontend"
  api_origin      = "api"
}

resource "aws_cloudfront_distribution" "frontend" {
  #checkov:skip=CKV_AWS_68:A web application firewall costs about $10/month per distribution; revisit before a public launch.
  #checkov:skip=CKV2_AWS_47:No web application firewall yet; see CKV_AWS_68.
  #checkov:skip=CKV_AWS_86:Access logs aren't needed yet; the API writes its own logs.
  #checkov:skip=CKV_AWS_174:The default *.cloudfront.net certificate doesn't allow setting a minimum TLS version; a custom domain will.
  #checkov:skip=CKV2_AWS_42:Uses the default *.cloudfront.net certificate until there's a custom domain.
  #checkov:skip=CKV_AWS_310:One origin per path; there's no second copy to fail over to.
  #checkov:skip=CKV_AWS_374:The app is open to curators in any country.
  enabled             = true
  comment             = local.prefix
  default_root_object = "index.html"
  http_version        = "http2and3"
  is_ipv6_enabled     = true
  price_class         = "PriceClass_100" # Edge locations in North America and Europe only, the cheapest option

  origin {
    origin_id                = local.frontend_origin
    domain_name              = aws_s3_bucket.frontend.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.frontend.id
  }

  # The shared internal load balancer, reached privately through the VPC origin.
  origin {
    origin_id   = local.api_origin
    domain_name = data.aws_lb.main.dns_name

    vpc_origin_config {
      vpc_origin_id = data.aws_ssm_parameter.vpc_origin_id.insecure_value
    }
  }

  # The React app. Files are cached at the edge; index.html is uploaded with no-cache,
  # so a new deploy shows up right away.
  default_cache_behavior {
    target_origin_id           = local.frontend_origin
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_optimized.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security_headers.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.spa_routing.arn
    }
  }

  # The API. Nothing is cached, and the viewer's request is passed on whole, including the
  # Host header (the distribution's hostname), which the load balancer rule matches on.
  ordered_cache_behavior {
    path_pattern               = "/api/*"
    target_origin_id           = local.api_origin
    viewer_protocol_policy     = "https-only"
    allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_disabled.id
    origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_viewer.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security_headers.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
