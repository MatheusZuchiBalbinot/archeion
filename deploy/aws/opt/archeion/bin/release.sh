#!/bin/bash
# Puts a release on the machine: `release.sh v1.2.3`. Settings, migrations, then the API; if the new API fails its
# health check, the previous release comes back.
#
# Only the lines echoed here reach the workflow's public log. Docker's and the migrations' output go to RELEASE_LOG.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly RELEASE_PATTERN='^v[0-9]+\.[0-9]+\.[0-9]+$'
readonly LOCK=/run/archeion-release.lock
readonly REGISTRY_CONFIG=/root/.docker/config.json

# Together within release_timeout_seconds (infra/bootstrap/constants.tf). A new machine's boot takes about 7 minutes.
readonly BOOT_WAIT_SECONDS=480
readonly LOCK_WAIT_SECONDS=60
readonly HEALTH_CHECK_SECONDS=90
readonly HEALTH_CHECK_INTERVAL_SECONDS=2

readonly TIMED_OUT=124

main() {
	local version=${1:-}
	local previous

	if ! [[ $version =~ $RELEASE_PATTERN ]]; then
		echo "usage: release.sh v1.2.3" >&2
		exit 2
	fi
	wait_for_boot
	take_the_lock
	echo "== $version: $(date -u +%FT%TZ)" >> "$RELEASE_LOG"
	previous=$(recorded_release)
	if [ "$previous" = "$version" ]; then
		previous=""
	fi
	use_registry
	"$HOME_DIR/bin/settings.sh" "$version"
	if ! refresh_app_credentials; then
		give_up "$previous" "the app role's credentials could not be refreshed; the running API was not touched"
	fi

	echo "pulling $version"
	if ! compose pull --quiet api >> "$RELEASE_LOG" 2>&1; then
		give_up "$previous" "the image of $version could not be pulled; the running API was not touched"
	fi

	echo "migrating"
	if ! compose run --rm migrate >> "$RELEASE_LOG" 2>&1; then
		give_up "$previous" "the migrations failed; the running API was not touched"
	fi

	echo "starting $version"
	if ! starts_as "$version"; then
		roll_back "$previous"
		echo "$version did not pass its health check (its logs: CloudWatch, $ARCHEION_API_LOG_GROUP)" >&2
		exit 1
	fi
	echo "$version is live"
	record "$version"

	echo "publishing its site"
	if ! publish_site >> "$RELEASE_LOG" 2>&1; then
		echo "the API runs $version, but its site could not be copied from the web bucket" >&2
		exit 1
	fi

	compose up -d --remove-orphans >> "$RELEASE_LOG" 2>&1
	echo "the worker runs $version"
	# ECR keeps the previous release's image, for a rollback.
	docker image prune -af >> "$RELEASE_LOG" 2>&1 || true
}

# A new machine's boot runs the live release itself: a release from the Deploy workflow waits for it to end.
wait_for_boot() {
	local status=0

	if [ "${ARCHEION_BOOTING:-}" = 1 ]; then
		return
	fi
	timeout "$BOOT_WAIT_SECONDS" cloud-init status --wait > /dev/null 2>&1 || status=$?
	if [ "$status" = "$TIMED_OUT" ]; then
		echo "the machine is still booting after $BOOT_WAIT_SECONDS seconds; nothing was touched" >&2
		exit 1
	fi
}

take_the_lock() {
	exec 9> "$LOCK"
	if ! flock -w "$LOCK_WAIT_SECONDS" 9; then
		echo "another release is still running after $LOCK_WAIT_SECONDS seconds; nothing was touched" >&2
		exit 1
	fi
}

# The last release that passed its health check, which a failed one goes back to.
recorded_release() {
	api_parameter "$LIVE_RELEASE_PARAMETER" 2> /dev/null || true
}

# Through the credential helper, so no registry password is written to disk.
refresh_app_credentials() {
	systemctl start archeion-app-credentials.service >> "$RELEASE_LOG" 2>&1
}

use_registry() {
	local registry=${ARCHEION_IMAGE_REPOSITORY%%/*}

	install -d -m 700 "$(dirname "$REGISTRY_CONFIG")"
	printf '{"credHelpers":{"%s":"ecr-login"}}\n' "$registry" > "$REGISTRY_CONFIG"
}

starts_as() {
	local expected="\"version\":\"$1\""
	local check="until curl -fs $API_HEALTH_URL | grep -qF '$expected'; do sleep $HEALTH_CHECK_INTERVAL_SECONDS; done"

	compose up -d api >> "$RELEASE_LOG" 2>&1 && timeout "$HEALTH_CHECK_SECONDS" bash -c "$check"
}

# Hashed assets first and never deleted, so a page opened before the release still finds its chunks.
publish_site() {
	local bucket="s3://$ARCHEION_SITE_BUCKET"

	aws s3 sync "$bucket/assets" "$SITE_DIR/assets" --region "$ARCHEION_REGION" --only-show-errors
	aws s3 sync "$bucket" "$SITE_DIR" --exclude 'assets/*' --delete --region "$ARCHEION_REGION" --only-show-errors
}

give_up() {
	local previous=$1

	if [ -n "$previous" ]; then
		"$HOME_DIR/bin/settings.sh" "$previous"
	fi
	echo "$2 (details in $RELEASE_LOG)" >&2
	exit 1
}

# With no release to go back to, the failed API stops instead of restarting forever.
roll_back() {
	local previous=$1

	if [ -z "$previous" ]; then
		compose stop api >> "$RELEASE_LOG" 2>&1 || true
		return
	fi
	"$HOME_DIR/bin/settings.sh" "$previous"
	compose up -d api >> "$RELEASE_LOG" 2>&1
	echo "$previous is back"
}

record() {
	local name="$ARCHEION_API_PARAMETERS/$LIVE_RELEASE_PARAMETER"

	if ! aws ssm put-parameter --region "$ARCHEION_REGION" --name "$name" --type String --value "$1" --overwrite \
		>> "$RELEASE_LOG" 2>&1; then
		echo "$1 could not be recorded as the live release, so a new machine would boot an older one" >&2
		exit 1
	fi
}

main "$@"
