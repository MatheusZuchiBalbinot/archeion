#!/bin/bash
# The database in Postgres' custom format, straight to the backups bucket, which keeps two weeks of dumps. Run every
# night by archeion-backup.timer, or by hand with `systemctl start archeion-backup`. Restore.sh proves one restores.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

main() {
	local dump
	dump="$DUMP_PREFIX$(date -u +"$DUMP_TIME_FORMAT").dump"

	compose exec -T postgres pg_dump --username "$DATABASE_SUPERUSER" --format custom "$DATABASE_NAME" \
		| aws s3 cp - "s3://$ARCHEION_BACKUPS_BUCKET/$dump" --region "$ARCHEION_REGION" --only-show-errors
}

main "$@"
