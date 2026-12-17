#!/bin/bash
# Checks every Terraform stack, without the backend and so without an AWS account: `check-stacks.sh format|validate|lint`.
set -euo pipefail

readonly INFRA_DIR=infra
readonly STACKS=(bootstrap base edge compute)
# Absolute, since tflint reads it from inside each stack.
TFLINT_CONFIG="$PWD/$INFRA_DIR/.tflint.hcl"
readonly TFLINT_CONFIG

main() {
	case "${1:-}" in
		format) format ;;
		validate) validate ;;
		lint) lint ;;
		*)
			echo "usage: check-stacks.sh format|validate|lint" >&2
			exit 2
			;;
	esac
}

format() {
	terraform fmt -check -recursive -diff "$INFRA_DIR"
}

validate() {
	for stack in "${STACKS[@]}"; do
		terraform -chdir="$INFRA_DIR/$stack" init -backend=false -input=false
		terraform -chdir="$INFRA_DIR/$stack" validate
	done
}

lint() {
	cd "$INFRA_DIR"
	tflint --init --config "$TFLINT_CONFIG"
	tflint --recursive --config "$TFLINT_CONFIG"
}

main "$@"
