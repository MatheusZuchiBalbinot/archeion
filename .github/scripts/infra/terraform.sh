#!/bin/bash
# Terraform for the Infra workflow, whose log is public: `terraform.sh init|plan|apply`, in $STACK_DIR. Terraform's own
# output names resources by their ids and prints their values, the machine's user data among them, so it stays in a
# file. The log gets a summary of the plan, the result of the apply and, on a failure, the error's headline.
set -euo pipefail

readonly PLAN_FILE=tfplan
# The plan job's role only reads, so it plans without taking the state's lock.
readonly LOCK=${TERRAFORM_LOCK:-true}
readonly OUTPUT="${RUNNER_TEMP:-/tmp}/terraform.log"
PLAN_SUMMARY="$(dirname "$0")/plan-summary.jq"
readonly PLAN_SUMMARY

main() {
	case "${1:-}" in
		init) init ;;
		plan) plan ;;
		apply) apply ;;
		*)
			echo "usage: terraform.sh init|plan|apply" >&2
			exit 2
			;;
	esac
}

# The account id completes the state bucket's name.
init() {
	local account
	account=$(aws sts get-caller-identity --query Account --output text)
	echo "::add-mask::$account"

	run_quietly init -input=false -backend-config="bucket=$STATE_BUCKET_PREFIX-$account"
	echo "Initialized $STACK_DIR"
}

plan() {
	run_quietly plan -input=false -lock="$LOCK" -out="$PLAN_FILE"
	terraform -chdir="$STACK_DIR" show -json "$PLAN_FILE" | jq -r -f "$PLAN_SUMMARY"
}

apply() {
	run_quietly apply -input=false "$PLAN_FILE"
	grep -E '^Apply complete!' "$OUTPUT"
}

run_quietly() {
	if terraform -chdir="$STACK_DIR" "$@" -no-color > "$OUTPUT" 2>&1; then
		return
	fi
	print_errors >&2
	exit 1
}

# Each error's first line and the resource it comes from, without the detail Terraform adds below them.
print_errors() {
	local error_line='s/^│? ?(Error: .*)$/\1/p'
	local resource_line='s/^│? +(with [^,]+),$/  \1/p'
	local errors
	errors=$(sed -nE "$error_line; $resource_line" "$OUTPUT")

	if [ -z "$errors" ]; then
		echo "terraform failed"
		return
	fi
	echo "$errors"
}

main "$@"
