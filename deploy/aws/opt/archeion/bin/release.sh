#!/bin/bash
# Puts a release on the API machine, as root: `release.sh v1.2.3`. The Deploy workflow runs it through Session Manager
# (Run Command), and the machine's boot runs it with the live release.
#
# It writes the settings, runs the release's migrations, then moves the API to the new image. If the API does not
# answer its health check with the new version, the previous one comes back. If it does, the version is recorded in
# Parameter Store, for a new machine to boot with; the site the Deploy workflow published goes to Caddy; and the worker,
# Caddy and Portainer follow.
#
# Only the lines echoed here reach the workflow's log, which is public. Docker's output and the migrations' go to
# /var/log/archeion-release.log on the machine, and the API's and the worker's to CloudWatch Logs.
set -euo pipefail

readonly HOME_DIR=/opt/archeion
readonly LOG=/var/log/archeion-release.log
readonly LOCK=/run/archeion-release.lock
readonly RELEASE_PATTERN='^v[0-9]+\.[0-9]+\.[0-9]+$'

# shellcheck source=/dev/null
source "$HOME_DIR/boot.env"

main() {
	local version=${1:-}
	local previous

	if ! [[ $version =~ $RELEASE_PATTERN ]]; then
		echo "usage: release.sh v1.2.3" >&2
		exit 2
	fi
	wait_for_boot
	take_the_lock
	echo "== $version: $(date -u +%FT%TZ)" >> "$LOG"
	previous=$(recorded_release)
	if [ "$previous" = "$version" ]; then
		previous=""
	fi
	use_registry
	"$HOME_DIR/bin/settings.sh" "$version"

	echo "pulling $version"
	if ! compose pull --quiet api >> "$LOG" 2>&1; then
		give_up "$previous" "the image of $version could not be pulled; the running API was not touched"
	fi

	echo "migrating"
	if ! compose run --rm migrate >> "$LOG" 2>&1; then
		give_up "$previous" "the migrations failed; the running API was not touched"
	fi

	echo "starting $version"
	if ! starts_as "$version"; then
		roll_back "$previous"
		echo "$version did not pass its health check (its logs: CloudWatch, /archeion/api)" >&2
		exit 1
	fi
	echo "$version is live"
	record "$version"

	echo "publishing its site"
	if ! publish_site >> "$LOG" 2>&1; then
		echo "the API runs $version, but its site could not be copied from the web bucket" >&2
		exit 1
	fi

	compose up -d --remove-orphans >> "$LOG" 2>&1
	echo "the worker runs $version"
	# The images no container uses, the previous release's among them: ECR keeps it, for a release back to it.
	docker image prune -af >> "$LOG" 2>&1 || true
}

compose() {
	docker compose --project-directory "$HOME_DIR" "$@"
}

# A new machine's boot installs Docker and then runs the live release itself, so a release from the Deploy workflow
# waits for it to end: two at once would overwrite each other's settings and race on the migrations. The boot says
# when it is the one running this.
wait_for_boot() {
	local status=0

	if [ "${ARCHEION_BOOTING:-}" = 1 ]; then
		return
	fi
	timeout 600 cloud-init status --wait > /dev/null 2>&1 || status=$?
	if [ "$status" = 124 ]; then
		echo "the machine is still booting after 10 minutes; nothing was touched" >&2
		exit 1
	fi
}

# One release at a time, whoever asked for it.
take_the_lock() {
	exec 9> "$LOCK"
	if ! flock -w 600 9; then
		echo "another release has been running for 10 minutes; nothing was touched" >&2
		exit 1
	fi
}

# The release record() kept, the last one that answered its health check: the one a failed release goes back to. A
# machine that never had one goes back to none.
recorded_release() {
	aws ssm get-parameter --region "$ARCHEION_REGION" --name /archeion/api/release --query Parameter.Value \
		--output text 2> /dev/null || true
}

# The instance role pulls through the credential helper, so no registry password is written to disk.
use_registry() {
	local registry=${ARCHEION_IMAGE_REPOSITORY%%/*}

	install -d -m 700 /root/.docker
	printf '{"credHelpers":{"%s":"ecr-login"}}\n' "$registry" > /root/.docker/config.json
}

# The new container, answering its health check with its own version within a minute and a half, on the loopback
# port compose.yaml gives it.
starts_as() {
	local expected="\"version\":\"$1\""

	compose up -d api >> "$LOG" 2>&1 \
		&& timeout 90 bash -c "until curl -fs http://127.0.0.1:3000/api/health | grep -qF '$expected'; do sleep 2; done"
}

# The web bucket as the Deploy workflow left it, copied in place for Caddy: the hashed assets first and never deleted,
# so a page opened before the release still finds its chunks, then the rest, which index.html points at them with.
publish_site() {
	local site="$HOME_DIR/site"

	aws s3 sync "s3://$ARCHEION_SITE_BUCKET/assets" "$site/assets" --region "$ARCHEION_REGION" --only-show-errors
	aws s3 sync "s3://$ARCHEION_SITE_BUCKET" "$site" --exclude 'assets/*' --delete --region "$ARCHEION_REGION" \
		--only-show-errors
}

# The settings go back to the previous release too, so the next `docker compose up` runs it.
give_up() {
	local previous=$1

	if [ -n "$previous" ]; then
		"$HOME_DIR/bin/settings.sh" "$previous"
	fi
	echo "$2 (details in $LOG)" >&2
	exit 1
}

# Before any release went live there is none to go back to: the failed API stops instead of restarting forever.
roll_back() {
	local previous=$1

	if [ -z "$previous" ]; then
		compose stop api >> "$LOG" 2>&1 || true
		return
	fi
	"$HOME_DIR/bin/settings.sh" "$previous"
	compose up -d api >> "$LOG" 2>&1
	echo "$previous is back"
}

record() {
	if ! aws ssm put-parameter --region "$ARCHEION_REGION" --name /archeion/api/release --type String --value "$1" \
		--overwrite >> "$LOG" 2>&1; then
		echo "$1 could not be recorded as the live release, so a new machine would boot an older one" >&2
		exit 1
	fi
}

main "$@"
