#!/bin/bash
# Checks the release from outside, as a visitor reaches it: the page, and the API answering with $VERSION. A new
# machine's Caddy asks Let's Encrypt for its certificate as it starts, so the page gets more tries than the API.
set -euo pipefail

main() {
	local app_origin
	app_origin=$(aws ssm get-parameter --name "$WEB_PARAMETERS/app-origin" --query Parameter.Value --output text)

	fetch "$PAGE_TRIES" "$app_origin/" | grep -q '<div id="root">'
	fetch "$HEALTH_TRIES" "$app_origin/api/health" | jq -e --arg version "$VERSION" '.version == $version'
}

fetch() {
	curl -fsS --retry "$1" --retry-delay "$RETRY_DELAY_SECONDS" --retry-all-errors "$2"
}

main "$@"
