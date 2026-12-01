#!/bin/sh
set -eu

if [ "${CAMPIQ_SKIP_SEED:-false}" != "true" ]; then
  node /app/scripts/seed.cjs
fi

exec node /app/server.js
