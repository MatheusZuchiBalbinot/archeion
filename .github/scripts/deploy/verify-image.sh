#!/bin/bash
# Checks the build attestation of the release's API image before the machine runs it: it has to come from this
# repository's Deploy image workflow, on the release's tag.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/registry.sh
source "$(dirname "$0")/../lib/registry.sh"

readonly SIGNER_WORKFLOW="$GITHUB_REPOSITORY/.github/workflows/deploy-image.yml"

main() {
	local image="oci://$REGISTRY/$REPOSITORY:$VERSION"
	local expected_source=(--repo "$GITHUB_REPOSITORY" --signer-workflow "$SIGNER_WORKFLOW")
	local expected_tag=(--source-ref "refs/tags/$VERSION")

	registry_login
	quietly gh attestation verify "$image" "${expected_source[@]}" "${expected_tag[@]}"
	echo "$REPOSITORY:$VERSION was built by $SIGNER_WORKFLOW on $VERSION"
}

main "$@"
