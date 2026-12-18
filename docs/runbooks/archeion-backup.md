# The nightly backup failed

**Notice:** `archeion-backup.service failed`. Last night's `pg_dump` did not reach the backups bucket. The dumps before it are still there, under their object lock, but the next restore would lose a day more than it should.

## What to do

1. [Get a shell](README.md#getting-a-shell-on-the-machine) and read the job's log: `journalctl -u archeion-backup --since yesterday --no-pager`.
2. The usual causes:
   - **Postgres was not running** (a release or an update at the same time): `docker compose ps postgres`.
   - **The machine's role could not write to the bucket:** an `AccessDenied` in the log. Look for a recent change to `infra/base/machine_role_backup_permissions.tf` or to the bucket's policy.
   - **The disk filled up** while dumping: `df -h /data`.
3. Take a backup now and check it: `systemctl start archeion-backup && /opt/archeion/bin/restore.sh`.

The notice clears nothing by itself: the next night's run is the next chance, so take one by hand once the cause is fixed.
