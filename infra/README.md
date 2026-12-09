# Infrastructure

Everything Archeion runs on in AWS (`us-east-2`), as Terraform. The scripts that run on the machine itself are in [`deploy/aws`](../deploy/aws).

## The stacks

Each stack keeps its state in the bucket the bootstrap creates, and reads what it needs from the stacks before it.

| Stack       | What it holds                                                                                                                 | Applied by            |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `bootstrap` | The state bucket, GitHub's OIDC provider, the roles the workflows assume and the ceiling of every project role                | Hand, from a terminal |
| `base`      | The network, the machine's role, the image registry, the buckets (site, files, backups), the fixed address and the log groups | The `Infra` workflow  |
| `edge`      | CloudFront in front of the site and the API, its security headers, and the origin secret                                      | The `Infra` workflow  |
| `compute`   | The API machine, its data disk and its alarms                                                                                 | The `Infra` workflow  |

The order is `base`, `edge`, `compute`. The bootstrap stays out of the workflows on purpose: it holds the roles they assume, so no job can widen its own permissions.

## Changing the infrastructure

1. Open a pull request. CI checks the formatting, validates every stack and runs tflint.
2. Once it is merged, run the `Infra` workflow for the stack, first with `apply` off to read the plan.
3. The `infra` environment waits for an approval, then the job assumes its role through OIDC. No AWS key is stored anywhere.

The bootstrap, from `infra/bootstrap` with a logged-in AWS profile:

```sh
terraform init -backend-config="bucket=archeion-tfstate-<account id>"
terraform apply
```

## Releasing

Publishing a release with a `v*` tag runs the `Deploy` workflow, with no approval: only an admin can create those tags.

1. **Image:** the API image is built on an ARM runner and pushed to ECR under the tag. Tags are immutable.
2. **Release:** Session Manager runs `deploy/aws/release-api.sh` on the machine. It pulls the image, runs the migrations and swaps the API container; if the new API does not answer its health check with its version, the previous one comes back. Then the worker moves to the new image, and the version is recorded in Parameter Store.
3. **Web:** the web app of the same tag is built and synced to the site's bucket, and CloudFront's cache is cleared.

The workflow's logs are public, so the account id and the machine's output stay out of them.

## The machine

- **Boot:** cloud-init writes the scripts from `deploy/aws` and `/opt/archeion/boot.env`, which holds only what Terraform knows (buckets, addresses, the registry). Then `boot.sh` mounts the data disk, starts Postgres and runs the live release.
- **Data:** Postgres and the machine's secrets live on their own disk, mounted at `/data`. A new machine picks it up as the last one left it.
- **Secrets:** the database passwords are drawn on the machine the first time and never leave `/data`. The origin secret comes from Parameter Store. Nothing secret goes through Terraform's user data, GitHub or the image.
- **Getting in:** Session Manager, from the console or `aws ssm start-session`. There is no SSH.
- **Logs:** the API and the worker write to the `/archeion/api` and `/archeion/worker` log groups in CloudWatch. A release's own output is in `/var/log/archeion-release.log`.
- **Backups:** a `pg_dump` every night at 3 in Brasília, kept for two weeks in the backups bucket.
- **Alarms:** a failed system check moves the machine to another host; a failed instance check reboots it.
