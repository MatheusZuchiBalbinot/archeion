#!/bin/bash
# The machine files for the Infra workflow: deploy/aws as one bundle, published to the machine bucket, where a new
# machine fetches it at its boot and the running one through the archeion-machine-update document.
#
#   machine-files.sh build       the bundle in $RUNNER_TEMP, and its checksum
#   machine-files.sh published   the checksum of the bundle published last, or none
#   machine-files.sh publish     the bundle built, with its checksum
#   machine-files.sh update      the bundle published, into effect on the running machine
#
# The bundle is the same bytes for the same files, so an unchanged checkout publishes nothing. The bucket's name comes
# from the base stack, initialized beforehand.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine-command.sh
source "$(dirname "$0")/../lib/machine-command.sh"

readonly MACHINE_FILES_DIR=deploy/aws
readonly ROLES_SOURCE=deploy/local/postgres/01-roles.sql
readonly ROLES_TEMPLATE=opt/archeion/roles.sql.template
readonly BUNDLE="${RUNNER_TEMP:-/tmp}/machine-files.tar.gz"
readonly BASE_DIR=infra/base
readonly NOTHING_PUBLISHED=none

# One mode per folder on the machine. A file in a folder missing here stops the build.
declare -rA FOLDER_MODES=(
	[etc/systemd/system]=644
	[etc/systemd/system/docker.service.d]=644
	[opt/archeion]=600
	[opt/archeion/bin]=700
	[opt/archeion/lib]=600
	[opt/archeion/caddy]=600
)

main() {
	case "${1:-}" in
		build) build ;;
		published) published ;;
		publish) publish ;;
		update) run_on_machine "$MACHINE_UPDATE_DOCUMENT" "$MACHINE_UPDATE_TIMEOUT_SECONDS" ;;
		*)
			echo "usage: machine-files.sh build|published|publish|update" >&2
			exit 2
			;;
	esac
}

build() {
	local staging
	staging=$(mktemp -d)

	cp -r "$MACHINE_FILES_DIR/." "$staging"
	cp "$ROLES_SOURCE" "$staging/$ROLES_TEMPLATE"
	set_modes "$staging"
	pack "$staging"
	rm -rf "$staging"
	checksum_of "$BUNDLE"
}

set_modes() {
	local file folder

	while IFS= read -r file; do
		folder=$(dirname "$file")
		if [ -z "${FOLDER_MODES[$folder]:-}" ]; then
			echo "no mode for $folder: add it to FOLDER_MODES" >&2
			exit 1
		fi
		chmod "${FOLDER_MODES[$folder]}" "$1/$file"
	done < <(files_in "$1")
}

# Files only, in a fixed order, with no owner and no time: the same files make the same bytes.
pack() {
	local folder=$1
	local listed_files_only=(--directory="$folder" --no-recursion --files-from=-)
	local same_bytes_every_time=(--sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner)

	files_in "$folder" \
		| tar --create "${listed_files_only[@]}" "${same_bytes_every_time[@]}" \
		| gzip -9n > "$BUNDLE"
}

files_in() {
	(cd "$1" && find . -type f -printf '%P\n' | LC_ALL=C sort)
}

checksum_of() {
	sha256sum "$1" | cut -d ' ' -f 1
}

published() {
	local bucket checksum
	read_machine_bucket bucket

	if [ -z "$bucket" ]; then
		echo "$NOTHING_PUBLISHED"
		return
	fi
	checksum=$(aws s3api head-object --bucket "$bucket" --key "$MACHINE_FILES_BUNDLE" \
		--query Metadata.sha256 --output text 2> /dev/null || true)
	echo "${checksum:-$NOTHING_PUBLISHED}"
}

publish() {
	local bucket checksum
	read_machine_bucket bucket
	checksum=$(checksum_of "$BUNDLE")

	aws s3api put-object --bucket "$bucket" --key "$MACHINE_FILES_BUNDLE" --body "$BUNDLE" \
		--metadata "sha256=$checksum" --query VersionId --output text > /dev/null
	echo "Published the machine files ${checksum:0:12}"
}

# `read_machine_bucket my_variable`: into a variable rather than through the output, masked first. Empty until the
# base stack has the bucket.
read_machine_bucket() {
	local name
	name=$(terraform -chdir="$BASE_DIR" output -raw machine_bucket 2> /dev/null || true)
	if [ -n "$name" ]; then
		echo "::add-mask::$name" >&2
	fi
	printf -v "$1" '%s' "$name"
}

main "$@"
