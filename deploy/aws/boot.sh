#!/bin/bash
# The API machine's first boot, run once by cloud-init: the data disk, Docker, the settings, Postgres, the nightly
# backup, and then the live release. Terraform writes the values it knows to /opt/archeion/boot.env; none of them is a
# secret.
#
# The database and the machine's secrets live on a disk of their own (/data), which a new machine picks up as the last
# one left it. The secrets are drawn here with openssl or read from Parameter Store, and stay root's (0600). No
# "set -x", so none of them reaches the cloud-init log.
set -euo pipefail

# shellcheck source=/dev/null
source /opt/archeion/boot.env
umask 077

# The release script, the backup script and their settings.
readonly HOME_DIR=/opt/archeion
readonly SECRETS=/data/secrets/archeion.env
readonly POSTGRES_IMAGE=postgres:18.6@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42

main() {
	wait_for_fixed_address
	add_swap
	mount_data_disk
	install_docker
	write_settings
	start_postgres
	schedule_backup
	start_live_release
}

# CloudFront reaches the machine by its fixed address, which arrives a few seconds after the machine starts. A download
# running when the address changes would break, so nothing downloads before it.
wait_for_fixed_address() {
	echo "== the fixed address"
	for _ in $(seq 60); do
		if [ "$(ec2-metadata --public-ipv4 | cut -d ' ' -f 2)" = "$ARCHEION_PUBLIC_IP" ]; then
			return
		fi
		sleep 3
	done
	echo "the fixed address has not arrived; going on without it" >&2
}

add_swap() {
	echo "== 2 GB of swap, as headroom for the API, the worker and Postgres"
	fallocate -l 2G /swapfile
	chmod 600 /swapfile
	mkswap /swapfile
	swapon /swapfile
	echo '/swapfile none swap sw 0 0' >> /etc/fstab
}

# The disk is formatted on its first machine only; afterwards it holds the database and the secrets.
mount_data_disk() {
	echo "== the data disk"
	local device="/dev/disk/by-id/nvme-Amazon_Elastic_Block_Store_$ARCHEION_DATA_VOLUME"

	for _ in $(seq 100); do
		[ -e "$device" ] && break
		sleep 3
	done
	if ! blkid "$device" > /dev/null; then
		mkfs.ext4 -q -L archeion-data "$device"
	fi
	install -d /data
	echo 'LABEL=archeion-data /data ext4 defaults,nofail 0 2' >> /etc/fstab
	mount /data
}

install_docker() {
	echo "== docker and the ECR credential helper"
	dnf install -y docker amazon-ecr-credential-helper
	systemctl enable --now docker
}

# The passwords are drawn on the disk's first machine. The database keeps them, so every later machine uses the same.
write_settings() {
	echo "== settings"
	install -d -m 700 /data/secrets "$HOME_DIR"
	if [ ! -f "$SECRETS" ]; then
		{
			echo "PG_PASS=$(openssl rand -hex 24)"
			echo "MIGRATOR_PASS=$(openssl rand -hex 24)"
			echo "APP_PASS=$(openssl rand -hex 24)"
			echo "EVENTS_SALT_SECRET=$(openssl rand -hex 32)"
		} > "$SECRETS"
	fi
	# shellcheck source=/dev/null
	source "$SECRETS"
	# The header CloudFront sends, kept by the edge stack.
	local origin_secret
	origin_secret=$(aws ssm get-parameter --region "$ARCHEION_REGION" --name /archeion/api/origin-secret \
		--with-decryption --query Parameter.Value --output text)

	printf 'POSTGRES_USER=postgres\nPOSTGRES_PASSWORD=%s\nPOSTGRES_DB=archeion\n' "$PG_PASS" > "$HOME_DIR/postgres.env"
	printf 'MIGRATION_DATABASE_URL=postgres://archeion_migrator:%s@postgres:5432/archeion\n' "$MIGRATOR_PASS" \
		> "$HOME_DIR/migrate.env"
	# No email yet: the transport only connects when it sends, so both processes start, and an email that should go
	# out fails in the worker's log.
	cat > "$HOME_DIR/worker.env" <<- EOF
		NODE_ENV=production
		DATABASE_URL=postgres://archeion_app:$APP_PASS@postgres:5432/archeion
		APP_ORIGIN=$ARCHEION_APP_ORIGIN
		SMTP_URL=smtps://placeholder.invalid:465
		EMAIL_FROM=Archeion <no-reply@example.com>
		S3_BUCKET=$ARCHEION_FILES_BUCKET
		AWS_REGION=$ARCHEION_REGION
		EVENTS_SALT_SECRET=$EVENTS_SALT_SECRET
	EOF
	{
		cat "$HOME_DIR/worker.env"
		echo "ORIGIN_SECRET=$origin_secret"
	} > "$HOME_DIR/api.env"
}

start_postgres() {
	echo "== postgres"
	docker network create archeion
	install -d -m 700 -o 999 -g 999 /data/postgres "$HOME_DIR/initdb"
	# The roles go in on the disk's first machine only: Postgres runs the init scripts into an empty data directory
	# alone.
	if [ -z "$(ls -A /data/postgres)" ]; then
		sed -e "s/change-me-local-migrator-password/$MIGRATOR_PASS/" -e "s/change-me-local-app-password/$APP_PASS/" \
			"$HOME_DIR/roles.sql.template" > "$HOME_DIR/initdb/01-roles.sql"
		chown 999:999 "$HOME_DIR/initdb/01-roles.sql"
	fi
	docker run -d --name postgres --network archeion --restart unless-stopped \
		--env-file "$HOME_DIR/postgres.env" \
		-v /data/postgres:/var/lib/postgresql \
		-v "$HOME_DIR/initdb":/docker-entrypoint-initdb.d:ro \
		"$POSTGRES_IMAGE"
	# Over TCP: the server that runs the init scripts listens on the socket only, so this answers once they are done.
	timeout 300 bash -c \
		'until docker exec postgres pg_isready --host 127.0.0.1 --username postgres --dbname archeion; do sleep 2; done'
	# The roles exist now, and the file with their passwords is not needed again.
	if [ -f "$HOME_DIR/initdb/01-roles.sql" ]; then
		shred -u "$HOME_DIR/initdb/01-roles.sql"
	fi
}

schedule_backup() {
	echo "== the nightly backup"
	systemctl daemon-reload
	systemctl enable --now archeion-backup.timer
}

# The release the Deploy workflow recorded last, through the same script it sends: migrations, then the API and the
# worker.
start_live_release() {
	echo "== the live release"
	local release
	release=$(aws ssm get-parameter --region "$ARCHEION_REGION" --name /archeion/api/release \
		--query Parameter.Value --output text 2> /dev/null || echo "$ARCHEION_DEFAULT_RELEASE")
	IMAGE="$ARCHEION_IMAGE_REPOSITORY:$release" "$HOME_DIR/bin/release-api.sh"
	echo "== ARCHEION $release UP"
}

main
