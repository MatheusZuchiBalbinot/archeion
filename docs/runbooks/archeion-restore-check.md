# The weekly restore test failed

**Notice:** `archeion-restore-check.service failed`. On Sunday morning the newest dump did not load into a scratch database. Until this is fixed, assume the backups cannot be restored.

## What to do

1. [Get a shell](README.md#getting-a-shell-on-the-machine) and read the log: `journalctl -u archeion-restore-check --since '1 day ago' --no-pager`.
2. The usual causes:
   - **No dump in the bucket,** or an old one: the backup is failing too, see [The nightly backup failed](archeion-backup.md).
   - **`pg_restore` stopped on an error:** a migration that the dump cannot be loaded without, or an extension missing in the Postgres image. The log names the statement.
   - **The disk filled up** while loading: the scratch copy needs as much room as the live database. `df -h /data`.
3. Run it again by hand once fixed: `systemctl start archeion-restore-check`, then `journalctl -u archeion-restore-check -f`.

A failed run leaves `archeion_restore` behind; the next run drops it first.
