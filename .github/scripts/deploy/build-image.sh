#!/bin/bash
# Builds the release's API image and pushes it to ECR. Tags are immutable, so a re-run keeps the image the tag has.
# The registry's address carries the account id, so the image is built under a local name, and the login's and the
# push's output stay in a file, printed only on a failure and with the address left out.
set -euo pipefail

readonly DOCKERFILE=apps/api/Dockerfile
readonly OUTPUT="${RUNNER_TEMP:-/tmp}/registry.log"
readonly LOCAL_IMAGE="$REPOSITORY:$VERSION"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
readonly REGISTRY="$ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"

main() {
	local image="$REGISTRY/$LOCAL_IMAGE"

	aws ecr get-login-password | quietly docker login --username AWS --password-stdin "$REGISTRY"
	trap 'docker logout "$REGISTRY" > /dev/null 2>&1' EXIT

	if docker manifest inspect "$image" > /dev/null 2>&1; then
		echo "$LOCAL_IMAGE is already in the registry"
		return
	fi
	local build_options=(--file "$DOCKERFILE" --build-arg APP_VERSION="$VERSION" --tag "$LOCAL_IMAGE")
	docker build "${build_options[@]}" .
	docker tag "$LOCAL_IMAGE" "$image"
	quietly docker push "$image"
	echo "Pushed $LOCAL_IMAGE"
}

quietly() {
	if "$@" > "$OUTPUT" 2>&1; then
		return
	fi
	sed "s|$REGISTRY|<registry>|g" "$OUTPUT" >&2
	exit 1
}

main "$@"
