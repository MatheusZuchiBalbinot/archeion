#!/bin/bash
# Starts deploy/demo from nothing and checks that Ana can sign in to her sample drive.
set -euo pipefail

readonly COMPOSE_FILE=deploy/demo/compose.yaml
readonly STARTUP_TIMEOUT_SECONDS=600

readonly APP_ORIGIN=http://localhost:5173
readonly HOME_PAGE_URL=$APP_ORIGIN/
readonly HEALTH_URL=$APP_ORIGIN/api/health
readonly SIGN_IN_URL=$APP_ORIGIN/api/auth/sign-in
readonly CURRENT_USER_URL=$APP_ORIGIN/api/me
readonly MAILPIT_MESSAGES_URL=http://127.0.0.1:8025/api/v1/messages

readonly SAMPLE_EMAIL=ana@example.com
readonly SAMPLE_PASSWORD=archeion-local

readonly HEALTH_TRIES=30
readonly HEALTH_RETRY_DELAY_SECONDS=2

COOKIE_JAR=$(mktemp)
readonly COOKIE_JAR

main() {
	trap on_exit EXIT

	start_stack
	check_home_page
	check_health
	check_mailpit
	sign_in
	check_sample_drive

	echo 'The demo stack builds, starts and serves the sample drive'
}

start_stack() {
	docker compose -f "$COMPOSE_FILE" up -d --build --wait --wait-timeout "$STARTUP_TIMEOUT_SECONDS"
}

check_home_page() {
	local page
	page=$(curl -fsS "$HOME_PAGE_URL")

	grep -q '<div id="root">' <<< "$page"
}

# The worker starts beating a few seconds after the stack is up.
check_health() {
	local retry_options=(--retry "$HEALTH_TRIES" --retry-delay "$HEALTH_RETRY_DELAY_SECONDS" --retry-all-errors)
	local health
	health=$(curl -fsS "${retry_options[@]}" "$HEALTH_URL")

	jq -e '.status == "ok"' <<< "$health" > /dev/null
}

check_mailpit() {
	local inbox
	inbox=$(curl -fsS "$MAILPIT_MESSAGES_URL")

	jq -e 'has("messages")' <<< "$inbox" > /dev/null
}

sign_in() {
	# shellcheck disable=SC2016 # jq's own variables
	local credentials_shape='{email: $email, password: $password}'
	local credentials
	credentials=$(jq -n --arg email "$SAMPLE_EMAIL" --arg password "$SAMPLE_PASSWORD" "$credentials_shape")
	local headers=(-H "Origin: $APP_ORIGIN" -H 'Content-Type: application/json')

	curl -fsS --cookie-jar "$COOKIE_JAR" "${headers[@]}" --data "$credentials" "$SIGN_IN_URL" > /dev/null
}

check_sample_drive() {
	local current_user root_folder_id children_url children
	current_user=$(curl -fsS --cookie "$COOKIE_JAR" "$CURRENT_USER_URL")
	root_folder_id=$(jq -er '.rootFolderId' <<< "$current_user")
	children_url="$APP_ORIGIN/api/folders/$root_folder_id/children"
	children=$(curl -fsS --cookie "$COOKIE_JAR" "$children_url")

	jq -e '.items | length > 0' <<< "$children" > /dev/null
}

on_exit() {
	local exit_status=$?
	rm -f "$COOKIE_JAR"

	if ((exit_status == 0)); then
		return
	fi

	docker compose -f "$COMPOSE_FILE" ps --all >&2
	docker compose -f "$COMPOSE_FILE" logs --no-color >&2
}

main "$@"
