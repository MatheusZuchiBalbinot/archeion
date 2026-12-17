#!/bin/bash
# Writes every file compose.yaml reads, for the release given (`settings.sh v1.2.3`): run by boot.sh and by release.sh
# before each release, so a setting changed in Parameter Store goes live with the next one.
#
# The passwords this disk's first machine drew (/data/secrets), and what Parameter Store keeps: the origin secret Caddy
# sends the API, the emails' sender and Portainer's password. The files are root's alone (0600), and nothing here is
# echoed, so none of it reaches a log.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"
umask 077

main() {
	local release=${1:?usage: settings.sh v1.2.3}

	# shellcheck source=/dev/null
	source "$SECRETS"
	origin_secret=$(api_parameter origin-secret)
	write_compose_variables "$release"
	write_database_settings
	write_app_settings
	write_front_door_settings
	api_parameter portainer-password > "$HOME_DIR/portainer.password"
}

# What compose.yaml itself reads: the image, the Region, the log groups, the API's port and the containers' addresses.
# None of them is a secret.
write_compose_variables() {
	{
		cat "$BOOT_SETTINGS"
		echo "ARCHEION_RELEASE=$1"
		echo "ARCHEION_API_PORT=$API_PORT"
		echo "ARCHEION_CONTAINER_SUBNET=$CONTAINER_SUBNET"
		echo "ARCHEION_CONTAINER_DYNAMIC_RANGE=$CONTAINER_DYNAMIC_RANGE"
		echo "ARCHEION_API_ADDRESS=$API_ADDRESS"
		echo "ARCHEION_WORKER_ADDRESS=$WORKER_ADDRESS"
	} > "$COMPOSE_SETTINGS"
}

write_database_settings() {
	cat > "$HOME_DIR/postgres.env" <<- EOF
		POSTGRES_USER=$DATABASE_SUPERUSER
		POSTGRES_PASSWORD=$PG_PASS
		POSTGRES_DB=$DATABASE_NAME
	EOF
	echo "MIGRATION_DATABASE_URL=$(database_url "$MIGRATOR_ROLE" "$MIGRATOR_PASS")" > "$HOME_DIR/migrate.env"
}

# The worker gets only what it reads; the API, its port and the origin secret as well. The emails go through SES's API
# with the machine's role, so no mail password exists. Single quotes keep compose from reading a `$` in a value.
write_app_settings() {
	local email_from
	email_from=$(api_parameter email-from)

	cat > "$HOME_DIR/worker.env" <<- EOF
		NODE_ENV=production
		DATABASE_URL=$(database_url "$APP_ROLE" "$APP_PASS")
		APP_ORIGIN=$ARCHEION_APP_ORIGIN
		SES_REGION=$ARCHEION_REGION
		EMAIL_FROM='$email_from'
		S3_BUCKET=$ARCHEION_FILES_BUCKET
		AWS_REGION=$ARCHEION_REGION
		EVENTS_SALT_SECRET=$EVENTS_SALT_SECRET
	EOF
	{
		cat "$HOME_DIR/worker.env"
		echo "PORT=$API_PORT"
		echo "ORIGIN_SECRET=$origin_secret"
	} > "$HOME_DIR/api.env"
}

# Caddy's: the address it gets a certificate for, the API's port it passes /api to, the files' origin its content
# security policy allows, and the origin secret it adds to every request for the API.
write_front_door_settings() {
	cat > "$HOME_DIR/caddy.env" <<- EOF
		ARCHEION_PUBLIC_IP=$ARCHEION_PUBLIC_IP
		ARCHEION_API_PORT=$API_PORT
		ARCHEION_FILES_ORIGIN=$ARCHEION_FILES_ORIGIN
		ARCHEION_ORIGIN_SECRET=$origin_secret
	EOF
}

# A role's address of the database, inside compose's network.
database_url() {
	echo "postgres://$1:$2@$DATABASE_HOST:$DATABASE_PORT/$DATABASE_NAME"
}

main "$@"
