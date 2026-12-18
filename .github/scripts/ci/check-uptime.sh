#!/bin/bash
# Loads the page and the API's health from outside AWS, as a visitor does. The address comes from the APP_ORIGIN
# secret, so the log masks it; a failure fails the run, and GitHub emails it.
set -euo pipefail

readonly TRIES=3
readonly RETRY_DELAY_SECONDS=10
readonly PAGE_MARKER='<div id="root">'

main() {
	local page health
	page=$(fetch "$APP_ORIGIN/")
	grep -q "$PAGE_MARKER" <<< "$page"
	echo "the page loads"

	health=$(fetch "$APP_ORIGIN/api/health")
	jq -r '"the API answers, version \(.version)"' <<< "$health"
}

fetch() {
	local url=$1
	local retries=(--retry "$TRIES" --retry-delay "$RETRY_DELAY_SECONDS" --retry-all-errors)

	curl -fsS "${retries[@]}" "$url"
}

main "$@"
