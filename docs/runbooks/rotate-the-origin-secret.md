# Rotate the origin secret

Caddy sends the origin secret to the API with every request, so the API only answers what came through Caddy. Rotate it if it may have leaked: printed in a log, pasted somewhere, or seen on a machine that is no longer trusted.

## Steps

1. Draw a new one with Terraform, from a terminal with the Terraform profile:

   ```sh
   account=$(aws sts get-caller-identity --query Account --output text)
   terraform -chdir=infra/edge init -backend-config="bucket=archeion-tfstate-$account"
   terraform -chdir=infra/edge apply -replace=random_password.origin_secret
   ```

2. Put the live release on the machine again: `settings.sh` writes the new secret for Caddy and the API together, and Compose recreates both. With the live version from `/api/health`, run `/opt/archeion/bin/release.sh <version>` from a [shell on the machine](README.md#getting-a-shell-on-the-machine).
3. Check that the site loads and `/api/health` answers.

Until step 2, Caddy and the API keep the old secret together, so nothing breaks in between.
