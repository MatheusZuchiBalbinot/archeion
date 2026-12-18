#!/bin/bash
# Opens the drift issue, or comments on the one already open, with a link to the run whose summary lists what would
# change. Only that link goes in: the summary stays in the run, where the plan's values were already left out.
set -euo pipefail

readonly LABEL=infra-drift
readonly LABEL_COLOR=d93f0b
readonly TITLE="The AWS account differs from the Terraform"
readonly RUNBOOK=docs/runbooks/infra-drift.md

main() {
	local run_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
	local today
	today=$(date -u +%Y-%m-%d)
	local note="The plan of $today is not empty: $run_url. What to do: $RUNBOOK."

	gh label create "$LABEL" --color "$LABEL_COLOR" --description "Found by the Drift workflow" --force > /dev/null
	local open_issue
	open_issue=$(gh issue list --label "$LABEL" --state open --limit 1 --json number --jq '.[0].number // empty')

	if [ -n "$open_issue" ]; then
		gh issue comment "$open_issue" --body "$note" > /dev/null
		echo "commented on #$open_issue"
	else
		gh issue create --title "$TITLE" --label "$LABEL" --body "$note" > /dev/null
		echo "opened the drift issue"
	fi
}

main "$@"
