#!/bin/bash
# Has the API machine put $VERSION in place through the release document, which runs its release.sh with the version
# and nothing else, and waits for it.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine-command.sh
source "$(dirname "$0")/../lib/machine-command.sh"

main() {
	local parameters
	parameters=$(jq -n --arg version "$VERSION" '{version: [$version]}')
	run_on_machine "$RELEASE_DOCUMENT" "$RELEASE_TIMEOUT_SECONDS" "$parameters"
}

main "$@"
