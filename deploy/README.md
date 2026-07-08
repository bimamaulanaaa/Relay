# Relay staging deploy — first-time bootstrap

Everything in this folder is only used on the EC2 box. Local dev keeps using
the root `docker-compose.yml`; nothing here runs against your laptop.

Layout on the box after these steps:

```
/home/deploy/relay/                 # git clone of this repo
  ├─ .env                           # secrets — NEVER committed
  ├─ .env.backup                    # AWS access key for pg_dump S3 upload
  └─ deploy/                        # this folder, kept in sync via git pull

/mnt/data/                          # the separate 30 GB EBS data disk
  ├─ postgres/                      # pg data
  ├─ redis/                         # redis appendonly
  ├─ gowa/                          # WhatsApp session (KEEP — pairing lives here)
  └─ uploads/                       # knowledge-base docs, agent images

/etc/nginx/sites-enabled/relay      # symlink -> /etc/nginx/sites-available/relay
/etc/letsencrypt/live/…/            # LE cert + key
/etc/cron.d/relay-backup            # nightly pg_dump -> S3
```

## 0. Prerequisites (from your laptop)

- The EC2 box is up at `108.136.45.53` (elastic IP if you later get one).
- `relaystaging.duckdns.org` is pointing at that IP (verify: `dig +short relaystaging.duckdns.org`).
- `~/.ssh/bima-relay.pem` exists locally (created earlier).
- A GitHub personal access token (PAT) with:
  - `read:packages` scope — for `docker login ghcr.io` on the box.
  - **Skip if your GHCR packages are public** (fine for staging).

## 1. SSH in

```bash
ssh -i ~/.ssh/bima-relay.pem ubuntu@108.136.45.53
sudo cat /var/log/relay-bootstrap.log      # confirm cloud-init finished
df -h /mnt/data                            # confirm the data disk is mounted
docker --version && docker compose version # confirm docker
```

If `/mnt/data` isn't mounted, the cloud-init script is still running — wait a
minute and re-check.

## 2. Give the repo a deploy key (so CI + the box can pull)

On the box, as `deploy`:

```bash
sudo -iu deploy
ssh-keygen -t ed25519 -f ~/.ssh/relay-deploy -N ""
cat ~/.ssh/relay-deploy.pub
```

Copy that public key and add it at
<https://github.com/bimamaulanaaa/Relay/settings/keys/new> — title `relay-ec2`,
**Allow write access = OFF** (read-only is enough).

Then wire it up as the default key for GitHub SSH:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  HostName github.com
  User git
  IdentityFile ~/.ssh/relay-deploy
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh -T git@github.com   # should say: "Hi bimamaulanaaa/Relay! You've successfully authenticated..."
```

## 3. Clone the repo

```bash
git clone git@github.com:bimamaulanaaa/Relay.git ~/relay
cd ~/relay
```

## 4. Create `.env` with real values

```bash
cp deploy/.env.prod.example .env
$EDITOR .env    # fill in every CHANGE_ME
chmod 600 .env
```

Every `CHANGE_ME_*` value in the template has a "generate with" hint next to it.
The Google OAuth fields can stay blank for the first deploy — the app runs
without them, integrations just show as "not configured."

## 5. Prepare the data-disk directories

`/mnt/data` was created and mounted by cloud-init, but the postgres/redis
containers run as non-root UIDs and need to own their dirs:

```bash
sudo mkdir -p /mnt/data/{postgres,redis,gowa,uploads}
sudo chown -R 999:999 /mnt/data/postgres   # postgres UID in the pgvector image
sudo chown -R 999:999 /mnt/data/redis      # redis UID in redis:7-alpine
sudo chown -R 1000:1000 /mnt/data/gowa     # gowa runs as 1000
sudo chown -R 1000:1000 /mnt/data/uploads  # api runs as root by default but 1000 works
```

## 6. Configure host nginx (HTTP-only for now, so certbot can issue the cert)

```bash
sudo tee /etc/nginx/sites-available/relay >/dev/null <<'CONF'
server {
    listen 80;
    listen [::]:80;
    server_name relaystaging.duckdns.org;
    location / { return 200 'ok\n'; add_header Content-Type text/plain; }
}
CONF
sudo ln -sf /etc/nginx/sites-available/relay /etc/nginx/sites-enabled/relay
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Verify from your laptop: `curl http://relaystaging.duckdns.org` should print `ok`.

