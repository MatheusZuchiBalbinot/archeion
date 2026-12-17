#!/bin/bash
# No container reaches the instance metadata service, which hands out the machine role's credentials: the API and the
# worker get the narrower app role's from app-credentials.sh instead. In the raw table, which Docker leaves alone, so
# archeion-metadata-guard.service puts the rule in before Docker starts any container. The machine's own processes
# reach the service through OUTPUT, which this does not touch.
set -euo pipefail

readonly METADATA_ADDRESS=169.254.169.254

main() {
	if ! iptables -t raw -C PREROUTING -d "$METADATA_ADDRESS" -j DROP 2> /dev/null; then
		iptables -t raw -I PREROUTING -d "$METADATA_ADDRESS" -j DROP
	fi
}

main "$@"
