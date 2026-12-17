# shellcheck shell=bash
# The scripts in bin/ use these, not this file: shellcheck checks it alone as well.
# shellcheck disable=SC2034
# What every script of the API machine shares: its folders, the database's names, the API's port, the dumps' names, and
# the two ways in to compose and to Parameter Store. Each script in bin/ sources this after `set -euo pipefail`, and
# this sources the values Terraform wrote to boot.env (infra/compute/cloud_init.tf).

# The machine's folders and files. The home matches module.names.machine_home (infra/modules/names).
readonly HOME_DIR=/opt/archeion
readonly BOOT_SETTINGS="$HOME_DIR/boot.env"
readonly COMPOSE_SETTINGS="$HOME_DIR/.env"
readonly SITE_DIR="$HOME_DIR/site"
readonly DATA_DIR=/data
readonly SECRETS="$DATA_DIR/secrets/archeion.env"
readonly RELEASE_LOG=/var/log/archeion-release.log

# The containers' network: the API and the worker at fixed addresses, the only ones guard-metadata.sh lets reach the
# instance metadata service, and every other container somewhere in the upper half.
readonly CONTAINER_SUBNET=172.30.0.0/24
readonly CONTAINER_DYNAMIC_RANGE=172.30.0.128/25
readonly API_ADDRESS=172.30.0.10
readonly WORKER_ADDRESS=172.30.0.11

# The parameter where release.sh records the release that went live, for a new machine to boot with.
readonly LIVE_RELEASE_PARAMETER=release

# The API's port, in its container and on the machine's loopback, where release.sh checks a release before Caddy
# sends it anyone.
readonly API_PORT=3000
readonly API_HEALTH_URL="http://127.0.0.1:$API_PORT/api/health"

# The database: its name and address inside compose's network, the superuser the image creates, and the roles of the
# migrations and of the app, which deploy/local/postgres/01-roles.sql creates on the disk's first machine.
readonly DATABASE_NAME=archeion
readonly DATABASE_HOST=postgres
readonly DATABASE_PORT=5432
readonly DATABASE_SUPERUSER=postgres
readonly MIGRATOR_ROLE=archeion_migrator
readonly APP_ROLE=archeion_app

# The nightly dumps in the backups bucket, named by when they were taken: archeion-2026-12-20T0600Z.dump.
readonly DUMP_PREFIX=archeion-
readonly DUMP_TIME_FORMAT=%Y-%m-%dT%H%MZ
readonly DUMP_PATTERN="^${DUMP_PREFIX}[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}Z\.dump$"

# shellcheck source=/dev/null
source "$BOOT_SETTINGS"

compose() {
	docker compose --project-directory "$HOME_DIR" "$@"
}

# One of the API machine's settings in Parameter Store, decrypted: `api_parameter origin-secret`.
api_parameter() {
	aws ssm get-parameter --region "$ARCHEION_REGION" --name "$ARCHEION_API_PARAMETERS/$1" --with-decryption \
		--query Parameter.Value --output text
}
