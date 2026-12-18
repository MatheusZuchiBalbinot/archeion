#!/bin/bash
# Puts the machine files archeion-machine-files.sh just unpacked into effect on the running machine: the services, the
# settings, the containers whose definition changed, and Caddy's and Postgres' own configuration, which they reload.
# The live release keeps running; only the lines echoed here reach the Infra workflow's public log.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly CADDY_CONFIG=/etc/caddy/Caddyfile

main() {
	local release
	release=$(live_release)

	echo "== the machine's services"
	start_machine_units
	echo "== the settings of $release"
	"$HOME_DIR/bin/settings.sh" "$release"
	echo "== the containers"
	compose up -d --remove-orphans >> "$RELEASE_LOG" 2>&1
	reload_caddy
	reload_postgres
	if ! api_answers_as "$release"; then
		echo "the API did not answer as $release after the update (its logs: CloudWatch, $ARCHEION_API_LOG_GROUP)" >&2
		exit 1
	fi
	echo "the machine files are in effect, with $release live"
}

reload_caddy() {
	local caddy_reload=(caddy reload --config "$CADDY_CONFIG" --adapter caddyfile)

	compose exec -T caddy "${caddy_reload[@]}" >> "$RELEASE_LOG" 2>&1
}

reload_postgres() {
	local reload_statement="select pg_reload_conf()"
	local psql_as_the_superuser="psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Atc '$reload_statement'"

	compose exec -T postgres sh -c "$psql_as_the_superuser" >> "$RELEASE_LOG" 2>&1
}

main "$@"
