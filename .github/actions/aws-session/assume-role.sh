#!/bin/bash
# Trades the job's GitHub OIDC token for an hour of credentials of $ROLE_ARN, for the steps after it. The credentials go
# in a file of the job's own, so no step lists them in its environment; masked as well, with the account id, which
# ARNs and ECR's address carry, in case a tool prints one.
set -euo pipefail

readonly TOKEN_AUDIENCE=sts.amazonaws.com
readonly SESSION_NAME=GitHubActions
readonly SESSION_SECONDS=3600
readonly PROFILE=github-actions
readonly CREDENTIALS_FILE="$RUNNER_TEMP/aws-credentials"
readonly CREDENTIALS_FORMAT='[%s]\naws_access_key_id = %s\naws_secret_access_key = %s\naws_session_token = %s\n'
readonly CREDENTIALS_QUERY='Credentials.[AccessKeyId, SecretAccessKey, SessionToken]'

main() {
	local token credentials key secret session account
	local session_environment

	token=$(github_token)
	mask "$token"
	credentials=$(assume_role "$token")
	read -r key secret session <<< "$credentials"
	mask "$key" "$secret" "$session"
	session_environment=(AWS_ACCESS_KEY_ID="$key" AWS_SECRET_ACCESS_KEY="$secret" AWS_SESSION_TOKEN="$session")
	local account_query=(--region "$REGION" --query Account --output text)
	account=$(env "${session_environment[@]}" aws sts get-caller-identity "${account_query[@]}")
	mask "$account"

	write_credentials "$key" "$secret" "$session"
	{
		echo "AWS_REGION=$REGION"
		echo "AWS_DEFAULT_REGION=$REGION"
		echo "AWS_SHARED_CREDENTIALS_FILE=$CREDENTIALS_FILE"
		echo "AWS_PROFILE=$PROFILE"
	} >> "$GITHUB_ENV"
	echo "Assumed the role for $SESSION_SECONDS seconds"
}

github_token() {
	local authorization="Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN"
	local token_url="$ACTIONS_ID_TOKEN_REQUEST_URL&audience=$TOKEN_AUDIENCE"
	local response
	response=$(curl -fsS -H "$authorization" "$token_url")

	jq -r .value <<< "$response"
}

assume_role() {
	local web_identity_token=$1
	local role=(--role-arn "$ROLE_ARN" --role-session-name "$SESSION_NAME")
	local session=(--web-identity-token "$web_identity_token" --duration-seconds "$SESSION_SECONDS")
	local output=(--query "$CREDENTIALS_QUERY" --output text)

	aws sts assume-role-with-web-identity --region "$REGION" "${role[@]}" "${session[@]}" "${output[@]}"
}

write_credentials() {
	(
		umask 077
		# shellcheck disable=SC2059 # the format is a constant of this script
		printf "$CREDENTIALS_FORMAT" "$PROFILE" "$1" "$2" "$3" > "$CREDENTIALS_FILE"
	)
}

mask() {
	local value
	for value in "$@"; do
		echo "::add-mask::$value"
	done
}

main "$@"
