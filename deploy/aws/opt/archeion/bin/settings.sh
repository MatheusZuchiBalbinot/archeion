#!/bin/bash
# Writes every file compose.yaml reads, for a release: `settings.sh v1.2.3`. The files are root's alone (0600), and
# nothing here is echoed, so no value reaches a log.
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
	write_database_access
	write_app_settings
	write_front_door_settings
	api_parameter portainer-password > "$HOME_DIR/portainer.password"
}

# None of these is a secret.
write_compose_variables() {
	{
		cat "$BOOT_SETTINGS"
		echo "ARCHEION_RELEASE=$1"
		echo "ARCHEION_API_PORT=$API_PORT"
		echo "ARCHEION_APP_CREDENTIALS_DIR=$APP_CREDENTIALS_DIR"
		echo "ARCHEION_APP_CREDENTIALS_MOUNT=$APP_CREDENTIALS_MOUNT"
		echo "ARCHEION_DATABASE_ACCESS=$DATABASE_ACCESS"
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

# Inside the container, for backups and its health check; over the network, only the app's and the migrations' roles,
# only into the app's database and only from the containers on its own network. Not a secret, and read by the
# container's postgres user.
write_database_access() {
	install -d -m 755 "$(dirname "$DATABASE_ACCESS")"
	cat > "$DATABASE_ACCESS" <<- EOF
		local all all trust
		host all all 127.0.0.1/32 trust
		host $DATABASE_NAME $APP_ROLE,$MIGRATOR_ROLE samenet scram-sha-256
	EOF
	chmod 644 "$DATABASE_ACCESS"
}

# Each container gets only what it reads. Single quotes keep compose from reading a `$` in a value.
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
		AWS_CONFIG_FILE=$APP_CREDENTIALS_MOUNT/config
		AWS_EC2_METADATA_DISABLED=true
		EVENTS_SALT_SECRET=$EVENTS_SALT_SECRET
	EOF
	{
		cat "$HOME_DIR/worker.env"
		echo "PORT=$API_PORT"
		echo "ORIGIN_SECRET=$origin_secret"
	} > "$HOME_DIR/api.env"
}

write_front_door_settings() {
	cat > "$HOME_DIR/caddy.env" <<- EOF
		ARCHEION_PUBLIC_IP=$ARCHEION_PUBLIC_IP
		ARCHEION_API_PORT=$API_PORT
		ARCHEION_FILES_ORIGIN=$ARCHEION_FILES_ORIGIN
		ARCHEION_ORIGIN_SECRET=$origin_secret
	EOF
}

database_url() {
	echo "postgres://$1:$2@$DATABASE_HOST:$DATABASE_PORT/$DATABASE_NAME"
}

main "$@"
