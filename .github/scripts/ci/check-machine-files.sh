#!/bin/bash
# Checks the machine's compose file and Caddyfile beside stand-ins for the files settings.sh writes. Caddy reads its
# file inside its own image, as on the machine.
set -euo pipefail

readonly MACHINE_HOME=deploy/aws/opt/archeion

readonly COMPOSE_STAND_INS=(
	ARCHEION_IMAGE_REPOSITORY=example
	ARCHEION_RELEASE=v0.0.0
	ARCHEION_REGION=us-east-2
	ARCHEION_API_LOG_GROUP=/archeion/api
	ARCHEION_WORKER_LOG_GROUP=/archeion/worker
	ARCHEION_API_PORT=3000
	ARCHEION_APP_CREDENTIALS_DIR=/run/archeion/aws
	ARCHEION_APP_CREDENTIALS_MOUNT=/run/aws
	ARCHEION_APP_CREDENTIALS_GROUP=61000
	ARCHEION_DATABASE_ACCESS=/opt/archeion/postgres/pg_hba.conf
)

readonly CADDY_STAND_INS=(
	ARCHEION_PUBLIC_IP=192.0.2.1
	ARCHEION_API_PORT=3000
	ARCHEION_FILES_ORIGIN=https://files.example
	ARCHEION_ORIGIN_SECRET=example
)

main() {
	local project
	project=$(mktemp -d)

	copy_machine_files "$project"
	write_stand_ins "$project"
	docker compose --project-directory "$project" --profile release config --quiet
	docker compose --project-directory "$project" run --rm --no-deps -T caddy \
		caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
}

copy_machine_files() {
	cp "$MACHINE_HOME/compose.yaml" "$MACHINE_HOME/Caddyfile" "$1"
	touch "$1"/{postgres,migrate,api,worker}.env "$1/portainer.password"
}

write_stand_ins() {
	printf '%s\n' "${COMPOSE_STAND_INS[@]}" > "$1/.env"
	printf '%s\n' "${CADDY_STAND_INS[@]}" > "$1/caddy.env"
}

main "$@"
