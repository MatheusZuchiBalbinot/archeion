# The machine does not boot

The machine is running in EC2 but the site does not answer, after a new machine, a recovery or a stop and start.

## Look at the boot

1. In the EC2 console: **Actions → Monitor and troubleshoot → Get system log**. The end shows where cloud-init stopped.
2. If Session Manager connects, [get a shell](README.md#getting-a-shell-on-the-machine) and read:

   ```sh
   tail -100 /var/log/cloud-init-output.log   # the first boot: boot.sh
   journalctl -u docker --boot --no-pager | tail -50
   findmnt /data                                # the data disk mounted
   tail -50 /var/log/archeion-release.log       # the release it tried to run
   ```

## The usual causes

- **The data disk is not mounted:** Docker does not start without `/data`, on purpose, so Postgres never starts an empty database. Check in EC2 that the volume named `archeion-data` is attached to this machine; the compute stack attaches it.
- **The release could not start:** the image pull or a migration failed. The release log says which; put the last good release on it as in [Roll back a release](roll-back-a-release.md#the-quick-way-the-api-alone).
- **Docker Compose's download failed its checksum:** `boot.sh` stops rather than run an unknown binary. Run `/opt/archeion/bin/boot.sh` again once the download works.
- **Session Manager does not connect either:** the machine has no outbound network or its role is missing. Compare the security group and the instance profile with `infra/compute`; the Infra workflow's plan shows any difference.

## Last resort: a new machine

The machine holds nothing that matters outside `/data`. Replacing it through the Infra workflow (a change to the compute stack that replaces `aws_instance.api`, or `terraform apply -replace=aws_instance.api` with the Terraform profile) boots a new one on the same data disk and address.
