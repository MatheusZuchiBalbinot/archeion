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
# Held by a release, an update of the machine files (archeion-machine-files.sh) and the security updates (os-updates.sh),
# so none of them runs during another.
readonly MACHINE_LOCK=/run/archeion-release.lock

readonly APP_CREDENTIALS_SERVICE=archeion-app-credentials.service
# The machine's own services: the metadata guard and the app credentials before Docker, the credentials' refresh, the
# nightly backup, the morning's security updates, the weekly restore test and the disks' metrics.
readonly MACHINE_UNITS=(
	archeion-metadata-guard.service
	"$APP_CREDENTIALS_SERVICE"
	archeion-app-credentials.timer
	archeion-backup.timer
	archeion-os-updates.timer
	archeion-restore-check.timer
	archeion-disk-metrics.timer
)

# The app role's credentials for the API and the worker (app-credentials.sh), in memory only, and where they see them.
# Their group is one no user of the machine is in (ec2-user is 1000), which compose adds to those two containers alone.
readonly APP_CREDENTIALS_DIR=/run/archeion/aws
readonly APP_CREDENTIALS_MOUNT=/run/aws
readonly APP_CREDENTIALS_GROUP=61000

# Who may log in to Postgres over the network, written by settings.sh and read by the postgres container, which gets
# the folder: a file replaced there shows in the container too.
readonly DATABASE_ACCESS_DIR="$HOME_DIR/postgres"
readonly DATABASE_ACCESS="$DATABASE_ACCESS_DIR/pg_hba.conf"

readonly LIVE_RELEASE_PARAMETER=release

readonly API_PORT=3000
readonly API_HEALTH_URL="http://127.0.0.1:$API_PORT/api/health"
readonly HEALTH_CHECK_SECONDS=90
readonly HEALTH_CHECK_INTERVAL_SECONDS=2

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

# The release the Deploy workflow recorded last, or Terraform's default before the first one.
live_release() {
	api_parameter "$LIVE_RELEASE_PARAMETER" 2> /dev/null || echo "$ARCHEION_DEFAULT_RELEASE"
}

# Enabled for every boot and started now; the credentials are drawn again on the way.
start_machine_units() {
	systemctl daemon-reload
	systemctl enable --now "${MACHINE_UNITS[@]}"
}

# `api_answers_as v1.2.3`: the API on the loopback, answering its health check with that version.
api_answers_as() {
	local expected="\"version\":\"$1\""
	local answers_as_expected="curl -fs $API_HEALTH_URL | grep -qF '$expected'"
	local check="until $answers_as_expected; do sleep $HEALTH_CHECK_INTERVAL_SECONDS; done"

	timeout "$HEALTH_CHECK_SECONDS" bash -c "$check"
}

# `api_parameter origin-secret`, decrypted.
api_parameter() {
	local name="$ARCHEION_API_PARAMETERS/$1"
	local decrypted_value=(--with-decryption --query Parameter.Value --output text)

	aws ssm get-parameter --region "$ARCHEION_REGION" --name "$name" "${decrypted_value[@]}"
}

# A setting that may not exist: empty when it does not, any other failure stops the caller as api_parameter would.
optional_api_parameter() {
	local answer

	if answer=$(api_parameter "$1" 2>&1); then
		echo "$answer"
		return
	fi
	if [[ $answer == *ParameterNotFound* ]]; then
		return
	fi
	echo "$answer" >&2
	return 1
}
