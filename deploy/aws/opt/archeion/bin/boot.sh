#!/bin/bash
# The API machine's first boot, run once by cloud-init: the data disk, Docker and Compose, the secrets, Postgres, the
# nightly backup, and then the live release. Terraform writes the values it knows to boot.env; none of them is a
# secret.
#
# The database, Portainer's data and the machine's passwords live on a disk of their own (/data), which a new machine
# picks up as the last one left it. The passwords are drawn here with openssl; settings.sh reads the rest from
# Parameter Store. All stay root's (0600), and there is no "set -x", so none of them reaches the cloud-init log.
set -euo pipefail

# shellcheck source=SCRIPTDIR/../lib/machine.sh
source "$(dirname "$0")/../lib/machine.sh"
umask 077

# Docker Compose, which Amazon Linux does not package: pinned by its checksum, so a changed download stops the boot.
readonly COMPOSE_VERSION=v5.8.0
readonly COMPOSE_SHA256=1a9c918b2fb49b9c87f0018c64b5abd0d30715155e98dc939779fbaee6c414d3
readonly COMPOSE_PLUGIN=/usr/local/lib/docker/cli-plugins/docker-compose

# The fixed address arrives a few seconds after the machine starts: looked for every 3 seconds, for 3 minutes at most.
readonly FIXED_ADDRESS_TRIES=60
readonly FIXED_ADDRESS_INTERVAL_SECONDS=3

# The data disk is attached once the machine runs: looked for every 3 seconds, for 5 minutes at most. Its label names
# it in fstab, so it mounts at every start.
readonly DATA_DISK_TRIES=100
readonly DATA_DISK_INTERVAL_SECONDS=3
readonly DATA_DISK_LABEL=archeion-data

# Headroom for the API, the worker and Postgres on a machine with 2 GB.
readonly SWAP_FILE=/swapfile
readonly SWAP_SIZE=2G

# The random bytes of the database's passwords and of the salt that hides who did what in the events, as hex.
readonly PASSWORD_BYTES=24
readonly SALT_BYTES=32

# The user Postgres runs as in its image, who owns its data and its init scripts.
readonly POSTGRES_UID=999
readonly POSTGRES_START_SECONDS=300

# The roles' file Terraform writes, with the local passwords (deploy/local/postgres/01-roles.sql) that boot.sh swaps
# for the ones it drew, and where Postgres runs it from on an empty data directory.
readonly ROLES_TEMPLATE="$HOME_DIR/roles.sql.template"
readonly INIT_SCRIPTS="$HOME_DIR/initdb"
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

# The disk is formatted on its first machine only; afterwards it holds the database and the secrets.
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

# On before any container starts, and again whenever Docker does.
guard_metadata() {
	echo "== only the API and the worker reach the instance metadata service"
	systemctl daemon-reload
	systemctl enable --now archeion-metadata-guard.service
}

# The passwords are drawn on the disk's first machine. The database keeps them, so every later machine uses the same.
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

# The release the Deploy workflow recorded last, or Terraform's default before the first one.
live_release() {
	api_parameter "$LIVE_RELEASE_PARAMETER" 2> /dev/null || echo "$ARCHEION_DEFAULT_RELEASE"
}

# The containers' own folders: Portainer's and Caddy's data on the data disk, and the site Caddy serves.
make_folders() {
	install -d -m 700 "$DATA_DIR/portainer" "$DATA_DIR/caddy"
	install -d -m 755 "$SITE_DIR"
}

start_postgres() {
	echo "== postgres"
	local roles="$INIT_SCRIPTS/01-roles.sql"

	install -d -m 700 -o "$POSTGRES_UID" -g "$POSTGRES_UID" "$DATA_DIR/postgres" "$INIT_SCRIPTS"
	# The roles go in on the disk's first machine only: Postgres runs the init scripts into an empty data directory
	# alone.
	if [ -z "$(ls -A "$DATA_DIR/postgres")" ]; then
		# shellcheck source=/dev/null
		source "$SECRETS"
		sed -e "s/$LOCAL_MIGRATOR_PASSWORD/$MIGRATOR_PASS/" -e "s/$LOCAL_APP_PASSWORD/$APP_PASS/" "$ROLES_TEMPLATE" \
			> "$roles"
		chown "$POSTGRES_UID:$POSTGRES_UID" "$roles"
	fi
	compose up -d --wait --wait-timeout "$POSTGRES_START_SECONDS" postgres
	# The roles exist now, and the file with their passwords is not needed again.
	if [ -f "$roles" ]; then
		shred -u "$roles"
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

main "$@"
