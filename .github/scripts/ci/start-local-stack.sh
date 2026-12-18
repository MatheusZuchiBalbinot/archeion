#!/bin/bash
# The stack the browser tests run against, the same as on a laptop: Postgres, Mailpit and RustFS from compose.yaml, then
# the migrations, the bucket and the test accounts, without the sample drives. The API reads apps/api/.env.example.
set -euo pipefail

main() {
	docker compose up -d --wait
	pnpm local:setup
}

main "$@"
