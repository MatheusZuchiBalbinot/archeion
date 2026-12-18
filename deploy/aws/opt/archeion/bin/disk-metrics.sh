#!/bin/bash
# Sends how full the system disk and the data disk are to CloudWatch, for the disk alarm and the dashboard. Every five
# minutes by archeion-disk-metrics.timer.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly METRIC_NAMESPACE=Archeion/Machine
readonly METRIC_NAME=disk_used_percent
readonly MOUNTS=(/ "$DATA_DIR")

main() {
	local mount
	for mount in "${MOUNTS[@]}"; do
		send "$mount" "$(used_percent "$mount")"
	done
}

used_percent() {
	local mount=$1
	local only_the_percentage=(--output=pcent)

	df "${only_the_percentage[@]}" "$mount" | tail -n 1 | tr -dc '0-9'
}

send() {
	local mount=$1 percent=$2
	local metric=(--namespace "$METRIC_NAMESPACE" --metric-name "$METRIC_NAME" --unit Percent)
	local this_mount=(--dimensions "mount=$mount" --value "$percent")

	aws cloudwatch put-metric-data --region "$ARCHEION_REGION" "${metric[@]}" "${this_mount[@]}"
}

main "$@"
