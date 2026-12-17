#!/bin/bash
# Builds the web app with the files' origin its uploads and downloads go to.
set -euo pipefail

# shellcheck source=SCRIPTDIR/parameters.sh
source "$(dirname "$0")/parameters.sh"

main() {
	local files_origin
	read_web_parameter files-origin files_origin
	ARCHEION_FILES_ORIGIN="$files_origin" pnpm --filter @archeion/web... build
}

main "$@"
