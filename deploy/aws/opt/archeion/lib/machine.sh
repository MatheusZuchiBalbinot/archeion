# shellcheck shell=bash
# The scripts in bin/ use these, not this file: shellcheck checks it alone as well.
# shellcheck disable=SC2034
# What every script in bin/ shares. Sources the values Terraform wrote to boot.env (infra/compute/cloud_init.tf).

# HOME_DIR matches module.names.machine_home (infra/modules/names).
readonly HOME_DIR=/opt/archeion
readonly BOOT_SETTINGS="$HOME_DIR/boot.env"
readonly COMPOSE_SETTINGS="$HOME_DIR/.env"
readonly SITE_DIR="$HOME_DIR/site"
readonly DATA_DIR=/data
readonly SECRETS="$DATA_DIR/secrets/archeion.env"
readonly RELEASE_LOG=/var/log/archeion-release.log

# The app role's credentials for the API and the worker (app-credentials.sh), in memory only, and where they see them.
# Their group is one no user of the machine is in (ec2-user is 1000), which compose adds to those two containers alone.
readonly APP_CREDENTIALS_DIR=/run/archeion/aws
readonly APP_CREDENTIALS_MOUNT=/run/aws
readonly APP_CREDENTIALS_GROUP=61000

# Who may log in to Postgres over the network, written by settings.sh and read by the postgres container.
readonly DATABASE_ACCESS="$HOME_DIR/postgres/pg_hba.conf"

readonly LIVE_RELEASE_PARAMETER=release

readonly API_PORT=3000
readonly API_HEALTH_URL="http://127.0.0.1:$API_PORT/api/health"

# The roles come from deploy/local/postgres/01-roles.sql.
readonly DATABASE_NAME=archeion
readonly DATABASE_ADDRESS=postgres:5432
readonly DATABASE_SUPERUSER=postgres
readonly MIGRATOR_ROLE=archeion_migrator
readonly APP_ROLE=archeion_app

# Dumps are named by when they were taken: archeion-2026-12-20T0600Z.dump.
readonly DUMP_PREFIX=archeion-
readonly DUMP_TIME_FORMAT=%Y-%m-%dT%H%MZ
readonly DUMP_PATTERN="^${DUMP_PREFIX}[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}Z\.dump$"

# shellcheck source=/dev/null
source "$BOOT_SETTINGS"

compose() {
	docker compose --project-directory "$HOME_DIR" "$@"
}

# `write_file <path> <mode> <owner> <line>...`: the lines go straight to the file, never to the output. They are
# written beside it, readable only by root until its mode and owner are set, and replace it in one rename, so a reader
# sees the old file or the new one, whole. If any step fails, the file stays as it was and the partial one is removed.
write_file() {
	local path=$1 mode=$2 owner=$3
	local partial
	shift 3

	partial=$(mktemp "$(dirname "$path")/.partial.XXXXXX")
	if chmod "$mode" "$partial" && chown "$owner" "$partial" && printf '%s\n' "$@" > "$partial"; then
		mv -f "$partial" "$path"
	else
		rm -f "$partial"
		return 1
	fi
}

# `api_parameter origin-secret`, decrypted.
api_parameter() {
	aws ssm get-parameter --region "$ARCHEION_REGION" --name "$ARCHEION_API_PARAMETERS/$1" --with-decryption \
		--query Parameter.Value --output text
}
