#!/bin/bash
# The database, straight to the backups bucket. Nightly by archeion-backup.timer, or `systemctl start archeion-backup`.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

main() {
	local dump
	dump="$DUMP_PREFIX$(date -u +"$DUMP_TIME_FORMAT").dump"

	local destination="s3://$ARCHEION_BACKUPS_BUCKET/$dump"
	local dump_options=(--username "$DATABASE_SUPERUSER" --format custom "$DATABASE_NAME")
	local upload_options=(--region "$ARCHEION_REGION" --only-show-errors)

	compose exec -T postgres pg_dump "${dump_options[@]}" | aws s3 cp - "$destination" "${upload_options[@]}"
}

main "$@"
