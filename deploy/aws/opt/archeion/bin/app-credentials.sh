#!/bin/bash
# The app role's credentials for the API and the worker, the only AWS ones they get: the files' bucket and email.
# Their AWS SDK reads them through credential_process and runs it again before the expiration written here, which is
# set early, so a URL signed with them outlives its own lifetime. archeion-app-credentials.timer runs this every 10
# minutes; an hour is the most a role assumed by another role can last.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly SESSION_NAME=archeion-app
readonly SESSION_SECONDS=3600
readonly EARLY_EXPIRY_SECONDS=1200
readonly CREDENTIALS_NAME=credentials.json
readonly CREDENTIALS_FILE="$APP_CREDENTIALS_DIR/$CREDENTIALS_NAME"
readonly CONFIG_FILE="$APP_CREDENTIALS_DIR/config"
readonly READABLE_BY_THE_CONTAINERS=640
readonly SHARED_WITH_THE_CONTAINERS="root:$APP_CREDENTIALS_GROUP"

# The CLI answers straight in credential_process's format, so no key goes through a variable of its own. The backticks
# are JMESPath's literal: Version has to be the number 1.
# shellcheck disable=SC2016
readonly CREDENTIAL_PROCESS_FORMAT='{Version: `1`, AccessKeyId: Credentials.AccessKeyId,
	SecretAccessKey: Credentials.SecretAccessKey, SessionToken: Credentials.SessionToken,
	Expiration: Credentials.Expiration}'
readonly EXPIRATION_FIELD='"Expiration": "([^"]+)"'
readonly EXPIRATION_FORMAT=%Y-%m-%dT%H:%M:%SZ

main() {
	local credentials expiration expiration_seconds early_expiration
	# What the containers' SDK runs, at the path they see the folder under.
	local sdk_config=(
		"[default]"
		"credential_process = cat $APP_CREDENTIALS_MOUNT/$CREDENTIALS_NAME"
	)

	install -d -m 750 -o root -g "$APP_CREDENTIALS_GROUP" "$APP_CREDENTIALS_DIR"
	credentials=$(assume_app_role)
	if [[ ! $credentials =~ $EXPIRATION_FIELD ]]; then
		echo "STS answered without an expiration" >&2
		exit 1
	fi
	expiration=${BASH_REMATCH[1]}
	expiration_seconds=$(date -u -d "$expiration" +%s)
	local early_expiration_seconds=$((expiration_seconds - EARLY_EXPIRY_SECONDS))
	early_expiration=$(date -u -d "@$early_expiration_seconds" +"$EXPIRATION_FORMAT")
	credentials=${credentials/"$expiration"/"$early_expiration"}

	local for_the_containers=("$READABLE_BY_THE_CONTAINERS" "$SHARED_WITH_THE_CONTAINERS")
	write_file "$CREDENTIALS_FILE" "${for_the_containers[@]}" "$credentials"
	write_file "$CONFIG_FILE" "${for_the_containers[@]}" "${sdk_config[@]}"
}

assume_app_role() {
	aws sts assume-role --region "$ARCHEION_REGION" --role-arn "$ARCHEION_APP_ROLE_ARN" \
		--role-session-name "$SESSION_NAME" --duration-seconds "$SESSION_SECONDS" \
		--query "$CREDENTIAL_PROCESS_FORMAT" --output json
}

main "$@"
