#!/bin/bash
# Checks the release from outside, as a visitor reaches it: the page, and the API answering with $VERSION. A new
# machine's Caddy asks Let's Encrypt for its certificate as it starts, so the page gets more tries than the API.
set -euo pipefail

# shellcheck source=SCRIPTDIR/parameters.sh
source "$(dirname "$0")/parameters.sh"

main() {
	local app_origin
	read_web_parameter app-origin app_origin

	fetch "$PAGE_TRIES" "$app_origin/" | grep -q '<div id="root">'
	fetch "$HEALTH_TRIES" "$app_origin/api/health" | jq -e --arg version "$VERSION" '.version == $version'
}

fetch() {
	curl -fsS --retry "$1" --retry-delay "$RETRY_DELAY_SECONDS" --retry-all-errors "$2"
}

main "$@"
