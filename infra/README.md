# Infrastructure

Everything Archeion runs on in AWS (`us-east-2`), as Terraform. The files the machine runs are in [`deploy/aws`](../deploy/aws).

## Layout

```text
infra/
├── .tflint.hcl             the lint rules of every stack
├── modules/names/          the names every stack has to agree on
├── bootstrap/              constants.tf · account.tf · state.tf · boundary.tf · github_oidc.tf · cost_guardrails.tf
│                           release_document.tf · machine_update_document.tf
│                           infra_role.tf · infra_role_permissions.tf · infra_role_ec2_permissions.tf
│                           plan_role.tf · plan_role_permissions.tf · deploy_role.tf · deploy_role_permissions.tf
├── base/                   constants.tf · network.tf · machine_address.tf · image_registry.tf · container_logs.tf
│                           buckets.tf · files_bucket.tf · backups_bucket.tf · machine_files_bucket.tf
│                           alarm_notices.tf
│                           machine_role.tf · machine_role_{image,release,site,machine_files,backup,alarm,log,
│                           app_role}_permissions.tf
│                           app_role.tf · app_role_{files,email}_permissions.tf
├── edge/                   constants.tf · stacks.tf · origin_secret.tf · files_cors.tf · site_parameters.tf
└── compute/                constants.tf · stacks.tf · email_sender.tf · firewall.tf · machine.tf · data_disk.tf
                            cloud_init.tf · machine_alarms.tf
deploy/aws/                 the machine files, file for file: published as one bundle, fetched by the machine
├── etc/systemd/system/     archeion-{backup,app-credentials}.{service,timer} · archeion-metadata-guard.service
└── opt/archeion/           compose.yaml · caddy/Caddyfile · lib/machine.sh
                            bin/{boot,update,settings,release,backup,restore,guard-metadata,app-credentials}.sh
deploy/aws-boot/            the one file Terraform writes to the machine: the script that fetches the bundle
.github/
├── workflows/              checks.yml · infra.yml · deploy.yml only call the others: check-*, infra-*, deploy-*
├── actions/                aws-session (OIDC to AWS credentials, in a file) · install (pnpm and the dependencies)
└── scripts/                ci/ · infra/ · deploy/: the workflows' steps, one script each · lib/: what they share
```

