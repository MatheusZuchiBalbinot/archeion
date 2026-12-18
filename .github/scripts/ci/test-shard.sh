#!/bin/bash
# One share of a package's unit tests, for the CI's matrix: `test-shard.sh <folder> <index>/<count>`. The run keeps its
# results and coverage as a Vitest blob in .vitest-reports, which merge-coverage.sh joins once every share is done.
# A share alone covers only part of the code, so the floors of the package's Vitest config are checked there, not here.
set -euo pipefail

readonly NO_FLOORS=(
	--coverage.thresholds.statements=0
	--coverage.thresholds.branches=0
	--coverage.thresholds.functions=0
	--coverage.thresholds.lines=0
)

main() {
	local folder=$1 shard=$2

	cd "$folder"
	pnpm exec vitest run --shard="$shard" --coverage "${NO_FLOORS[@]}" \
		--reporter=default --reporter=blob --outputFile.blob=".vitest-reports/blob-${shard%%/*}.json"
}

main "$@"
