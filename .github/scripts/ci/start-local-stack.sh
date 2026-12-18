#!/bin/bash
# The containers and accounts the browser tests need, without the sample drives.
set -euo pipefail

main() {
	docker compose up -d --wait
	pnpm local:setup
}

main "$@"
