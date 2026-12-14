#!/bin/bash
# Applies the bootstrap stack, the one no workflow may apply, from a shell logged in to the account (CloudShell, or a
# computer with AWS_PROFILE set): `infra/bootstrap/apply.sh`.
#
# The account id names the state bucket, so it is read from the credentials here and never written to the repository.
# Terraform shows the plan and waits for a yes.
set -euo pipefail

stack_dir=$(dirname "$0")
account=$(aws sts get-caller-identity --query Account --output text)

terraform -chdir="$stack_dir" init -input=false -backend-config="bucket=archeion-tfstate-$account"
terraform -chdir="$stack_dir" apply
