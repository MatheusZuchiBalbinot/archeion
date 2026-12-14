#!/bin/bash
# The database in Postgres' custom format, straight to the backups bucket, which keeps two weeks of dumps. Run every
# night by archeion-backup.timer, or by hand with `systemctl start archeion-backup`. Restore with pg_restore into an
# empty database.
set -euo pipefail

# shellcheck source=/dev/null
source /opt/archeion/boot.env

docker compose --project-directory /opt/archeion exec -T postgres pg_dump --username postgres --format custom archeion \
	| aws s3 cp - "s3://$ARCHEION_BACKUPS_BUCKET/archeion-$(date -u +%Y-%m-%dT%H%MZ).dump" \
		--region "$ARCHEION_REGION" --only-show-errors
