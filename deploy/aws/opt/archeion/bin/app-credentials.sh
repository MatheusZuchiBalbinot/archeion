#!/bin/bash
# The app role's credentials for the API and the worker, which reach no other: they may use the files' bucket and send
# email, nothing the machine's own role does besides. Their AWS SDK reads them through credential_process and runs it
# again before the expiration given here, which is set early, so a URL signed with them outlives its own lifetime.
# archeion-app-credentials.timer runs this every 10 minutes; an hour is the most a role assumed by a role can last.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly SESSION_NAME=archeion-app
readonly SESSION_SECONDS=3600
readonly EARLY_EXPIRY_SECONDS=1200
readonly CONFIG_FILE=config
readonly CREDENTIALS_FILE=credentials.json

main() {
	local credentials key secret session expiration

	install -d -m 750 -o root -g "$APP_CONTAINER_GROUP" "$APP_CREDENTIALS_DIR"
	credentials=$(assume_app_role)
	read -r key secret session expiration <<< "$credentials"
	printf '{"Version":1,"AccessKeyId":"%s","SecretAccessKey":"%s","SessionToken":"%s","Expiration":"%s"}\n' \
		"$key" "$secret" "$session" "$(early "$expiration")" | publish "$CREDENTIALS_FILE"
	printf '[default]\ncredential_process = cat %s/%s\n' "$APP_CREDENTIALS_MOUNT" "$CREDENTIALS_FILE" |
		publish "$CONFIG_FILE"
}

assume_app_role() {
	aws sts assume-role --region "$ARCHEION_REGION" --role-arn "$ARCHEION_APP_ROLE_ARN" \
		--role-session-name "$SESSION_NAME" --duration-seconds "$SESSION_SECONDS" \
		--query 'Credentials.[AccessKeyId, SecretAccessKey, SessionToken, Expiration]' --output text
}

early() {
	date -u -d "@$(($(date -u -d "$1" +%s) - EARLY_EXPIRY_SECONDS))" +%Y-%m-%dT%H:%M:%SZ
}

# Replaces the file at once, so a container never reads half of one.
publish() {
	local partial
	partial=$(mktemp "$APP_CREDENTIALS_DIR/.partial.XXXXXX")
	cat > "$partial"
	chown "root:$APP_CONTAINER_GROUP" "$partial"
	chmod 640 "$partial"
	mv -f "$partial" "$APP_CREDENTIALS_DIR/$1"
}

main "$@"
