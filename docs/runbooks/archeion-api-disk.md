# A disk is filling up

**Alarm:** `archeion-api-disk-system` (the `/` disk) or `archeion-api-disk-data` (`/data`). The disk passed 80% in two readings in a row. Postgres stops writing when `/data` fills up, and Docker when `/` does.

## Free space

[Get a shell](README.md#getting-a-shell-on-the-machine), then `df -h / /data` and `du -xh --max-depth=2 <mount> | sort -h | tail -20` to see what grew.

- **On `/`:** old release images (`docker image prune --all --filter until=168h` keeps the last week's) and the journal (`journalctl --vacuum-time=14d`).
- **On `/data`:** Postgres itself. A leftover `archeion_restore` from a failed restore test takes as much as the live database: `docker compose exec postgres dropdb -U postgres --if-exists archeion_restore`. Otherwise the data really grew: grow the disk.

## Grow the data disk

Raise `data_disk_gb` in `infra/compute/constants.tf` through a pull request. The Infra workflow resizes the volume in place, with no stop; then grow the file system on the machine: `resize2fs "$(findmnt --noheadings --output SOURCE /data)"`.
