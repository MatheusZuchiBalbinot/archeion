#!/bin/bash
# The machine's security updates, and a reboot only when the kernel or a core library changed. Every morning by
# archeion-os-updates.timer, or `systemctl start archeion-os-updates`. The release and the containers come back on
# their own after a reboot: Docker starts them, after the app credentials and on the mounted data disk.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

# Amazon Linux keeps a machine on the release it booted with; the newest one carries the fixes since.
readonly NEWEST_RELEASE=latest
# Longer than a release or an update of the machine files takes, which hold the same lock.
readonly LOCK_WAIT_SECONDS=1800

main() {
	take_the_lock
	echo "== security updates"
	dnf upgrade --assumeyes --quiet --security --releasever="$NEWEST_RELEASE"
	if dnf needs-restarting --reboothint > /dev/null; then
		echo "== nothing needs a reboot"
		return
	fi
	echo "== a reboot, for an updated kernel or core library"
	systemctl reboot
}

take_the_lock() {
	exec 9> "$MACHINE_LOCK"
	if ! flock -w "$LOCK_WAIT_SECONDS" 9; then
		echo "a release or an update is still running after $LOCK_WAIT_SECONDS seconds; no updates this time" >&2
		exit 1
	fi
}

main "$@"
