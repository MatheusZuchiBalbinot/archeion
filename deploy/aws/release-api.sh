#!/bin/bash
# Runs on the API machine as root, with IMAGE set to a release image in ECR: sent by the Deploy workflow through Session
# Manager, and run by the machine's own boot. It runs that release's migrations, then swaps the API container for one
# of the new image. If the new API does not answer its health check with its own version, the previous container comes
# back; if it does, the worker moves to the new image too. The version that went live is kept in Parameter Store, for
# a new machine to boot with. The containers' output goes to CloudWatch Logs.
#
# What reaches the workflow's log, which is public, is only the lines echoed here. The output of docker and of the
# migrations goes to /var/log/archeion-release.log on the machine.
set -euo pipefail

: "${IMAGE:?IMAGE must name the release image}"
registry=${IMAGE%%/*}
version=${IMAGE##*:}
# <account>.dkr.ecr.<region>.amazonaws.com
region=$(cut -d . -f 4 <<< "$registry")
log=/var/log/archeion-release.log
# Without blocking: a slow CloudWatch must not stall the API.
api_logs=(--log-driver awslogs --log-opt "awslogs-region=$region" --log-opt awslogs-group=/archeion/api
	--log-opt mode=non-blocking)
worker_logs=(--log-driver awslogs --log-opt "awslogs-region=$region" --log-opt awslogs-group=/archeion/worker
	--log-opt mode=non-blocking)

echo "== $version: $(date -u +%FT%TZ)" >> "$log"

# The instance role pulls through the credential helper, so no registry password is written to disk.
if ! command -v docker-credential-ecr-login > /dev/null; then
	dnf install -y -q amazon-ecr-credential-helper >> "$log" 2>&1
fi
install -d -m 700 /root/.docker
printf '{"credHelpers":{"%s":"ecr-login"}}\n' "$registry" > /root/.docker/config.json

echo "pulling $version"
docker pull -q "$IMAGE" >> "$log" 2>&1

echo "migrating"
if ! docker run --rm --network archeion --env-file /opt/archeion/migrate.env "$IMAGE" node dist/migrate.mjs >> "$log" 2>&1; then
	echo "the migrations failed; the running API was not touched (details in $log)" >&2
	exit 1
fi

docker rm -f api-previous api-failed >> "$log" 2>&1 || true
if docker container inspect api > /dev/null 2>&1; then
	docker rename api api-previous
	docker stop api-previous >> "$log"
fi

echo "starting $version"
docker run -d --name api --network archeion --restart unless-stopped --env-file /opt/archeion/api.env -p 80:3000 \
	"${api_logs[@]}" "$IMAGE" >> "$log"

if timeout 90 bash -c "until curl -fs http://127.0.0.1/api/health | grep -q '\"version\":\"$version\"'; do sleep 2; done"; then
	docker rm api-previous >> "$log" 2>&1 || true
	docker image prune -f >> "$log" 2>&1 || true
	echo "$version is live"
	# A machine from before the worker has no settings for it.
	if [ -f /opt/archeion/worker.env ]; then
		docker rm -f worker >> "$log" 2>&1 || true
		docker run -d --name worker --network archeion --restart unless-stopped --env-file /opt/archeion/worker.env \
			"${worker_logs[@]}" "$IMAGE" node dist/worker.mjs >> "$log"
		echo "the worker runs $version"
	fi
	if ! aws ssm put-parameter --region "$region" --name /archeion/api/release --type String --value "$version" \
		--overwrite >> "$log" 2>&1; then
		echo "$version could not be recorded as the live release, so a new machine would boot an older one" >&2
		exit 1
	fi
	exit 0
fi

# The failed container stays, stopped, for `docker logs api-failed`.
echo "$version did not pass its health check; the previous version is back (details: docker logs api-failed)" >&2
docker stop api >> "$log" 2>&1 || true
docker rename api api-failed
if docker container inspect api-previous > /dev/null 2>&1; then
	docker rename api-previous api
	docker start api >> "$log"
fi
exit 1
