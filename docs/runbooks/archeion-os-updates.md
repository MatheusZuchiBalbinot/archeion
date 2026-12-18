# The security updates failed

**Notice:** `archeion-os-updates.service failed`. This morning's `dnf` security update did not finish. The machine keeps running on yesterday's packages.

## What to do

1. [Get a shell](README.md#getting-a-shell-on-the-machine) and read the log: `journalctl -u archeion-os-updates --since today --no-pager`.
2. The usual causes:
   - **The release lock was held** by a release or an update of the machine files that ran long. Run it again: `systemctl start archeion-os-updates`.
   - **The repositories did not answer:** a network error in the log. Run it again later.
   - **A package conflict:** `dnf check-update --security` shows what is pending. If one package is the problem, the script runs `dnf upgrade --security --releasever=latest`, so try it by hand to see the conflict.
3. If it reboots, check afterwards that every container is back: `docker compose ps`, and the site's `/api/health`.
