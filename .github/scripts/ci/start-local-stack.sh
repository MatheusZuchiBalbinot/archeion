#!/bin/bash
# The stack the browser tests run against, the same as on a laptop: Postgres, Mailpit and RustFS from compose.yaml,
# then the migrations, the bucket and the test accounts.
set -euo pipefail

readonly RUSTFS_HEALTH_URL=http://127.0.0.1:9000/health
readonly RUSTFS_WAIT_SECONDS=60
readonly API_ENV=apps/api/.env

main() {
	docker compose up -d --wait
	wait_for_rustfs
	cp "$API_ENV.example" "$API_ENV"
	pnpm local:setup
}

# Compose waits for Postgres and Mailpit, but RustFS has no health check of its own.
wait_for_rustfs() {
	local deadline=$((SECONDS + RUSTFS_WAIT_SECONDS))

	until curl -sf "$RUSTFS_HEALTH_URL" > /dev/null; do
		if ((SECONDS >= deadline)); then
			echo "RustFS did not answer in $RUSTFS_WAIT_SECONDS seconds" >&2
			exit 1
		fi
		sleep 1
	done
}

main "$@"
