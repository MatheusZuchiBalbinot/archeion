#!/bin/bash
# Puts a release on the API machine, as root: `release.sh v1.2.3`. The Deploy workflow runs it through Session Manager
# (Run Command), and the machine's boot runs it with the live release.
#
# It writes the settings, runs the release's migrations, then moves the API to the new image. If the API does not
# answer its health check with the new version, the previous one comes back. If it does, the version is recorded in
# Parameter Store, for a new machine to boot with; the site the Deploy workflow published goes to Caddy; and the worker,
# Caddy and Portainer follow.
#
# Only the lines echoed here reach the workflow's log, which is public. Docker's output and the migrations' go to the
# release log on the machine, and the API's and the worker's to CloudWatch Logs.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"

readonly RELEASE_PATTERN='^v[0-9]+\.[0-9]+\.[0-9]+$'
readonly LOCK=/run/archeion-release.lock
readonly REGISTRY_CONFIG=/root/.docker/config.json

# The waits, which together stay within the 15 minutes Session Manager gives this script (release_timeout_seconds in
# infra/bootstrap/constants.tf): a new machine's boot, which takes about seven minutes from its start; another release
# still running; and the new API answering its health check, tried every two seconds.
readonly BOOT_WAIT_SECONDS=480
readonly LOCK_WAIT_SECONDS=60
readonly HEALTH_CHECK_SECONDS=90
readonly HEALTH_CHECK_INTERVAL_SECONDS=2

# What `timeout` exits with when the time ran out.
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
	# The images no container uses, the previous release's among them: ECR keeps it, for a release back to it.
	docker image prune -af >> "$RELEASE_LOG" 2>&1 || true
}

# A new machine's boot installs Docker and then runs the live release itself, so a release from the Deploy workflow
# waits for it to end: two at once would overwrite each other's settings and race on the migrations. The boot says
# when it is the one running this.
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

# One release at a time, whoever asked for it.
take_the_lock() {
	exec 9> "$LOCK"
	if ! flock -w "$LOCK_WAIT_SECONDS" 9; then
		echo "another release is still running after $LOCK_WAIT_SECONDS seconds; nothing was touched" >&2
		exit 1
	fi
}

# The release record() kept, the last one that answered its health check: the one a failed release goes back to. A
# machine that never had one goes back to none.
recorded_release() {
	api_parameter "$LIVE_RELEASE_PARAMETER" 2> /dev/null || true
}

# The instance role pulls through the credential helper, so no registry password is written to disk.
use_registry() {
	local registry=${ARCHEION_IMAGE_REPOSITORY%%/*}

	install -d -m 700 "$(dirname "$REGISTRY_CONFIG")"
	printf '{"credHelpers":{"%s":"ecr-login"}}\n' "$registry" > "$REGISTRY_CONFIG"
}

# The new container, answering its health check with its own version, on the loopback port compose.yaml gives it.
starts_as() {
	local expected="\"version\":\"$1\""
	local check="until curl -fs $API_HEALTH_URL | grep -qF '$expected'; do sleep $HEALTH_CHECK_INTERVAL_SECONDS; done"

	compose up -d api >> "$RELEASE_LOG" 2>&1 && timeout "$HEALTH_CHECK_SECONDS" bash -c "$check"
}

# The web bucket as the Deploy workflow left it, copied in place for Caddy: the hashed assets first and never deleted,
# so a page opened before the release still finds its chunks, then the rest, which index.html points at them with.
publish_site() {
	local bucket="s3://$ARCHEION_SITE_BUCKET"

	aws s3 sync "$bucket/assets" "$SITE_DIR/assets" --region "$ARCHEION_REGION" --only-show-errors
	aws s3 sync "$bucket" "$SITE_DIR" --exclude 'assets/*' --delete --region "$ARCHEION_REGION" --only-show-errors
}

# The settings go back to the previous release too, so the next `docker compose up` runs it.
give_up() {
	local previous=$1

	if [ -n "$previous" ]; then
		"$HOME_DIR/bin/settings.sh" "$previous"
	fi
	echo "$2 (details in $RELEASE_LOG)" >&2
	exit 1
}

# Before any release went live there is none to go back to: the failed API stops instead of restarting forever.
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
