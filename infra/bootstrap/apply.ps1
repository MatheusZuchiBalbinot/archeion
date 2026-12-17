# Applies the bootstrap stack, the one no workflow may apply, from a computer logged in to the account:
#
#   $env:AWS_PROFILE = "archeion-tf"
#   powershell -NoProfile -ExecutionPolicy Bypass -File infra/bootstrap/apply.ps1
#
# The account id names the state bucket, so it is read from the credentials here and never written to the repository.
# Terraform shows the plan and waits for a yes.
$ErrorActionPreference = 'Stop'

# The state bucket's name before the account id (infra/modules/names).
$StateBucketPrefix = 'archeion-tfstate'

$account = aws sts get-caller-identity --query Account --output text
if ($LASTEXITCODE -ne 0) {
	throw 'No AWS credentials: run "aws login --profile archeion" and try again.'
}

terraform "-chdir=$PSScriptRoot" init -input=false "-backend-config=bucket=$StateBucketPrefix-$account"
if ($LASTEXITCODE -ne 0) {
	throw 'terraform init failed.'
}

terraform "-chdir=$PSScriptRoot" apply
