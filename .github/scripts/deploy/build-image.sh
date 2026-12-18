#!/bin/bash
# Builds the release's API image and pushes it to ECR. Tags are immutable, so a re-run keeps the image the tag has.
# The image is built under a local name, and its digest goes to the step's outputs for the build attestation.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/registry.sh
source "$(dirname "$0")/../lib/registry.sh"

readonly DOCKERFILE=apps/api/Dockerfile
readonly LOCAL_IMAGE="$REPOSITORY:$VERSION"

main() {
	registry_login
	push_unless_there "$REGISTRY/$LOCAL_IMAGE"
	echo "digest=$(image_digest)" >> "${GITHUB_OUTPUT:-/dev/null}"
}

push_unless_there() {
	local image=$1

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

image_digest() {
	local this_tag=(--repository-name "$REPOSITORY" --image-ids "imageTag=$VERSION")
	local digest_only=(--query 'imageDetails[0].imageDigest' --output text)
	aws ecr describe-images "${this_tag[@]}" "${digest_only[@]}"
}

main "$@"