## 7. Issue the TLS cert

```bash
sudo certbot certonly --nginx \
  -d relaystaging.duckdns.org \
  --email you@example.com \
  --agree-tos --no-eff-email --non-interactive
```

Renewal is already handled by the `certbot.timer` systemd unit installed by
the ubuntu certbot package — no cron needed.

## 8. Swap in the real nginx config

```bash
sudo cp ~/relay/deploy/nginx/relay.conf /etc/nginx/sites-available/relay
sudo nginx -t && sudo systemctl reload nginx
```

Verify from your laptop: `curl -I https://relaystaging.duckdns.org` returns a
valid TLS handshake.

## 9. First manual deploy

```bash
cd ~/relay
# For the very first deploy, use the `latest` tag CI has (or will) publish.
# Once CI runs, subsequent deploys will pin IMG_TAG to the git SHA.
docker login ghcr.io -u bimamaulanaaa  # paste PAT with read:packages scope
IMG_TAG=latest docker compose --env-file .env -f deploy/docker-compose.prod.yml pull
IMG_TAG=latest docker compose --env-file .env -f deploy/docker-compose.prod.yml up -d
docker compose --env-file .env -f deploy/docker-compose.prod.yml ps
docker compose --env-file .env -f deploy/docker-compose.prod.yml logs -f api web
```

The first `pull` fails until CI has pushed at least one image. To seed
manually the first time, push to `main` on GitHub — the workflow will build +
push api/web images and then SSH in and finish this step for you.

## 10. Wire up the nightly Postgres backup

```bash
sudo tee /etc/cron.d/relay-backup >/dev/null <<'CRON'
# Nightly pg_dump -> S3 (20:00 UTC == 03:00 WIB)
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
0 20 * * *  deploy  /home/deploy/relay/deploy/scripts/backup-postgres.sh >> /var/log/relay-backup.log 2>&1
CRON
sudo touch /var/log/relay-backup.log
sudo chown deploy:deploy /var/log/relay-backup.log
```

For this to work you need `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY` in
`~/.env.backup` (see the last section of `.env.prod.example`). Create an IAM
user in the console with an inline policy allowing `s3:PutObject` on
`arn:aws:s3:::relay-backups-092201262369-ap-southeast-3/*` only, and paste its
access key there.

Test the backup right now:

```bash
sudo -u deploy /home/deploy/relay/deploy/scripts/backup-postgres.sh
aws s3 ls s3://relay-backups-092201262369-ap-southeast-3/postgres/
```

## 11. (Optional) Auto-update DuckDNS if the IP ever changes

Because we didn't get an Elastic IP, stopping + starting the instance will
rotate the public IP. This 5-min cron keeps DuckDNS pointing at whatever the
current IP is:

```bash
sudo tee /etc/cron.d/relay-duckdns >/dev/null <<'CRON'
*/5 * * * * deploy curl -fsS "https://www.duckdns.org/update?domains=${DUCKDNS_DOMAIN}&token=${DUCKDNS_TOKEN}&ip=" >> /var/log/relay-duckdns.log 2>&1
CRON
```

Then source `DUCKDNS_DOMAIN` / `DUCKDNS_TOKEN` from `~/relay/.env` — you'll
need to expand the values into the cron file itself (cron doesn't source
.env). Left as an exercise unless the IP rotates in practice.

## 12. GitHub Secrets for CI/CD

At <https://github.com/bimamaulanaaa/Relay/settings/secrets/actions>, add:

| Secret            | Value                                                     |
|-------------------|-----------------------------------------------------------|
| `EC2_HOST`        | `relaystaging.duckdns.org` (or the raw IP)                |
| `EC2_USER`        | `deploy`                                                  |
| `EC2_SSH_KEY`     | the contents of `~/.ssh/bima-relay.pem` (private key)     |
| `GHCR_PULL_TOKEN` | GitHub PAT with `read:packages` (only if packages private)|

Push any commit to `main` and watch the Actions tab — the workflow will
build both images, push to GHCR, SSH in, and run `compose pull && up -d`.
