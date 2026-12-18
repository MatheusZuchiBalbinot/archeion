#!/bin/bash
# Proves a backup restores: loads a dump into archeion_restore, beside the live database, and counts each table's rows
# in both. The live database only grows apart from the dump with what happened since it was taken.
#
#   systemctl start archeion-backup && /opt/archeion/bin/restore.sh  a dump taken now, against the live database
#   /opt/archeion/bin/restore.sh                                     the newest dump
#   /opt/archeion/bin/restore.sh archeion-2026-12-20T0600Z.dump      that one
#
# KEEP=1 leaves archeion_restore in place.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly TARGET="${DATABASE_NAME}_restore"
readonly COLUMN_SEPARATOR='|'
readonly MISSING_COUNT='-'
# The table, its rows in the dump, its rows live.
readonly ROW_FORMAT='%-32s %12s %12s\n'
# Exact counts, as `schema.table|rows`: the statistics' estimates would differ between two databases with the same rows.
readonly ROW_COUNTS_QUERY="
	select format('%s.%s', table_schema, table_name),
		(xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', table_schema, table_name),
			false, true, '')))[1]::text
	from information_schema.tables
	where table_type = 'BASE TABLE' and table_schema not in ('pg_catalog', 'information_schema')"

main() {
	local dump=${1:-$(newest_dump)}

	if ! [[ $dump =~ $DUMP_PATTERN ]]; then
		echo "no dump named like archeion-2026-12-20T0600Z.dump: '$dump'" >&2
		exit 2
	fi
	echo "== $dump into $TARGET"
	postgres dropdb --username "$DATABASE_SUPERUSER" --if-exists "$TARGET"
	postgres createdb --username "$DATABASE_SUPERUSER" "$TARGET"
	local source="s3://$ARCHEION_BACKUPS_BUCKET/$dump"
	local download_options=(--region "$ARCHEION_REGION" --only-show-errors)
	local into_the_target=(--username "$DATABASE_SUPERUSER" --dbname "$TARGET" --exit-on-error)
	# The roles already exist in this cluster.
	local without_owners_or_grants=(--no-owner --no-privileges)

	aws s3 cp "$source" - "${download_options[@]}" \
		| postgres pg_restore "${into_the_target[@]}" "${without_owners_or_grants[@]}"

	echo "== rows per table: in the dump, live now"
	compare_row_counts

	if [ "${KEEP:-0}" != 1 ]; then
		postgres dropdb --username "$DATABASE_SUPERUSER" "$TARGET"
	fi
	echo "== $dump restores"
}

# A table missing on one side shows a dash there.
compare_row_counts() {
	local restored live
	restored=$(row_counts "$TARGET")
	live=$(row_counts "$DATABASE_NAME")

	local table_and_both_counts='0,1.2,2.2'
	local both_sides=(-t "$COLUMN_SEPARATOR" -a 1 -a 2 -e "$MISSING_COUNT" -o "$table_and_both_counts")
	# shellcheck disable=SC2016 # awk's own fields
	local print_row='{ printf format, $1, $2, $3 }'
	local joined
	joined=$(LC_ALL=C join "${both_sides[@]}" <(echo "$restored") <(echo "$live"))

	awk -F "$COLUMN_SEPARATOR" -v format="$ROW_FORMAT" "$print_row" <<< "$joined"
}

row_counts() {
	local database=$1
	local connection=(--username "$DATABASE_SUPERUSER" --dbname "$database")
	local plain_rows=(--no-align --tuples-only --field-separator "$COLUMN_SEPARATOR")

	postgres psql "${connection[@]}" "${plain_rows[@]}" --command "$ROW_COUNTS_QUERY" | LC_ALL=C sort
}

newest_dump() {
	local listing
	listing=$(aws s3 ls "s3://$ARCHEION_BACKUPS_BUCKET/" --region "$ARCHEION_REGION")

	awk '{ print $4 }' <<< "$listing" | sort | tail -n 1
}

postgres() {
	compose exec -T postgres "$@"
}

main "$@"
