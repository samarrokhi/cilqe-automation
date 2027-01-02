#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.local/bin:$HOME/go/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  for candidate in "$HOME"/.nvm/versions/node/*/bin; do
    if [ -x "$candidate/node" ]; then
      export PATH="$candidate:$PATH"
      break
    fi
  done
fi

if ! command -v node >/dev/null 2>&1 && [ -x "/home/samarrokhi/.nvm/versions/node/v24.22.0/bin/node" ]; then
  export PATH="/home/samarrokhi/.nvm/versions/node/v24.22.0/bin:$PATH"
fi

exec node "$@"
