#!/bin/bash
# Only the API and the worker may reach the instance metadata service, which hands out the role's credentials.
# archeion-metadata-guard.service runs this whenever Docker starts, before any container.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly METADATA_ADDRESS=169.254.169.254
readonly CHAIN=ARCHEION-METADATA

main() {
	iptables -N "$CHAIN" 2> /dev/null || iptables -F "$CHAIN"
	iptables -A "$CHAIN" -s "$API_ADDRESS" -j RETURN
	iptables -A "$CHAIN" -s "$WORKER_ADDRESS" -j RETURN
	iptables -A "$CHAIN" -j DROP

	if ! iptables -C DOCKER-USER -d "$METADATA_ADDRESS" -j "$CHAIN" 2> /dev/null; then
		iptables -I DOCKER-USER -d "$METADATA_ADDRESS" -j "$CHAIN"
	fi
}

main "$@"