- **The same skeleton in every stack:** `versions.tf` (Terraform, the providers and the tags), `backend.tf`, `variables.tf`, `outputs.tf`, `constants.tf`, and then one file per concern, named after it. Whatever a stack reads from the ones before it is in its `stacks.tf`. A role starts with `<role>.tf`, which says who may assume it; what it may do is in `<role>_<concern>_permissions.tf`, one file per concern (the bootstrap's roles keep a single `<role>_permissions.tf`).
- **No value without a name:** every size, port, period, count and range a stack uses is a constant in its `constants.tf`, grouped by what it is for, with a comment only where the name does not say it all. The names that cross stacks (the machine's tag, the buckets' prefixes, the paths in Parameter Store, the release document) come from `modules/names`, which each `constants.tf` loads; the workflows and the bootstrap's scripts repeat the few they need and point back to it.
- **The machine's scripts** share `lib/machine.sh`: its folders, the database's names, the API's port, the dumps' names, and the way in to compose and to Parameter Store. Each script keeps its own waits and sizes as named constants at its top.
- **Tags:** every resource carries `Project`, `ManagedBy` and `Stack`, so the console tells which folder to change it in.
- **The machine files:** a file at `deploy/aws/opt/archeion/bin/release.sh` is `/opt/archeion/bin/release.sh` on the machine. The `Infra` workflow packs `deploy/aws` into one bundle, with one mode per folder (`FOLDER_MODES` in `.github/scripts/infra/machine-files.sh`; a new folder needs its mode there first), and publishes it to the machine bucket. A new machine fetches it at its boot; the running one through the `archeion-machine-update` document, which puts it into effect without replacing anything. Terraform writes only `boot.env` and the fetching script, so the machine is replaced only when its own definition changes, and the data disk carries the database over.

## The stacks

Each stack keeps its state in the bucket the bootstrap creates, and reads what it needs from the stacks before it.

| Stack       | What it holds                                                                                                                      | Applied by            |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `bootstrap` | The state bucket, GitHub's OIDC provider, the roles the workflows assume, the ceiling of every project role and the monthly budget | Hand, from a terminal |
| `base`      | The network, the roles, the image registry, the buckets (site, files, backups, machine files), the address and the log groups      | The `Infra` workflow  |
| `edge`      | How the browser reaches the app: its address, the origin secret, the files' CORS and what the Deploy workflow reads                | The `Infra` workflow  |
| `compute`   | The API machine, its data disk, its alarms and its settings in Parameter Store                                                     | The `Infra` workflow  |

The order is `base`, `edge`, `compute`. The bootstrap stays out of the workflows on purpose: it holds the roles they assume, so no job can widen its own permissions.

CloudFront is parked: the account still has to be verified before it may create a distribution. Until then Caddy, on the machine, is the front door. When CloudFront comes back, it goes in front of Caddy, with a domain of its own so the path to the machine is HTTPS as well.

## Changing the infrastructure

1. Open a pull request. The Infra files check (`check-infra-files.yml`) checks the formatting, validates every stack, runs `terraform test` on the names module (which also checks that the workflows, the scripts and the API repeat its names exactly), runs tflint and Checkov's policies, and checks every shell script with shellcheck, the machine's compose file with `docker compose config` and its Caddyfile with `caddy validate`.
2. Merge it. The `Infra` workflow starts by itself when the merge touches `infra/`, `deploy/aws/` or its own scripts (or by hand, from the Actions tab). Its `Plan` job plans `base`, `edge` and `compute` in that order and checks whether the machine files changed, with a read-only role that only a job running from `main` may assume; the run's page shows the result. A stack after one with changes is planned again once those exist.
3. If anything would change, the `Apply` job waits for an approval in the `infra` environment, then applies the stacks in order, publishes the machine files before `compute`, and puts them into effect on the running machine. It refuses a plan that differs from the one approved. Both jobs assume their roles through OIDC: no AWS key is stored anywhere.

The read-only role reads everything but the uploaded files, the backups and the bootstrap's state; its ARN is the `AWS_PLAN_ROLE_ARN` repository secret. The apply role's is the `infra` environment's `AWS_ROLE_ARN`; in EC2 it reads anything but changes only what carries the `Project` tag every stack puts on its resources, and launches machines from Amazon's images only.

The bootstrap, with a logged-in AWS profile, through its script. It reads the account id from the credentials, so the id never lands in the repository:

```powershell
$env:AWS_PROFILE = "archeion-tf"
powershell -NoProfile -ExecutionPolicy Bypass -File infra/bootstrap/apply.ps1   # or infra/bootstrap/apply.sh
```

## Releasing

Publishing a release with a `v*` tag runs the `Deploy` workflow, with no approval: only an admin can create those tags.

1. **Image and web, side by side:** the API image is built on an ARM runner and pushed to ECR under the tag (tags are immutable), and the web app of the same tag is built and synced to the web bucket, where nothing serves it.
2. **Release:** Session Manager runs the `archeion-release` document on the machine, which runs `/opt/archeion/bin/release.sh <tag>` and nothing else: the Deploy role can send no other command. It writes the settings, pulls the image, runs the migrations and moves the API to the new image; if the new API does not answer its health check with its version, the previous one comes back. Then the version is recorded in Parameter Store, the site is copied from the web bucket for Caddy, and the worker follows.
3. **Provenance:** the image's signed build attestation is attached to the release's page as `archeion-api.intoto.jsonl`, and checked with `gh attestation verify` before the machine runs the image.
4. **Smoke test:** from outside, as a visitor reaches it, the page loads and the API answers with the new version.

The workflows' logs are public, so nothing is printed that is not meant to be read: Terraform's output goes to a file and only a summary of the plan reaches the log (resource addresses and the names of the attributes that change, never their values), the AWS credentials live in a file rather than in the environment every step lists, the site's settings and the registry's address stay in the scripts' own variables, and the machine echoes only its own progress lines. Everything sensitive is masked as well, for a tool that prints it anyway.

## The machine

- **Front door:** [Caddy](../deploy/aws/opt/archeion/caddy/Caddyfile) answers on ports 80 and 443, the only ones open, at `https://<the fixed address>`. The machine may only reach out over HTTPS. Let's Encrypt certifies the address itself with six-day certificates, which Caddy renews on its own and keeps on the data disk. It serves the site with the same security headers as `apps/web/src/securityHeaders.ts` (its test compares them), and passes `/api` to the API with the origin secret and the visitor's address.
- **Containers:** [`compose.yaml`](../deploy/aws/opt/archeion/compose.yaml) runs Postgres, the API, the worker and Caddy from `/opt/archeion`. A release is that file with a new image tag: `release.sh` writes the tag to `.env` and runs `docker compose up`. No container gains a privilege after it starts, each keeps only the Linux capabilities it needs (none, for the API and the worker, which run as a user of their own on a read-only file system), and they sit on two networks: Caddy and the API on one, the API, the worker and Postgres on the other.
- **Database access:** over the network, Postgres lets in only the app's and the migrations' roles, only into the app's database, and only from its own network. The app's role reads and writes rows and nothing more; the migrations' role owns the schema. The superuser logs in only from inside the container, for the backups.
- **Boot:** cloud-init writes `/opt/archeion/boot.env`, which holds only what Terraform knows (buckets, addresses, the registry), and the fetching script, which unpacks the machine files the `Infra` workflow published last. Then `boot.sh` installs Docker and Compose (pinned by checksum), mounts the data disk, starts Postgres and runs the live release.
- **Updates in place:** `update.sh` puts newly fetched machine files into effect: the services, the settings, the containers whose definition changed, and a reload of Caddy and of Postgres' access rules, with the live release kept running. It holds the release's lock, so a release and an update never run together.
- **Data:** Postgres, Caddy's certificates and the machine's passwords live on their own disk, mounted at `/data`. A new machine picks it up as the last one left it, and Docker does not start without it mounted, so Postgres never starts an empty database on the system disk.
- **Settings:** `settings.sh` writes them before each release, from the passwords drawn on the disk's first machine and from Parameter Store (`/archeion/api/*`): the origin secret Caddy sends the API and the emails' sender. The assistant's key on the Claude API is optional: a SecureString set by hand at `/archeion/api/anthropic-api-key`, never in the repository; without it the assistant says it is off, and with it the API spends at most `AI_BUDGET_PER_DAY` (`apps/api/src/constants/ai.ts`) for all accounts together. Changing one there takes effect with the next release. Nothing secret goes through Terraform's user data, GitHub or the image.
- **Emails:** through SES's API with the app role, so there is no mail password. The sender must be an identity verified in SES, written to `/archeion/api/email-from` as `Archeion <address>`. While the account is in SES's sandbox, the emails reach verified addresses only.
- **Getting in:** Session Manager, from the console or `aws ssm start-session`. There is no SSH, and no web panel over Docker: `docker compose ps` and `docker compose logs` in `/opt/archeion` show the containers.
- **AWS credentials:** no container reaches the instance metadata service, and so the machine's role: `guard-metadata.sh` drops their packets to it before Docker starts. The API and the worker get the app role instead, which may only use the files' bucket and send email. `app-credentials.sh` assumes it before Docker starts, a reboot's included, and every 10 minutes, and leaves its credentials in memory, under `/run`, readable only by root and by a group that no user of the machine is in and only those two containers are given. Their AWS SDK reads them from there; they never go through an environment variable, a log or the disk. The machine's own role, for the releases, the settings, the site and the backups, stays with the machine's scripts.
- **Logs:** the API and the worker write to the `/archeion/api` and `/archeion/worker` log groups in CloudWatch. A release's own output is in `/var/log/archeion-release.log`.
- **Backups:** a `pg_dump` every night at 3 in Brasília, kept for two weeks in the backups bucket, versioned and under an object lock, so not even the machine can write over or delete one before then. `systemctl start archeion-backup` takes one now, and `/opt/archeion/bin/restore.sh` proves the newest one restores: it loads it into a database of its own, `archeion_restore`, lists the rows per table beside the live database's and drops it. A timer runs that test every Sunday morning, and a failure sends a notice like the backup's.
- **Security updates:** every morning at 4:30 in Brasília, after the backup, `os-updates.sh` installs the security updates of Amazon Linux's newest release, and reboots only when the kernel or a core library changed. Docker brings the containers back after the app credentials are drawn. It holds the release's lock, so it never runs during a release or an update.
- **Alarms:** a failed system check moves the machine to another host; a failed instance check reboots it. Both tell the `archeion-alarms` topic when they fire and when they clear, and so does the machine when its backup, its security updates or its restore test fail (`notify-failure.sh`, from their `OnFailure=`). Every notice links to its page in the [runbooks](../docs/runbooks/README.md), which also hold the recovery targets (RPO 24 hours, RTO under an hour) and the rare tasks: restoring a backup, rolling back, rotating the origin secret.
- **Service levels:** the API writes a metrics line per request in CloudWatch's embedded metric format (`requestMetrics.ts`), per route and for the API as a whole. Two alarms watch the whole: server errors burning the month's 0.5% budget 14.4 times too fast over an hour, and a p95 above 500 ms for 15 minutes. `disk-metrics.sh` sends how full both disks are every five minutes, with an alarm at 80%. The `archeion` dashboard shows all of it, and the `Uptime` workflow loads the page and the health from outside AWS every 30 minutes, from the `APP_ORIGIN` secret.
- **Drift:** every morning the `Drift` workflow makes the Infra workflow's plan with the read-only role, and opens an issue if the account no longer matches the code. The notices reach whoever subscribed to the topic in the SNS console, by hand, so no address lives in the repository; a new subscription waits for its confirmation link.
