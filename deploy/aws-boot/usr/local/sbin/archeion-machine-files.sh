#!/bin/bash
# The one script Terraform writes to the machine (infra/compute/cloud_init.tf): it fetches the rest of the machine
# files, the bundle the Infra workflow published last from deploy/aws, and unpacks it over the file system.
#
#   archeion-machine-files.sh install   at the first boot, before boot.sh
#   archeion-machine-files.sh update    through the archeion-machine-update document, then puts them into effect
set -euo pipefail

readonly BOOT_SETTINGS=/opt/archeion/boot.env
readonly UPDATE=/opt/archeion/bin/update.sh
# The same lock as release.sh's (lib/machine.sh): a release and an update never run together.
readonly MACHINE_LOCK=/run/archeion-release.lock
readonly LOCK_WAIT_SECONDS=600
readonly BOOT_WAIT_SECONDS=600
readonly TIMED_OUT=124

# shellcheck source=/dev/null
source "$BOOT_SETTINGS"

main() {
	case "${1:-}" in
		install) install_bundle ;;
		update) update ;;
		*)
			echo "usage: archeion-machine-files.sh install|update" >&2
			exit 2
			;;
	esac
}

update() {
	wait_for_boot
	take_the_lock
	install_bundle
	"$UPDATE"
}

# The version and checksum are read together, so the bundle fetched is the one they describe, even if a newer one
# is published meanwhile.
install_bundle() {
	local published version checksum bundle

	published=$(published_bundle)
	read -r version checksum <<< "$published"
	bundle=$(mktemp)
	aws s3api get-object --region "$ARCHEION_REGION" --bucket "$ARCHEION_MACHINE_BUCKET" \
		--key "$ARCHEION_MACHINE_BUNDLE" --version-id "$version" "$bundle" > /dev/null

	if ! sha256sum --check --status <<< "$checksum  $bundle"; then
		rm -f "$bundle"
		echo "the machine files do not match their checksum; nothing was changed" >&2
		exit 1
	fi
	tar -xzf "$bundle" -C / --no-same-owner --no-overwrite-dir
	rm -f "$bundle"
	echo "machine files ${checksum:0:12} in place"
}

published_bundle() {
	aws s3api head-object --region "$ARCHEION_REGION" --bucket "$ARCHEION_MACHINE_BUCKET" \
		--key "$ARCHEION_MACHINE_BUNDLE" --query '[VersionId, Metadata.sha256]' --output text
}

# A new machine's boot installs and starts everything itself.
wait_for_boot() {
	local status=0

	timeout "$BOOT_WAIT_SECONDS" cloud-init status --wait > /dev/null 2>&1 || status=$?
	if [ "$status" = "$TIMED_OUT" ]; then
		echo "the machine is still booting after $BOOT_WAIT_SECONDS seconds; nothing was touched" >&2
		exit 1
	fi
}

take_the_lock() {
	exec 9> "$MACHINE_LOCK"
	if ! flock -w "$LOCK_WAIT_SECONDS" 9; then
		echo "a release is still running after $LOCK_WAIT_SECONDS seconds; nothing was touched" >&2
		exit 1
	fi
}

main "$@"
