#!/bin/bash
# Each package's share of lines, branches and functions the tests reach, as a table on the run's page. The API and the
# web fail the tests themselves under the floors in their Vitest configs.
set -euo pipefail
shopt -s nullglob

readonly SUMMARY_FILE=coverage/coverage-summary.json
readonly SUMMARIES=(apps/*/"$SUMMARY_FILE" packages/*/"$SUMMARY_FILE")
# shellcheck disable=SC2016 # jq's own variables
readonly ROW_FORMAT='
	[$package, .total.lines.pct, .total.branches.pct, .total.functions.pct]
	| "| \(.[0]) | \(.[1])% | \(.[2])% | \(.[3])% |"'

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
	local summary=$1
	local package=${summary%%/coverage/*}

	jq -r --arg package "$package" "$ROW_FORMAT" "$summary"
}

main "$@"
