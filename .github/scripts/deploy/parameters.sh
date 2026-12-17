#!/bin/bash
# What the Deploy workflow reads from Parameter Store, under the names the edge stack gives them (infra/edge/parameters.tf).
# Sourced by the scripts beside it.

# `read_web_parameter bucket my_variable`: into a variable rather than the job's environment, which every later step
# lists in the public log, and masked in case a tool prints it.
read_web_parameter() {
	local value
	value=$(aws ssm get-parameter --name "$WEB_PARAMETERS/$1" --query Parameter.Value --output text)
	echo "::add-mask::$value"
	printf -v "$2" '%s' "$value"
}
