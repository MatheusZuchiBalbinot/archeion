# The API's release images, one per tag. A tag cannot be pushed twice, so what runs as v1.2.3 is always the image CI
# built for v1.2.3.
resource "aws_ecr_repository" "api" {
  name                 = module.names.api_repository
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }
}

# The last kept_release_images releases stay, for a rollback; layers no tag uses go after untagged_image_days.
resource "aws_ecr_lifecycle_policy" "api" {
  repository = aws_ecr_repository.api.name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Untagged layers"
        selection = {
          tagStatus   = "untagged"
          countType   = "sinceImagePushed"
          countUnit   = "days"
          countNumber = local.untagged_image_days
        }
        action = { type = "expire" }
      },
      {
        rulePriority = 2
        description  = "The last ${local.kept_release_images} releases"
        selection = {
          tagStatus      = "tagged"
          tagPatternList = [local.release_tag_glob]
          countType      = "imageCountMoreThan"
          countNumber    = local.kept_release_images
        }
        action = { type = "expire" }
      },
    ]
  })
}
