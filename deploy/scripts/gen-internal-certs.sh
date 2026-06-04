#!/usr/bin/env bash
# Generates self-signed TLS certs for the stateful instance's postgres + redis.
# Run once at bootstrap, then again every ~10 years (cert validity).
#
# Run as root on the STATEFUL instance:
#   sudo bash deploy/scripts/gen-internal-certs.sh
#
# Idempotent: if certs already exist with > 30 days remaining, exits without
# regenerating. Pass --force to regenerate anyway.

set -euo pipefail

CERT_ROOT="/etc/why/certs"
FORCE="${1:-}"

# UID 999 == postgres user inside the pgvector/postgres image.
# UID 999 also happens to be the redis user in the redis:7-alpine image.
# They luckily collide — saves a per-service chown loop.
SERVICE_UID=999

needs_regen() {
    local crt="$1"
    [[ ! -f "$crt" ]] && return 0
    # openssl verifies the cert is valid for at least 30 more days.
    if openssl x509 -in "$crt" -noout -checkend $((30 * 86400)) >/dev/null 2>&1; then
        return 1
    fi
    return 0
}

gen_one() {
    local svc="$1"        # postgres or redis
    local cn="$2"         # certificate Common Name
    local dir="$CERT_ROOT/$svc"

    mkdir -p "$dir"

    if [[ "$FORCE" != "--force" ]] && ! needs_regen "$dir/server.crt"; then
        echo "[$svc] cert still valid > 30 days, skipping."
        return 0
    fi

    echo "[$svc] generating self-signed cert (CN=$cn) ..."
    openssl req -new -x509 -days 3650 -nodes \
        -subj "/CN=$cn" \
        -keyout "$dir/server.key" \
        -out    "$dir/server.crt" \
        2>/dev/null

    # Mode 600 so only the service user can read the private key. Containers
    # run as UID 999 in this image set; chown to that.
    chmod 600 "$dir/server.key"
    chmod 644 "$dir/server.crt"
    chown -R "$SERVICE_UID:$SERVICE_UID" "$dir"
    echo "[$svc] done — $dir/server.{crt,key}"
}

mkdir -p "$CERT_ROOT"
gen_one postgres "why-postgres.internal"
gen_one redis    "why-redis.internal"

echo
echo "Internal certs ready at $CERT_ROOT"
echo "Now: docker compose -f docker-compose.stateful.yml up -d"
