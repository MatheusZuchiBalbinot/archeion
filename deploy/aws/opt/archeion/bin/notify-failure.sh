#!/bin/bash
# Tells the alarms' topic that one of the machine's own jobs failed. systemd runs it as archeion-notify-failure@<unit>,
# from the OnFailure= of the backup and of the security updates. The notice names the job, the machine and the time,
# and nothing from the job's log, which stays on the machine: journalctl -u <unit>.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly ALARM_TOPIC_PARAMETER=alarm-topic

main() {
	local unit=$1
	local topic failed_at subject message
	topic=$(api_parameter "$ALARM_TOPIC_PARAMETER")
	failed_at=$(date -u +%Y-%m-%dT%H:%MZ)
	subject="Archeion: $unit failed"
	message="$unit failed on $(hostname) at $failed_at. Its log: journalctl -u $unit"

	local destination=(--region "$ARCHEION_REGION" --topic-arn "$topic")
	local notice=(--subject "$subject" --message "$message")

	aws sns publish "${destination[@]}" "${notice[@]}" > /dev/null
	echo "the alarms' topic was told that $unit failed"
}

main "$@"
