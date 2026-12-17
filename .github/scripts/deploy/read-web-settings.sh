#!/bin/bash
# Reads where the site goes from Parameter Store into the job's environment as WEB_BUCKET and FILES_ORIGIN. Masked
# first: every later step lists the environment in this public log.
set -euo pipefail

main() {
	local bucket files_origin
	bucket=$(read_parameter bucket)
	files_origin=$(read_parameter files-origin)

	echo "::add-mask::$bucket"
	echo "::add-mask::$files_origin"
	{
		echo "WEB_BUCKET=$bucket"
		echo "FILES_ORIGIN=$files_origin"
	} >> "$GITHUB_ENV"
}

read_parameter() {
	aws ssm get-parameter --name "$WEB_PARAMETERS/$1" --query Parameter.Value --output text
}

main "$@"
