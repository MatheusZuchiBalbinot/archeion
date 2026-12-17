#!/bin/bash
# Copies the built site to the web bucket, from where the machine takes it at the release. The hashed assets go first
# and are never deleted, so a page opened before the release still finds its chunks.
set -euo pipefail

readonly SITE_DIR=apps/web/dist

main() {
	aws s3 sync "$SITE_DIR/assets" "s3://$WEB_BUCKET/assets" --only-show-errors
	aws s3 sync "$SITE_DIR" "s3://$WEB_BUCKET" --exclude 'assets/*' --delete --only-show-errors
}

main "$@"
