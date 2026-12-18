# Runbooks

What to do when something breaks, and for the tasks that happen too rarely to remember. Every alarm and every notice from the machine links to its page here.

## Getting a shell on the machine

There is no SSH. With an AWS profile that may use Session Manager:

```sh
instance=$(aws ec2 describe-instances \
  --filters Name=tag:Name,Values=archeion-api Name=instance-state-name,Values=running \
  --query 'Reservations[0].Instances[0].InstanceId' --output text)
aws ssm start-session --target "$instance"
```

Then `sudo -i` and `cd /opt/archeion`. `docker compose ps` lists the containers, `docker compose logs --tail 200 api` shows the API's log, and `journalctl -u <unit>` the log of one of the machine's own jobs.

## Alarms and notices

| Notice                                  | Page                                                             |
| --------------------------------------- | ---------------------------------------------------------------- |
| `archeion-api-system-check` alarm       | [AWS's side of the machine failed](archeion-api-system-check.md) |
| `archeion-api-instance-check` alarm     | [The machine stopped answering](archeion-api-instance-check.md)  |
| `archeion-backup.service failed`        | [The nightly backup failed](archeion-backup.md)                  |
| `archeion-os-updates.service failed`    | [The security updates failed](archeion-os-updates.md)            |
| `archeion-restore-check.service failed` | [The weekly restore test failed](archeion-restore-check.md)      |
| An issue labelled `infra-drift`         | [The AWS account differs from the Terraform](infra-drift.md)     |
| A budget notice from AWS Budgets        | [Spending passed a share of the monthly budget](budget.md)       |

## Rare tasks

- [Restore the database from a backup](restore-a-backup.md)
- [Roll back a release](roll-back-a-release.md)
- [Rotate the origin secret](rotate-the-origin-secret.md)
- [The machine does not boot](machine-does-not-boot.md)

## After an incident

Write a postmortem from the [template](postmortem-template.md) for anything that reached a visitor or lost data.

## Recovery targets

- **RPO, how much data can be lost:** up to 24 hours. The database is dumped every night; files uploaded to S3 are not lost, since they never live on the machine.
- **RTO, how long to come back:** about 30 minutes for a new machine on the same data disk (a boot takes about 7 minutes), and about an hour when the database has to come back from a dump.
