#!/usr/bin/env bash
# Run this on the STATELESS instance (which has internet).
# Pulls the postgres + redis images, exports them to tar files, prints the
# next-step SCP command so the operator can ship them to the stateful instance
# (which has no internet by design).
#
# Re-run whenever you bump image versions in docker-compose.stateful.yml.

set -euo pipefail

OUT_DIR="${OUT_DIR:-/tmp/why-images}"
mkdir -p "$OUT_DIR"

# Keep these two in sync with docker-compose.stateful.yml.
POSTGRES_IMAGE="pgvector/pgvector:pg15"
REDIS_IMAGE="redis:7-alpine"

echo "[1/3] Pulling images ..."
docker pull "$POSTGRES_IMAGE"
docker pull "$REDIS_IMAGE"

echo "[2/3] Saving to tarballs in $OUT_DIR ..."
docker save -o "$OUT_DIR/postgres.tar" "$POSTGRES_IMAGE"
docker save -o "$OUT_DIR/redis.tar"    "$REDIS_IMAGE"
ls -lh "$OUT_DIR"/*.tar

echo
echo "[3/3] Ship to the stateful instance:"
echo
echo "  scp $OUT_DIR/postgres.tar $OUT_DIR/redis.tar \\"
echo "      ec2-user@<stateful-private-ip>:/tmp/"
echo
echo "Then on the stateful instance:"
echo "  docker load -i /tmp/postgres.tar"
echo "  docker load -i /tmp/redis.tar"
echo "  rm /tmp/postgres.tar /tmp/redis.tar"
echo "  cd /opt/why && docker compose -f docker-compose.stateful.yml up -d"
