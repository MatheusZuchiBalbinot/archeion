#!/bin/bash
# Joins the shares of each package's unit tests (test-shard.sh) into one report: the coverage of the whole suite, with
# the floors of the package's Vitest config, and the summary coverage-summary.sh writes to the run's page.
#
#   merge-coverage.sh <folder>   the shares' artifacts downloaded there, one folder each, named vitest-<package>-<n>
set -euo pipefail
shopt -s nullglob

main() {
	local downloaded=$1 share package folder

	for share in "$downloaded"/vitest-*; do
		package=$(basename "$share" | cut -d- -f2)
		folder=$(package_folder "$package")
		mkdir -p "$folder/.vitest-reports"
		cp "$share"/*.json "$folder/.vitest-reports/"
	done

	for reports in apps/*/.vitest-reports packages/*/.vitest-reports; do
		(cd "${reports%/.vitest-reports}" && pnpm exec vitest run --merge-reports .vitest-reports --coverage)
	done
}

package_folder() {
	case $1 in
		shared) echo packages/shared ;;
		*) echo "apps/$1" ;;
	esac
}

main "$@"
