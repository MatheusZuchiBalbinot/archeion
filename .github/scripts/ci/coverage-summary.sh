#!/bin/bash
# Each package's share of lines, branches and functions the tests reach, as a table on the run's page. The API and the
# web fail the tests themselves under the floors in their Vitest configs.
set -euo pipefail
shopt -s nullglob

readonly SUMMARIES=(apps/*/coverage/coverage-summary.json packages/*/coverage/coverage-summary.json)

main() {
	{
		echo '| Package | Lines | Branches | Functions |'
		echo '| --- | --- | --- | --- |'
		for summary in "${SUMMARIES[@]}"; do
			row "$summary"
		done
	} >> "$GITHUB_STEP_SUMMARY"
}

row() {
	jq -r --arg package "${1%%/coverage/*}" \
		'"| \($package) | \(.total.lines.pct)% | \(.total.branches.pct)% | \(.total.functions.pct)% |"' "$1"
}

main "$@"
