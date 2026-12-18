#!/bin/bash
# What the Deploy workflow reads from Parameter Store, as infra/edge/site_parameters.tf names it.
# Sourced by the scripts beside it.

# `read_web_parameter bucket my_variable`: into a variable rather than the job's environment, which every later step
# lists in the public log, and masked in case a tool prints it.
read_web_parameter() {
	local name="$WEB_PARAMETERS/$1"
	local target_variable=$2
	local value
	value=$(aws ssm get-parameter --name "$name" --query Parameter.Value --output text)

	echo "::add-mask::$value"
	printf -v "$target_variable" '%s' "$value"
}
