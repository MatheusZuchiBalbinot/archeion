# shellcheck shell=bash
# The API image's registry for the deploy scripts. Its address carries the account id, so the output of every command
# that names it goes to a file, printed only on a failure and with the address left out. Sourced with AWS_REGION set.

readonly REGISTRY_OUTPUT="${RUNNER_TEMP:-/tmp}/registry.log"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
readonly REGISTRY="$ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"

# Signs Docker in for the rest of the script, and out when it ends.
registry_login() {
	aws ecr get-login-password | quietly docker login --username AWS --password-stdin "$REGISTRY"
	trap 'docker logout "$REGISTRY" > /dev/null 2>&1' EXIT
}

quietly() {
	if "$@" > "$REGISTRY_OUTPUT" 2>&1; then
		return
	fi
	sed "s|$REGISTRY|<registry>|g" "$REGISTRY_OUTPUT" >&2
	exit 1
}
