#!/bin/bash
# Has the API machine put $VERSION in place through the release document, which runs its release.sh with the version
# and nothing else, and waits for it. Only the lines release.sh echoes come back to this public log.
set -euo pipefail

readonly WAITING_STATUSES="Pending InProgress Delayed"

main() {
	local instance command status

	instance=$(find_machine)
	command=$(send_release "$instance")
	status=$(wait_for "$command" "$instance")
	print_output "$command" "$instance"
	echo "The machine finished with $status"
	[ "$status" = Success ]
}

find_machine() {
	aws ec2 describe-instances \
		--filters "Name=tag:Name,Values=$API_MACHINE" Name=instance-state-name,Values=running \
		--query 'Reservations[0].Instances[0].InstanceId' --output text
}

send_release() {
	local parameters
	parameters=$(jq -n --arg version "$VERSION" '{version: [$version]}')

	aws ssm send-command --instance-ids "$1" --document-name "$RELEASE_DOCUMENT" --comment "Release $VERSION" \
		--timeout-seconds "$RELEASE_TIMEOUT_SECONDS" --parameters "$parameters" --query Command.CommandId --output text
}

# The CLI's own waiter gives up after 100 seconds, far short of the document's limit.
wait_for() {
	local checks=$((RELEASE_TIMEOUT_SECONDS / RELEASE_CHECK_INTERVAL_SECONDS))
	local status=Pending

	for _ in $(seq "$checks"); do
		status=$(invocation "$1" "$2" Status 2> /dev/null || echo Pending)
		if [[ " $WAITING_STATUSES " != *" $status "* ]]; then
			break
		fi
		sleep "$RELEASE_CHECK_INTERVAL_SECONDS"
	done
	echo "$status"
}

print_output() {
	invocation "$1" "$2" '[StandardOutputContent, StandardErrorContent]'
}

invocation() {
	aws ssm get-command-invocation --command-id "$1" --instance-id "$2" --query "$3" --output text
}

main "$@"
