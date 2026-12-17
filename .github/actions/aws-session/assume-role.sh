#!/bin/bash
# Trades the job's GitHub OIDC token for an hour of credentials of $ROLE_ARN and hands them to the steps after it.
# Every value is masked before anything could print it, the account id included, which ARNs and ECR's address carry.
set -euo pipefail

readonly TOKEN_AUDIENCE=sts.amazonaws.com
readonly SESSION_NAME=GitHubActions
readonly SESSION_SECONDS=3600

main() {
	local token credentials key secret session account

	token=$(github_token)
	mask "$token"
	credentials=$(assume_role "$token")
	read -r key secret session <<< "$credentials"
	mask "$key" "$secret" "$session"
	account=$(AWS_ACCESS_KEY_ID=$key AWS_SECRET_ACCESS_KEY=$secret AWS_SESSION_TOKEN=$session account_id)
	mask "$account"

	{
		echo "AWS_REGION=$REGION"
		echo "AWS_DEFAULT_REGION=$REGION"
		echo "AWS_ACCESS_KEY_ID=$key"
		echo "AWS_SECRET_ACCESS_KEY=$secret"
		echo "AWS_SESSION_TOKEN=$session"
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

account_id() {
	aws sts get-caller-identity --region "$REGION" --query Account --output text
}

mask() {
	for value in "$@"; do
		echo "::add-mask::$value"
	done
}

main "$@"
