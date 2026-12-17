#!/bin/bash
# Every shell script in the repository, the ones a new folder adds included.
set -euo pipefail

main() {
	local scripts
	mapfile -t scripts < <(git ls-files '*.sh')
	shellcheck --external-sources "${scripts[@]}"
}

main "$@"
