#!/usr/bin/env bash
# Run the test suite without the host toolchain's bootstrap chatter.
#
# On this machine `node` is provided by an environment manager (Hermit) that
# prints ~20 lines of setup logging to stderr every time it provisions a shell.
# That noise buries real failures. This wrapper keeps node's own output and
# filters out only the known bootstrap lines, so a genuine error still shows.
#
# Usage:  npm test            (recommended)
#         bash scripts/test.sh
#         bash scripts/test.sh test/ui.test.js   # a subset
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

BOOTSTRAP_NOISE='^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2} - (Starting node setup|Creating directory|Changing to directory|Hermit binary|setting hermit cache|Updated PATH|Checking for hermit|Hermit environment|Activating hermit|Installing Node|Verifying installation|hermit:|node:|npx:|Checking for GOOSE_NPM|GOOSE_NPM_|Executing)'

stderr_file=$(mktemp)
trap 'rm -f "$stderr_file"' EXIT

if [ "$#" -gt 0 ]; then
  node --test "$@" 2>"$stderr_file"
else
  node --test test/*.test.js 2>"$stderr_file"
fi
status=$?

# Replay stderr minus the environment bootstrap banner.
grep -vE "$BOOTSTRAP_NOISE" "$stderr_file" >&2 || true

exit "$status"
