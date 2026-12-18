#!/bin/bash
# The app in containers as someone trying it out starts it, with Docker alone (deploy/demo/compose.yaml): it builds,
# comes up, serves the page and the API through the web's nginx, and Ana signs in to a drive that already has her
# sample files. Mailpit, which catches the account emails, answers too. Prints every container's log when a step fails.
set -euo pipefail

readonly COMPOSE_FILE=deploy/demo/compose.yaml
readonly APP_ORIGIN=http://localhost:5173
readonly MAIL_API=http://127.0.0.1:8025/api/v1/messages
readonly WAIT_SECONDS=600
# The local account of the seed, with the local password of apps/api/src/infrastructure/seed/localAccounts.ts.
readonly EMAIL=ana@example.com
readonly PASSWORD=archeion-local
readonly TRIES=30

main() {
	trap print_logs_on_failure EXIT
	docker compose -f "$COMPOSE_FILE" up -d --build --wait --wait-timeout "$WAIT_SECONDS"

	local cookies
	cookies=$(mktemp)

	fetch "$APP_ORIGIN/" | grep -q '<div id="root">'
	# The worker beats a few seconds after it starts; until then the API says it is degraded.
	curl -fsS --retry "$TRIES" --retry-delay 2 --retry-all-errors "$APP_ORIGIN/api/health" \
		| jq -e '.status == "ok"' > /dev/null
	fetch "$MAIL_API" | jq -e 'has("messages")' > /dev/null

	jq -n --arg email "$EMAIL" --arg password "$PASSWORD" '{email: $email, password: $password}' \
		| fetch --cookie-jar "$cookies" -H "Origin: $APP_ORIGIN" -H 'Content-Type: application/json' \
			--data-binary @- "$APP_ORIGIN/api/auth/sign-in" > /dev/null

	local root
	root=$(fetch --cookie "$cookies" "$APP_ORIGIN/api/me" | jq -er '.rootFolderId')
	fetch --cookie "$cookies" "$APP_ORIGIN/api/folders/$root/children" | jq -e '.items | length > 0' > /dev/null

	rm -f "$cookies"
	echo 'The demo stack builds, starts and serves a seeded drive'
}

fetch() {
	curl -fsS "$@"
}

print_logs_on_failure() {
	local status=$?

	if ((status == 0)); then
		return
	fi

	docker compose -f "$COMPOSE_FILE" ps --all >&2
	docker compose -f "$COMPOSE_FILE" logs --no-color >&2
}

main "$@"
