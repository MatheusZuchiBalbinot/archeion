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

# Every container but the API and the worker gets an address in the upper half.
readonly CONTAINER_SUBNET=172.30.0.0/24
readonly CONTAINER_DYNAMIC_RANGE=172.30.0.128/25
readonly API_ADDRESS=172.30.0.10
readonly WORKER_ADDRESS=172.30.0.11

readonly LIVE_RELEASE_PARAMETER=release

readonly API_PORT=3000
readonly API_HEALTH_URL="http://127.0.0.1:$API_PORT/api/health"

# The roles come from deploy/local/postgres/01-roles.sql.
readonly DATABASE_NAME=archeion
readonly DATABASE_HOST=postgres
readonly DATABASE_PORT=5432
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

# `api_parameter origin-secret`, decrypted.
api_parameter() {
	aws ssm get-parameter --region "$ARCHEION_REGION" --name "$ARCHEION_API_PARAMETERS/$1" --with-decryption \
		--query Parameter.Value --output text
}
