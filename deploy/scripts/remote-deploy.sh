#!/usr/bin/env bash
# Rolls the built images onto the EC2 box. Invoked by the `deploy` job in
# .github/workflows/deploy.yml, which runs on a self-hosted GitHub Actions runner
# INSTALLED ON THIS BOX (as the `deploy` user). No SSH, no SSM, no AWS creds — the
# runner's user already holds the GHCR login in ~/.docker/config.json.
#
# Arg 1: image tag to roll out (the 12-char git SHA CI built), defaults to latest.
#
# The caller does `git reset --hard <sha>` before running this, so edits here
# take effect on the very deploy that ships them. Also usable by hand for a
# rollback: `bash deploy/scripts/remote-deploy.sh <old-sha>`.
set -euo pipefail

IMG_TAG="${1:-latest}"
RELAY_DIR="/home/deploy/relay"
COMPOSE_FILE="deploy/docker-compose.prod.yml"
ENV_FILE="${RELAY_DIR}/.env"

cd "$RELAY_DIR"

export IMG_TAG
compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }

compose pull
compose up -d --remove-orphans

# Reclaim disk from images older than a week (root disk is only 20 GB).
docker image prune -f --filter "until=168h"

echo "== deployed IMG_TAG=${IMG_TAG} at $(date -Iseconds) =="
