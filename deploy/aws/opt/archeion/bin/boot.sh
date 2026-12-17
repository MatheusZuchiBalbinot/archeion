#!/bin/bash
# The machine's first boot, run once by cloud-init. The passwords are drawn here, stay root's (0600) on the data disk,
# and are never echoed, so none reaches the cloud-init log.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"
umask 077

# Amazon Linux does not package Compose: a download that fails its checksum stops the boot.
readonly COMPOSE_VERSION=v5.8.0
readonly COMPOSE_SHA256=1a9c918b2fb49b9c87f0018c64b5abd0d30715155e98dc939779fbaee6c414d3
readonly COMPOSE_PLUGIN=/usr/local/lib/docker/cli-plugins/docker-compose

readonly FIXED_ADDRESS_TRIES=60
readonly FIXED_ADDRESS_INTERVAL_SECONDS=3

readonly DATA_DISK_TRIES=100
readonly DATA_DISK_INTERVAL_SECONDS=3
readonly DATA_DISK_LABEL=archeion-data

readonly SWAP_FILE=/swapfile
readonly SWAP_SIZE=2G

# As hex. The salt hides who did what in the events.
readonly PASSWORD_BYTES=24
readonly SALT_BYTES=32

readonly POSTGRES_UID=999
readonly POSTGRES_START_SECONDS=300

# Terraform writes it with the local passwords, which start_postgres swaps for the ones drawn here.
readonly ROLES_TEMPLATE="$HOME_DIR/roles.sql.template"
readonly INIT_SCRIPTS="$HOME_DIR/initdb"
readonly ROLES_FILE="$INIT_SCRIPTS/01-roles.sql"
readonly LOCAL_MIGRATOR_PASSWORD=change-me-local-migrator-password
readonly LOCAL_APP_PASSWORD=change-me-local-app-password

main() {
	local release

	wait_for_fixed_address
	turn_off_ssh
	add_swap
	mount_data_disk
	install_docker
	guard_metadata
	start_app_credentials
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

# A download running when the fixed address arrives would break, so nothing downloads before it.
wait_for_fixed_address() {
	echo "== the fixed address"
	for _ in $(seq "$FIXED_ADDRESS_TRIES"); do
		if [ "$(ec2-metadata --public-ipv4 | cut -d ' ' -f 2)" = "$ARCHEION_PUBLIC_IP" ]; then
			return
		fi
		sleep "$FIXED_ADDRESS_INTERVAL_SECONDS"
	done
	echo "the fixed address has not arrived; going on without it" >&2
}

add_swap() {
	echo "== $SWAP_SIZE of swap, as headroom for the API, the worker and Postgres"
	fallocate -l "$SWAP_SIZE" "$SWAP_FILE"
	chmod 600 "$SWAP_FILE"
	mkswap "$SWAP_FILE"
	swapon "$SWAP_FILE"
	echo "$SWAP_FILE none swap sw 0 0" >> /etc/fstab
}

# Formatted on its first machine only; its label mounts it at every start.
mount_data_disk() {
	echo "== the data disk"
	local device="/dev/disk/by-id/nvme-Amazon_Elastic_Block_Store_$ARCHEION_DATA_VOLUME"

	for _ in $(seq "$DATA_DISK_TRIES"); do
		[ -e "$device" ] && break
		sleep "$DATA_DISK_INTERVAL_SECONDS"
	done
	if ! blkid "$device" > /dev/null; then
		mkfs.ext4 -q -L "$DATA_DISK_LABEL" "$device"
	fi
	install -d "$DATA_DIR"
	echo "LABEL=$DATA_DISK_LABEL $DATA_DIR ext4 defaults,nofail 0 2" >> /etc/fstab
	mount "$DATA_DIR"
}

install_docker() {
	echo "== docker, docker compose and the ECR credential helper"
	dnf install -y docker amazon-ecr-credential-helper
	systemctl enable --now docker
	install -d "$(dirname "$COMPOSE_PLUGIN")"
	curl -fsSL -o "$COMPOSE_PLUGIN" \
		"https://github.com/docker/compose/releases/download/$COMPOSE_VERSION/docker-compose-linux-aarch64"
	echo "$COMPOSE_SHA256  $COMPOSE_PLUGIN" | sha256sum --check --quiet
	chmod 755 "$COMPOSE_PLUGIN"
}

guard_metadata() {
	echo "== no container reaches the instance metadata service"
	systemctl daemon-reload
	systemctl enable --now archeion-metadata-guard.service
}

start_app_credentials() {
	echo "== the app role's credentials"
	systemctl start archeion-app-credentials.service
	systemctl enable --now archeion-app-credentials.timer
}

# Drawn on the disk's first machine; every later machine uses the same.
draw_secrets() {
	echo "== secrets"
	install -d -m 700 "$(dirname "$SECRETS")" "$HOME_DIR"
	if [ ! -f "$SECRETS" ]; then
		{
			echo "PG_PASS=$(openssl rand -hex "$PASSWORD_BYTES")"
			echo "MIGRATOR_PASS=$(openssl rand -hex "$PASSWORD_BYTES")"
			echo "APP_PASS=$(openssl rand -hex "$PASSWORD_BYTES")"
			echo "EVENTS_SALT_SECRET=$(openssl rand -hex "$SALT_BYTES")"
		} > "$SECRETS"
	fi
}

live_release() {
	api_parameter "$LIVE_RELEASE_PARAMETER" 2> /dev/null || echo "$ARCHEION_DEFAULT_RELEASE"
}

make_folders() {
	install -d -m 700 "$DATA_DIR/portainer" "$DATA_DIR/caddy"
	install -d -m 755 "$SITE_DIR"
}

start_postgres() {
	echo "== postgres"
	install -d -m 700 -o "$POSTGRES_UID" -g "$POSTGRES_UID" "$DATA_DIR/postgres" "$INIT_SCRIPTS"
	if database_is_empty; then
		write_roles
	fi
	compose up -d --wait --wait-timeout "$POSTGRES_START_SECONDS" postgres
	# Postgres has created the roles, so their passwords leave the disk.
	if [ -f "$ROLES_FILE" ]; then
		shred -u "$ROLES_FILE"
	fi
}

database_is_empty() {
	[ -z "$(ls -A "$DATA_DIR/postgres")" ]
}

write_roles() {
	# shellcheck source=/dev/null
	source "$SECRETS"
	sed -e "s/$LOCAL_MIGRATOR_PASSWORD/$MIGRATOR_PASS/" -e "s/$LOCAL_APP_PASSWORD/$APP_PASS/" "$ROLES_TEMPLATE" \
		> "$ROLES_FILE"
	chown "$POSTGRES_UID:$POSTGRES_UID" "$ROLES_FILE"
}

# Session Manager is the way in: an sshd would only be one more service to patch.
turn_off_ssh() {
	echo "== no sshd"
	systemctl disable --now sshd.service sshd.socket 2> /dev/null || true
}

schedule_backup() {
	echo "== the nightly backup"
	systemctl daemon-reload
	systemctl enable --now archeion-backup.timer
}

main "$@"
