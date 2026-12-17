#!/bin/bash
# Writes every file compose.yaml reads, for the release given (`settings.sh v1.2.3`): run by boot.sh and by release.sh
# before each release, so a setting changed in Parameter Store goes live with the next one.
#
# The passwords this disk's first machine drew (/data/secrets), and what Parameter Store keeps: the origin secret Caddy
# sends the API, the emails' sender and Portainer's password. The files are root's alone (0600), and nothing here is echoed,
# so none of it reaches a log.
set -euo pipefail

readonly HOME_DIR=/opt/archeion
readonly SECRETS=/data/secrets/archeion.env

# shellcheck source=/dev/null
source "$HOME_DIR/boot.env"
umask 077

main() {
	local release=${1:?usage: settings.sh v1.2.3}

	# shellcheck source=/dev/null
	source "$SECRETS"
	origin_secret=$(parameter origin-secret)
	write_compose_variables "$release"
	write_database_settings
	write_app_settings
	write_front_door_settings
	parameter portainer-password > "$HOME_DIR/portainer.password"
}

parameter() {
	aws ssm get-parameter --region "$ARCHEION_REGION" --name "/archeion/api/$1" --with-decryption \
		--query Parameter.Value --output text
}

# The image and the Region: none of them is a secret.
write_compose_variables() {
	{
		cat "$HOME_DIR/boot.env"
		echo "ARCHEION_RELEASE=$1"
	} > "$HOME_DIR/.env"
}

write_database_settings() {
	printf 'POSTGRES_USER=postgres\nPOSTGRES_PASSWORD=%s\nPOSTGRES_DB=archeion\n' "$PG_PASS" > "$HOME_DIR/postgres.env"
	printf 'MIGRATION_DATABASE_URL=postgres://archeion_migrator:%s@postgres:5432/archeion\n' "$MIGRATOR_PASS" \
		> "$HOME_DIR/migrate.env"
}

# The worker gets only what it reads; the API, the origin secret as well. The emails go through SES's API with the
# machine's role, so no mail password exists. Single quotes keep compose from reading a `$` in a value.
write_app_settings() {
	local email_from
	email_from=$(parameter email-from)

	cat > "$HOME_DIR/worker.env" <<- EOF
		NODE_ENV=production
		DATABASE_URL=postgres://archeion_app:$APP_PASS@postgres:5432/archeion
		APP_ORIGIN=$ARCHEION_APP_ORIGIN
		SES_REGION=$ARCHEION_REGION
		EMAIL_FROM='$email_from'
		S3_BUCKET=$ARCHEION_FILES_BUCKET
		AWS_REGION=$ARCHEION_REGION
		EVENTS_SALT_SECRET=$EVENTS_SALT_SECRET
	EOF
	{
		cat "$HOME_DIR/worker.env"
		echo "ORIGIN_SECRET=$origin_secret"
	} > "$HOME_DIR/api.env"
}

# Caddy's: the address it gets a certificate for, the files' origin its content security policy allows, and the
# origin secret it adds to every request for the API.
write_front_door_settings() {
	cat > "$HOME_DIR/caddy.env" <<- EOF
		ARCHEION_PUBLIC_IP=$ARCHEION_PUBLIC_IP
		ARCHEION_FILES_ORIGIN=$ARCHEION_FILES_ORIGIN
		ARCHEION_ORIGIN_SECRET=$origin_secret
	EOF
}

main "$@"
