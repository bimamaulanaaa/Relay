#!/usr/bin/env bash
# EC2 first-boot script for the STATELESS instance — Amazon Linux 2023.
#
# Paste into the EC2 launch wizard's "User data" field, or run by hand:
#   sudo bash deploy/bootstrap-stateless.sh
#
# Installs Docker + nginx + certbot, clones the repo, writes /opt/why/READY.txt
# with the manual SCP + start steps. Does NOT start the stack — needs .env first.

set -euo pipefail

REPO_URL="https://github.com/bimamaulanaaa/WhatsappAI.git"
APP_DIR="/opt/why"
COMPOSE_VER="v2.27.0"

echo "[1/5] System packages — docker, git, nginx, python3-pip ..."
dnf update -y
dnf install -y docker git nginx python3-pip
systemctl enable --now docker

echo "[2/5] Docker compose plugin ${COMPOSE_VER} ..."
DOCKER_PLUGIN_DIR="/usr/local/lib/docker/cli-plugins"
mkdir -p "$DOCKER_PLUGIN_DIR"
if ! docker compose version >/dev/null 2>&1; then
    curl -fsSL \
        "https://github.com/docker/compose/releases/download/${COMPOSE_VER}/docker-compose-linux-$(uname -m)" \
        -o "$DOCKER_PLUGIN_DIR/docker-compose"
    chmod +x "$DOCKER_PLUGIN_DIR/docker-compose"
fi
docker compose version

usermod -aG docker ec2-user || true

echo "[3/5] certbot for Let's Encrypt ..."
pip3 install --quiet --upgrade certbot certbot-nginx
mkdir -p /var/www/certbot

echo "[4/5] Clone the app to ${APP_DIR} ..."
mkdir -p "$(dirname "$APP_DIR")"
if [[ ! -d "$APP_DIR/.git" ]]; then
    git clone "$REPO_URL" "$APP_DIR"
else
    git -C "$APP_DIR" pull --ff-only
fi
chown -R ec2-user:ec2-user "$APP_DIR"

echo "[5/5] Writing READY.txt ..."
cat > "$APP_DIR/READY.txt" <<'EOF'
STATELESS bootstrap done.

The stack is NOT running yet — it needs your .env first. Run these as ec2-user.

  1. From your laptop, SCP the prod .env to /opt/why/.env:
        scp -i <your-key>.pem path/to/prod.env \
            ec2-user@<stateless-eip>:/opt/why/.env

     Required keys (full reference in deploy/README.md):
        DATABASE_URL              = postgres://why:<pw>@<STATEFUL-PRIVATE-IP>:5432/why?sslmode=require
        REDIS_URL                 = rediss://:<pw>@<STATEFUL-PRIVATE-IP>:6379/0
        REDIS_PASSWORD            = <same password as in REDIS_URL>
        JWT_SECRET                = <openssl rand -base64 48>
        WHATSAPP_WEBHOOK_SECRET   = <openssl rand -hex 32>
        ALLOWED_ORIGINS           = https://app.YOUR-DOMAIN.com
        LLAMACLOUD_API_KEY        = <from cloud.llamaindex.ai>
        OPENROUTER_API_KEY        = <from openrouter.ai>
        GOOGLE_CLIENT_ID          = <from GCP OAuth client>
        GOOGLE_CLIENT_SECRET      = <from GCP OAuth client>
        GOOGLE_OAUTH_REDIRECT_URL = https://api.YOUR-DOMAIN.com/api/integrations/oauth/google/callback
        FRONTEND_BASE_URL         = https://app.YOUR-DOMAIN.com
        OAUTH_ENCRYPTION_KEY      = <openssl rand -base64 32>
        NEXT_PUBLIC_API_URL       = https://api.YOUR-DOMAIN.com
        NEXT_PUBLIC_SOCKET_URL    = wss://api.YOUR-DOMAIN.com/ws
        AWS_REGION                = ap-southeast-3
        S3_BUCKET                 = why-prod-data

     (AWS access keys NOT needed — the EC2 instance role provides S3 perms.)

  2. Verify the stateful instance is reachable on its private IP:
        nc -zv <STATEFUL-PRIVATE-IP> 5432   # postgres
        nc -zv <STATEFUL-PRIVATE-IP> 6379   # redis

  3. Start the stack:
        cd /opt/why
        docker compose -f docker-compose.stateless.yml up -d --build
        docker compose -f docker-compose.stateless.yml logs --tail=20 api

  4. nginx site config — edit placeholders in deploy/nginx/why.conf and copy:
        sudo sed -i \
            -e 's/app\.example\.com/app.YOUR-DOMAIN.com/g' \
            -e 's/api\.example\.com/api.YOUR-DOMAIN.com/g' \
            /opt/why/deploy/nginx/why.conf

        sudo cp /opt/why/deploy/nginx/why.conf /etc/nginx/conf.d/why.conf

  5. Provision Let's Encrypt certs (DNS A records must point at this EIP first):
        sudo certbot --nginx \
            -d app.YOUR-DOMAIN.com -d api.YOUR-DOMAIN.com \
            --non-interactive --agree-tos -m you@your-domain.com

  6. Smoke test:
        curl -I https://api.YOUR-DOMAIN.com/health   # → HTTP/2 200

  7. Update GCP OAuth client's authorized redirect URIs to include:
        https://api.YOUR-DOMAIN.com/api/integrations/oauth/google/callback
EOF

chmod 644 "$APP_DIR/READY.txt"
echo
echo "================================================================"
echo "Stateless bootstrap complete."
echo "Next: see ${APP_DIR}/READY.txt"
echo "================================================================"
