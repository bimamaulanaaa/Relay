#!/usr/bin/env bash
# EC2 first-boot script for the STATEFUL instance — Amazon Linux 2023.
#
# Paste into the EC2 launch wizard's "User data" field, or run by hand:
#   sudo bash deploy/bootstrap-stateful.sh
#
# Installs Docker, clones the repo, generates self-signed TLS certs for
# postgres + redis. Does NOT pull docker images (the instance has no internet)
# — that's a manual step from the stateless side. Does NOT start the stack —
# needs .env + the loaded images first.

set -euo pipefail

REPO_URL="https://github.com/bimamaulanaaa/WhatsappAI.git"
APP_DIR="/opt/why"
COMPOSE_VER="v2.27.0"

echo "[1/4] System packages — docker, git, openssl ..."
# dnf works in private subnet because Amazon Linux 2023 yum repos are S3-backed
# and the VPC Gateway Endpoint for S3 routes that traffic without internet.
dnf update -y
dnf install -y docker git openssl
systemctl enable --now docker

echo "[2/4] Docker compose plugin ${COMPOSE_VER} ..."
DOCKER_PLUGIN_DIR="/usr/local/lib/docker/cli-plugins"
mkdir -p "$DOCKER_PLUGIN_DIR"
if ! docker compose version >/dev/null 2>&1; then
    # download.docker.com is on S3 too, so this works via the gateway endpoint.
    curl -fsSL \
        "https://github.com/docker/compose/releases/download/${COMPOSE_VER}/docker-compose-linux-$(uname -m)" \
        -o "$DOCKER_PLUGIN_DIR/docker-compose"
    chmod +x "$DOCKER_PLUGIN_DIR/docker-compose"
fi
# NOTE: if the line above fails because github.com isn't reachable, you'll
# need to scp the compose binary from the stateless instance:
#   curl -fL ... -o compose                                  # on stateless
#   scp compose ec2-user@<stateful-private-ip>:/tmp/         # to stateful
#   sudo mv /tmp/compose /usr/local/lib/docker/cli-plugins/docker-compose
#   sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

usermod -aG docker ec2-user || true

echo "[3/4] Clone the app to ${APP_DIR} ..."
# Same caveat — if github.com isn't reachable from this subnet, clone on
# stateless then `rsync -e ssh -av ec2-user@<stateless>:/opt/why/ /opt/why/`.
mkdir -p "$(dirname "$APP_DIR")"
if [[ ! -d "$APP_DIR/.git" ]]; then
    git clone "$REPO_URL" "$APP_DIR" || {
        echo "git clone failed — likely no internet. Rsync from stateless:"
        echo "  on stateless: sudo rsync -av /opt/why/ ec2-user@<this-instance>:/tmp/why/"
        echo "  here:         sudo mv /tmp/why /opt/why && sudo chown -R ec2-user:ec2-user /opt/why"
        exit 1
    }
else
    git -C "$APP_DIR" pull --ff-only || true
fi
chown -R ec2-user:ec2-user "$APP_DIR"

echo "[4/4] Generating self-signed TLS certs for postgres + redis ..."
bash "$APP_DIR/deploy/scripts/gen-internal-certs.sh"

# Write the operator runbook.
cat > "$APP_DIR/READY.txt" <<'EOF'
STATEFUL bootstrap done.

The stack is NOT running yet. You still need to:
  (a) load the postgres + redis docker images (no internet egress here), and
  (b) drop the prod .env in place.

Steps as ec2-user:

  1. From the STATELESS instance, save and ship the images:
        # On stateless (has internet):
        bash /opt/why/deploy/scripts/save-images-for-stateful.sh
        # Then scp postgres.tar + redis.tar to /tmp/ on this instance.

  2. Load the images on this instance:
        docker load -i /tmp/postgres.tar
        docker load -i /tmp/redis.tar
        rm /tmp/postgres.tar /tmp/redis.tar
        docker images   # verify both show up

  3. Drop the stateful .env at /opt/why/.env. Required keys:
        POSTGRES_USER     = why
        POSTGRES_PASSWORD = <strong random>
        POSTGRES_DB       = why
        REDIS_PASSWORD    = <strong random>

     The same POSTGRES_PASSWORD and REDIS_PASSWORD MUST appear in the
     stateless instance's .env (inside DATABASE_URL / REDIS_URL).

  4. Start the stack:
        cd /opt/why
        docker compose -f docker-compose.stateful.yml up -d
        docker compose -f docker-compose.stateful.yml logs --tail=20

  5. Verify pgvector + TLS:
        # From the stateless instance:
        psql "$DATABASE_URL" -c "SELECT version();"
        psql "$DATABASE_URL" -c "CREATE EXTENSION IF NOT EXISTS vector;"

     If you can't connect, check the security group on this stateful instance
     allows :5432 and :6379 inbound from the stateless SG.

TLS certs auto-regenerate via cron once a month (re-running
gen-internal-certs.sh is a no-op if certs still have > 30 days). Re-run
manually with --force to rotate sooner.
EOF

# Set up monthly cron to re-check certs (regenerates only when < 30d remaining).
cat > /etc/cron.d/why-cert-renew <<EOF
0 4 1 * * root /usr/bin/env bash $APP_DIR/deploy/scripts/gen-internal-certs.sh >> /var/log/why-cert-renew.log 2>&1
EOF
chmod 644 /etc/cron.d/why-cert-renew

chmod 644 "$APP_DIR/READY.txt"
echo
echo "================================================================"
echo "Stateful bootstrap complete."
echo "Next: see ${APP_DIR}/READY.txt"
echo "================================================================"
