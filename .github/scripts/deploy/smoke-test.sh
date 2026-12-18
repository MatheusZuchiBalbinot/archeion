#!/bin/bash
# Checks the release from outside, as a visitor reaches it: the page, and the API answering with $VERSION. A new
# machine's Caddy asks Let's Encrypt for its certificate as it starts, so the page gets more tries than the API.
set -euo pipefail

# shellcheck source=SCRIPTDIR/parameters.sh
source "$(dirname "$0")/parameters.sh"

main() {
	local app_origin page health
	read_web_parameter app-origin app_origin

	page=$(fetch "$PAGE_TRIES" "$app_origin/")
	grep -q '<div id="root">' <<< "$page"

	health=$(fetch "$HEALTH_TRIES" "$app_origin/api/health")
	jq -e --arg version "$VERSION" '.version == $version' <<< "$health"
}

fetch() {
	local tries=$1 url=$2
	local retries=(--retry "$tries" --retry-delay "$RETRY_DELAY_SECONDS" --retry-all-errors)

	curl -fsS "${retries[@]}" "$url"
}

main "$@"
