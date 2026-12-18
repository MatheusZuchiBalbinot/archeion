#!/bin/bash
# The Infra workflow's two jobs, over the stacks in order and the machine files.
#
#   pipeline.sh plan    with the read-only role, before any approval: what each would change, in the run's summary
#   pipeline.sh apply   once approved: the same changes, in order, refusing any plan that differs from the approved one
#
# A stack after one with changes may only plan against those changes once they exist: the plan job says so, and the
# apply job plans it again after them.
set -euo pipefail

SCRIPTS="$(dirname "$0")"
readonly SCRIPTS
readonly STACKS_BEFORE_THE_MACHINE=(base edge)
readonly MACHINE_STACK=compute
readonly NO_CHANGES="No changes."
readonly PLANNED_LATER="Planned once the changes above exist."
readonly PLAN_DIR="${RUNNER_TEMP:-/tmp}/plans"
readonly PUBLISHED_MARK="$PLAN_DIR/machine-files.published"
# A plan that creates or replaces the machine: the new one fetches the machine files at its boot.
readonly MACHINE_REPLACED='^(create|replace) aws_instance\.'
readonly FENCE=$'\x60\x60\x60'

# Set once a stack applies changes: the stacks after it plan against them.
has_applied_changes=false

main() {
	rm -rf "$PLAN_DIR"
	mkdir -p "$PLAN_DIR"
	case "${1:-}" in
		plan) plan ;;
		apply) apply ;;
		*)
			echo "usage: pipeline.sh plan|apply" >&2
			exit 2
			;;
	esac
}

plan() {
	local stack summary built published
	local has_changes=false

	for stack in "${STACKS_BEFORE_THE_MACHINE[@]}" "$MACHINE_STACK"; do
		summary=$(plan_ahead "$stack" "$has_changes")
		report "$stack" "$summary"
		if [ "$summary" != "$NO_CHANGES" ]; then
			has_changes=true
		fi
		echo "$stack=$(digest "$summary")" >> "$GITHUB_OUTPUT"
	done

	built=$("$SCRIPTS/machine-files.sh" build)
	published=$("$SCRIPTS/machine-files.sh" published)
	if [ "$built" = "$published" ]; then
		report "machine files" "$NO_CHANGES"
	else
		has_changes=true
		report "machine files" "Publish ${built:0:12} and put it into effect (now ${published:0:12})."
	fi
	echo "machine-files=$built" >> "$GITHUB_OUTPUT"
	echo "has-changes=$has_changes" >> "$GITHUB_OUTPUT"
}

# `plan_ahead <stack> <whether a stack before it has changes>`: a stack that fails to plan after changes is planned
# again by the apply job, once they exist.
plan_ahead() {
	local stack=$1 is_after_changes=$2
	local status=0

	TERRAFORM_LOCK=false plan_stack "$stack" || status=$?
	if [ "$status" = 0 ]; then
		return
	fi
	if [ "$is_after_changes" != true ]; then
		exit "$status"
	fi
	echo "$PLANNED_LATER"
}

apply() {
	local stack

	for stack in "${STACKS_BEFORE_THE_MACHINE[@]}"; do
		apply_stack "$stack"
	done
	publish_machine_files
	apply_stack "$MACHINE_STACK"
	update_the_machine
}

apply_stack() {
	local stack=$1
	local summary
	summary=$(plan_stack "$stack")

	report "$stack" "$summary"
	if [ "$has_applied_changes" = false ]; then
		require_approved "$stack" "$summary"
	fi
	if [ "$summary" = "$NO_CHANGES" ]; then
		return
	fi
	STACK_DIR="infra/$stack" "$SCRIPTS/terraform.sh" apply
	cp "$PLAN_DIR/$stack.txt" "$PLAN_DIR/$stack.applied"
	has_applied_changes=true
}

plan_stack() {
	local stack=$1

	STACK_DIR="infra/$stack" "$SCRIPTS/terraform.sh" init > /dev/null || return
	STACK_DIR="infra/$stack" "$SCRIPTS/terraform.sh" plan | tee "$PLAN_DIR/$stack.txt"
}

require_approved() {
	local stack=$1 summary=$2
	local approved_variable="APPROVED_${stack^^}"
	local approved=${!approved_variable:-}

	if [ "$approved" = "$(digest "$summary")" ]; then
		return
	fi
	echo "The plan of $stack is not the one approved: run the workflow again to review it." >&2
	exit 1
}

publish_machine_files() {
	local built published
	built=$("$SCRIPTS/machine-files.sh" build)
	published=$("$SCRIPTS/machine-files.sh" published)

	if [ "$built" != "$APPROVED_MACHINE_FILES" ]; then
		echo "The machine files are not the ones approved: run the workflow again to review them." >&2
		exit 1
	fi
	if [ "$built" = "$published" ]; then
		report "machine files" "$NO_CHANGES"
		return
	fi
	"$SCRIPTS/machine-files.sh" publish
	touch "$PUBLISHED_MARK"
}

update_the_machine() {
	local applied="$PLAN_DIR/$MACHINE_STACK.applied"

	if [ ! -f "$PUBLISHED_MARK" ]; then
		return
	fi
	if [ -f "$applied" ] && grep -qE "$MACHINE_REPLACED" "$applied"; then
		echo "The new machine fetched the machine files at its boot."
		return
	fi
	echo "== putting the machine files into effect"
	"$SCRIPTS/machine-files.sh" update
}

# What the run's page shows: addresses, actions and attribute names, never a value.
report() {
	local heading=$1 summary=$2
	local section_format='### %s\n\n%s\n%s\n%s\n\n'

	# shellcheck disable=SC2059 # the format is a constant of this function
	printf "$section_format" "$heading" "$FENCE" "$summary" "$FENCE" >> "$GITHUB_STEP_SUMMARY"
}

digest() {
	sha256sum <<< "$1" | cut -d ' ' -f 1
}

main "$@"
