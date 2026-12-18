#!/bin/bash
# The Playwright version in the lockfile, as the step output `version`, to key the browser cache.
set -euo pipefail

main() {
	local version_line version
	version_line=$(pnpm --filter @archeion/web exec playwright --version)
	version=${version_line#Version }

	echo "version=$version" >> "$GITHUB_OUTPUT"
}

main "$@"
