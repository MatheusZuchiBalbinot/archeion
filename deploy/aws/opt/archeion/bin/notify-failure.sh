#!/bin/bash
# Tells the alarms' topic that one of the machine's own jobs failed. systemd runs it as archeion-notify-failure@<unit>,
# from the OnFailure= of the backup, the security updates and the restore test. The notice names the job, the machine,
# the time and the runbook, and nothing from the job's log, which stays on the machine: journalctl -u <unit>.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly ALARM_TOPIC_PARAMETER=alarm-topic
readonly RUNBOOKS=https://github.com/MatheusZuchiBalbinot/archeion/blob/main/docs/runbooks

main() {
	local unit=$1
	local topic failed_at subject message
	topic=$(api_parameter "$ALARM_TOPIC_PARAMETER")
	failed_at=$(date -u +%Y-%m-%dT%H:%MZ)
	subject="Archeion: $unit failed"
	local runbook="$RUNBOOKS/${unit%.service}.md"
	message="$unit failed on $(hostname) at $failed_at. Its log: journalctl -u $unit. What to do: $runbook"

	local destination=(--region "$ARCHEION_REGION" --topic-arn "$topic")
	local notice=(--subject "$subject" --message "$message")

	aws sns publish "${destination[@]}" "${notice[@]}" > /dev/null
	echo "the alarms' topic was told that $unit failed"
}

main "$@"
