# AWS's side of the machine failed

**Alarm:** `archeion-api-system-check`. The machine failed AWS's system status check twice in a row: hardware, power or network on AWS's side.

**What already happened:** the alarm itself asked EC2 to recover the machine. It moves to another host with the same id, disks and address, and boots again; the containers come back on their own. A second notice, with the state `OK`, says it worked.

## If the OK notice does not come within 15 minutes

1. In the EC2 console, open the `archeion-api` machine and look at **Status checks**. If the system check still fails, stop the machine and start it again (not reboot): a stop and start always lands on another host. The data disk and the address stay.
2. When it is running, open the site and `/api/health`, which should answer with the live version.
3. If it does not boot, follow [The machine does not boot](machine-does-not-boot.md).

## Afterwards

Check [AWS Health](https://health.aws.amazon.com/health/home) for an event in `us-east-2`. Nothing on the machine needs fixing for a failure on AWS's side.
