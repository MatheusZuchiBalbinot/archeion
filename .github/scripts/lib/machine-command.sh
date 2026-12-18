# shellcheck shell=bash
# Runs a Session Manager document on the API machine for a workflow and follows it. Only the lines the machine's
# script echoes come back to the public log. Sourced by the scripts that need it, with API_MACHINE set.

readonly WAITING_STATUSES="Pending InProgress Delayed"
readonly CHECK_INTERVAL_SECONDS=5

# `run_on_machine <document> <timeout seconds> [parameters as JSON]`: fails unless the machine reports Success.
run_on_machine() {
	local document=$1 timeout_seconds=$2 parameters=${3:-"{}"}
	local instance command status

	instance=$(find_machine)
	local target=(--instance-ids "$instance" --document-name "$document")
	local run=(--timeout-seconds "$timeout_seconds" --parameters "$parameters")
	local output=(--query Command.CommandId --output text)
	command=$(aws ssm send-command "${target[@]}" "${run[@]}" "${output[@]}")
	status=$(wait_for "$command" "$instance" "$timeout_seconds")
	invocation "$command" "$instance" '[StandardOutputContent, StandardErrorContent]'
	echo "The machine finished with $status"
	[ "$status" = Success ]
}

find_machine() {
	local named_the_api_machine="Name=tag:Name,Values=$API_MACHINE"
	local running=Name=instance-state-name,Values=running
	local first_instance_id='Reservations[0].Instances[0].InstanceId'
	local filters=(--filters "$named_the_api_machine" "$running")
	local output=(--query "$first_instance_id" --output text)

	aws ec2 describe-instances "${filters[@]}" "${output[@]}"
}

# The CLI's own waiter gives up after 100 seconds, far short of a document's limit.
wait_for() {
	local command=$1 instance=$2 timeout_seconds=$3
	local checks=$((timeout_seconds / CHECK_INTERVAL_SECONDS))
	local status=Pending

	for _ in $(seq "$checks"); do
		status=$(invocation "$command" "$instance" Status 2> /dev/null || echo Pending)
		if [[ " $WAITING_STATUSES " != *" $status "* ]]; then
			break
		fi
		sleep "$CHECK_INTERVAL_SECONDS"
	done
	echo "$status"
}

invocation() {
	aws ssm get-command-invocation --command-id "$1" --instance-id "$2" --query "$3" --output text
}
