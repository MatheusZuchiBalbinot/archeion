#!/bin/bash
# The API machine's first boot, run once by cloud-init: the data disk, Docker and Compose, the secrets, Postgres, the
# nightly backup, and then the live release. Terraform writes the values it knows to /opt/archeion/boot.env; none of
# them is a secret.
#
# The database, Portainer's data and the machine's passwords live on a disk of their own (/data), which a new machine
# picks up as the last one left it. The passwords are drawn here with openssl; settings.sh reads the rest from
# Parameter Store. All stay root's (0600), and there is no "set -x", so none of them reaches the cloud-init log.
set -euo pipefail

# shellcheck source=/dev/null
source /opt/archeion/boot.env
umask 077

readonly HOME_DIR=/opt/archeion
readonly SECRETS=/data/secrets/archeion.env
# Docker Compose, which Amazon Linux does not package: pinned by its checksum, so a changed download stops the boot.
readonly COMPOSE_VERSION=v5.8.0
readonly COMPOSE_SHA256=1a9c918b2fb49b9c87f0018c64b5abd0d30715155e98dc939779fbaee6c414d3

main() {
	local release

	wait_for_fixed_address
	turn_off_ssh
	add_swap
	mount_data_disk
	install_docker
	draw_secrets
	release=$(live_release)
	"$HOME_DIR/bin/settings.sh" "$release"
	make_folders
	start_postgres
	schedule_backup
	echo "== the live release"
	ARCHEION_BOOTING=1 "$HOME_DIR/bin/release.sh" "$release"
	echo "== ARCHEION $release UP"
}

# Visitors and Let's Encrypt reach the machine by its fixed address, which arrives a few seconds after the machine
# starts. A download running when the address changes would break, so nothing downloads before it.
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
	echo "== docker, docker compose and the ECR credential helper"
	local plugin=/usr/local/lib/docker/cli-plugins/docker-compose

	dnf install -y docker amazon-ecr-credential-helper
	systemctl enable --now docker
	install -d /usr/local/lib/docker/cli-plugins
	curl -fsSL -o "$plugin" \
		"https://github.com/docker/compose/releases/download/$COMPOSE_VERSION/docker-compose-linux-aarch64"
	echo "$COMPOSE_SHA256  $plugin" | sha256sum --check --quiet
	chmod 755 "$plugin"
}

# The passwords are drawn on the disk's first machine. The database keeps them, so every later machine uses the same.
draw_secrets() {
	echo "== secrets"
	install -d -m 700 /data/secrets "$HOME_DIR"
	if [ ! -f "$SECRETS" ]; then
		{
			echo "PG_PASS=$(openssl rand -hex 24)"
			echo "MIGRATOR_PASS=$(openssl rand -hex 24)"
			echo "APP_PASS=$(openssl rand -hex 24)"
			echo "EVENTS_SALT_SECRET=$(openssl rand -hex 32)"
		} > "$SECRETS"
	fi
}

# The release the Deploy workflow recorded last, or Terraform's default before the first one.
live_release() {
	aws ssm get-parameter --region "$ARCHEION_REGION" --name /archeion/api/release --query Parameter.Value \
		--output text 2> /dev/null || echo "$ARCHEION_DEFAULT_RELEASE"
}

# The containers' own folders: Portainer's and Caddy's data on the data disk, and the site Caddy serves.
make_folders() {
	install -d -m 700 /data/portainer /data/caddy
	install -d -m 755 "$HOME_DIR/site"
}

start_postgres() {
	echo "== postgres"
	install -d -m 700 -o 999 -g 999 /data/postgres "$HOME_DIR/initdb"
	# The roles go in on the disk's first machine only: Postgres runs the init scripts into an empty data directory
	# alone.
	if [ -z "$(ls -A /data/postgres)" ]; then
		# shellcheck source=/dev/null
		source "$SECRETS"
		sed -e "s/change-me-local-migrator-password/$MIGRATOR_PASS/" -e "s/change-me-local-app-password/$APP_PASS/" \
			"$HOME_DIR/roles.sql.template" > "$HOME_DIR/initdb/01-roles.sql"
		chown 999:999 "$HOME_DIR/initdb/01-roles.sql"
	fi
	docker compose --project-directory "$HOME_DIR" up -d --wait --wait-timeout 300 postgres
	# The roles exist now, and the file with their passwords is not needed again.
	if [ -f "$HOME_DIR/initdb/01-roles.sql" ]; then
		shred -u "$HOME_DIR/initdb/01-roles.sql"
	fi
}

# Session Manager is the way in, through the SSM agent: no key pair exists and the security group opens no SSH port, so
# a listening sshd would only be one more service to patch.
turn_off_ssh() {
	echo "== no sshd"
	systemctl disable --now sshd.service sshd.socket 2> /dev/null || true
}

schedule_backup() {
	echo "== the nightly backup"
	systemctl daemon-reload
	systemctl enable --now archeion-backup.timer
}

main
