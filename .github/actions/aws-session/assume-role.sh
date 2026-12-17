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

main() {
	local token credentials key secret session account

	token=$(github_token)
	mask "$token"
	credentials=$(assume_role "$token")
	read -r key secret session <<< "$credentials"
	mask "$key" "$secret" "$session"
	account=$(AWS_ACCESS_KEY_ID=$key AWS_SECRET_ACCESS_KEY=$secret AWS_SESSION_TOKEN=$session account_id)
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
	curl -fsS -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
		"$ACTIONS_ID_TOKEN_REQUEST_URL&audience=$TOKEN_AUDIENCE" | jq -r .value
}

assume_role() {
	aws sts assume-role-with-web-identity --region "$REGION" --role-arn "$ROLE_ARN" \
		--role-session-name "$SESSION_NAME" --web-identity-token "$1" --duration-seconds "$SESSION_SECONDS" \
		--query 'Credentials.[AccessKeyId, SecretAccessKey, SessionToken]' --output text
}

write_credentials() {
	(
		umask 077
		printf '[%s]\naws_access_key_id = %s\naws_secret_access_key = %s\naws_session_token = %s\n' \
			"$PROFILE" "$1" "$2" "$3" > "$CREDENTIALS_FILE"
	)
}

account_id() {
	aws sts get-caller-identity --region "$REGION" --query Account --output text
}

mask() {
	local value
	for value in "$@"; do
		echo "::add-mask::$value"
	done
}

main "$@"
