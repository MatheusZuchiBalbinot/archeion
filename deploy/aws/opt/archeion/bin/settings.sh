#!/bin/bash
# Writes every file compose.yaml reads, for a release: `settings.sh v1.2.3`. Each file's lines are built in a named
# array and handed to write_file, which puts them straight in the file: no value goes through the output.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"
umask 077

readonly ROOT_ONLY=600
readonly READABLE_BY_ALL=644
readonly ROOT=root:root

main() {
	local release=${1:?usage: settings.sh v1.2.3}
	local origin_secret email_from assistant_key

	# shellcheck source=/dev/null
	source "$SECRETS"
	origin_secret=$(api_parameter origin-secret)
	email_from=$(api_parameter email-from)
	# The assistant's key on the Claude API, set by hand in Parameter Store: without it the assistant says it is off.
	assistant_key=$(optional_api_parameter anthropic-api-key)

	write_compose_variables "$release"
	write_database_settings
	write_database_access
	write_app_settings "$email_from" "$origin_secret" "$assistant_key"
	write_front_door_settings "$origin_secret"
}

# None of these is a secret.
write_compose_variables() {
	local release=$1
	local boot_settings
	mapfile -t boot_settings < "$BOOT_SETTINGS"

	local compose_variables=(
		"${boot_settings[@]}"
		"ARCHEION_RELEASE=$release"
		"ARCHEION_API_PORT=$API_PORT"
		"ARCHEION_APP_CREDENTIALS_DIR=$APP_CREDENTIALS_DIR"
		"ARCHEION_APP_CREDENTIALS_MOUNT=$APP_CREDENTIALS_MOUNT"
		"ARCHEION_APP_CREDENTIALS_GROUP=$APP_CREDENTIALS_GROUP"
		"ARCHEION_DATABASE_ACCESS_DIR=$DATABASE_ACCESS_DIR"
	)
	write_file "$COMPOSE_SETTINGS" "$ROOT_ONLY" "$ROOT" "${compose_variables[@]}"
}

write_database_settings() {
	local migrator_url="postgres://$MIGRATOR_ROLE:$MIGRATOR_PASS@$DATABASE_ADDRESS/$DATABASE_NAME"
	local postgres_settings=(
		"POSTGRES_USER=$DATABASE_SUPERUSER"
		"POSTGRES_PASSWORD=$PG_PASS"
		"POSTGRES_DB=$DATABASE_NAME"
	)
	local migration_settings=("MIGRATION_DATABASE_URL=$migrator_url")

	write_file "$HOME_DIR/postgres.env" "$ROOT_ONLY" "$ROOT" "${postgres_settings[@]}"
	write_file "$HOME_DIR/migrate.env" "$ROOT_ONLY" "$ROOT" "${migration_settings[@]}"
}

# Who may log in to Postgres, and how. Not a secret, and read by the container's postgres user.
write_database_access() {
	local backups_inside_the_container="local all all trust"
	local health_check_inside_the_container="host all all 127.0.0.1/32 trust"
	local app_and_migrations_from_their_network="host $DATABASE_NAME $APP_ROLE,$MIGRATOR_ROLE samenet scram-sha-256"

	install -d -m 755 "$DATABASE_ACCESS_DIR"
	write_file "$DATABASE_ACCESS" "$READABLE_BY_ALL" "$ROOT" \
		"$backups_inside_the_container" "$health_check_inside_the_container" "$app_and_migrations_from_their_network"
}

# Each container gets only what it reads. Single quotes keep compose from reading a `$` in a value.
write_app_settings() {
	local email_from=$1 origin_secret=$2 assistant_key=$3
	local assistant_settings=()
	local app_url="postgres://$APP_ROLE:$APP_PASS@$DATABASE_ADDRESS/$DATABASE_NAME"
	local worker_settings=(
		NODE_ENV=production
		"DATABASE_URL=$app_url"
		"APP_ORIGIN=$ARCHEION_APP_ORIGIN"
		"SES_REGION=$ARCHEION_REGION"
		"EMAIL_FROM='$email_from'"
		"S3_BUCKET=$ARCHEION_FILES_BUCKET"
		"AWS_REGION=$ARCHEION_REGION"
		"AWS_CONFIG_FILE=$APP_CREDENTIALS_MOUNT/config"
		AWS_EC2_METADATA_DISABLED=true
		"EVENTS_SALT_SECRET=$EVENTS_SALT_SECRET"
	)
	if [[ -n $assistant_key ]]; then
		assistant_settings=("ANTHROPIC_API_KEY=$assistant_key")
	fi
	local api_settings=(
		"${worker_settings[@]}"
		"PORT=$API_PORT"
		"ORIGIN_SECRET=$origin_secret"
		"${assistant_settings[@]}"
	)

	write_file "$HOME_DIR/worker.env" "$ROOT_ONLY" "$ROOT" "${worker_settings[@]}"
	write_file "$HOME_DIR/api.env" "$ROOT_ONLY" "$ROOT" "${api_settings[@]}"
}

write_front_door_settings() {
	local origin_secret=$1
	local caddy_settings=(
		"ARCHEION_PUBLIC_IP=$ARCHEION_PUBLIC_IP"
		"ARCHEION_API_PORT=$API_PORT"
		"ARCHEION_FILES_ORIGIN=$ARCHEION_FILES_ORIGIN"
		"ARCHEION_ORIGIN_SECRET=$origin_secret"
	)
	write_file "$HOME_DIR/caddy.env" "$ROOT_ONLY" "$ROOT" "${caddy_settings[@]}"
}

main "$@"
