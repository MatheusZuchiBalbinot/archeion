# The machine stopped answering

**Alarm:** `archeion-api-instance-check`. The machine failed its own status check three minutes in a row: out of memory, a stuck kernel, a full disk or a broken network setting.

**What already happened:** the alarm rebooted the machine. Docker brings the containers back after the app credentials are drawn. A second notice, with the state `OK`, says it answers again.

## Find out why

Once it answers, [get a shell](README.md#getting-a-shell-on-the-machine) and look at the previous boot:

```sh
journalctl --boot=-1 --priority=warning --no-pager | tail -100   # what went wrong before the reboot
journalctl --boot=-1 --grep 'Out of memory' --no-pager             # the kernel killing processes
df -h / /data                                                       # a full disk
docker compose ps                                                   # every container back and healthy
```

- **Out of memory:** see which container grew in `docker stats` and in the API's log around the time of the alarm. The machine is a `t4g.small` with 2 GB.
- **Disk full:** `/data` holds Postgres and Caddy's certificates; `/` holds the images and the logs. `docker image prune` frees old release images.

## If the OK notice does not come within 15 minutes

The reboot did not help. Stop and start the machine from the EC2 console, then follow [The machine does not boot](machine-does-not-boot.md) if it still does not answer.
