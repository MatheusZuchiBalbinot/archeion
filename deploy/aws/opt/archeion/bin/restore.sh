#!/bin/bash
# Proves a backup restores: loads a dump into archeion_restore, beside the live database, and counts each table's rows.
#
#   /opt/archeion/bin/restore.sh                                     the newest dump
#   /opt/archeion/bin/restore.sh archeion-2026-12-20T0600Z.dump      that one
#
# KEEP=1 leaves archeion_restore in place.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly TARGET="${DATABASE_NAME}_restore"

main() {
	local dump=${1:-$(newest_dump)}

	if ! [[ $dump =~ $DUMP_PATTERN ]]; then
		echo "no dump named like archeion-2026-12-20T0600Z.dump: '$dump'" >&2
		exit 2
	fi
	echo "== $dump into $TARGET"
	postgres dropdb --username "$DATABASE_SUPERUSER" --if-exists "$TARGET"
	postgres createdb --username "$DATABASE_SUPERUSER" "$TARGET"
	# The roles already exist in this cluster.
	aws s3 cp "s3://$ARCHEION_BACKUPS_BUCKET/$dump" - --region "$ARCHEION_REGION" --only-show-errors \
		| postgres pg_restore --username "$DATABASE_SUPERUSER" --dbname "$TARGET" --no-owner --no-privileges \
			--exit-on-error

	echo "== rows per table"
	postgres psql --username "$DATABASE_SUPERUSER" --dbname "$TARGET" --quiet --command 'ANALYZE' \
		--command 'SELECT relname AS "table", n_live_tup AS "rows" FROM pg_stat_user_tables ORDER BY relname'

	if [ "${KEEP:-0}" != 1 ]; then
		postgres dropdb --username "$DATABASE_SUPERUSER" "$TARGET"
	fi
	echo "== $dump restores"
}

newest_dump() {
	aws s3 ls "s3://$ARCHEION_BACKUPS_BUCKET/" --region "$ARCHEION_REGION" | awk '{ print $4 }' | sort | tail -n 1
}

postgres() {
	compose exec -T postgres "$@"
}

main "$@"
