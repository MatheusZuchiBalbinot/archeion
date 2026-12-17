#!/bin/bash
# Builds the release's API image and pushes it to ECR as $IMAGE. Tags are immutable, so a re-run keeps the image the
# tag already has.
set -euo pipefail

readonly DOCKERFILE=apps/api/Dockerfile

main() {
	if docker manifest inspect "$IMAGE" > /dev/null 2>&1; then
		echo "$VERSION is already in the registry"
		return
	fi
	docker build -f "$DOCKERFILE" --build-arg APP_VERSION="$VERSION" -t "$IMAGE" .
	docker push "$IMAGE"
}

main "$@"
