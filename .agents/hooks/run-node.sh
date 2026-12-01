#!/usr/bin/env bash
set -euo pipefail

export PATH="/home/samarrokhi/.nvm/versions/node/v24.22.0/bin:/home/samarrokhi/.local/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  for candidate in "$HOME"/.nvm/versions/node/*/bin; do
    if [ -x "$candidate/node" ]; then
      export PATH="$candidate:$PATH"
      break
    fi
  done
fi

exec node "$@"
