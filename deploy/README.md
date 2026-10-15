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

## 12. CI/CD deploy — self-hosted runner ON the box

The deploy is **pull-from-inside**: a GitHub Actions self-hosted runner runs on
this EC2 box (as the `deploy` user) and holds an outbound connection to GitHub.
On a push to `main`, the `build-and-push` job builds the images on a GitHub-hosted
runner; then the `deploy` job (`runs-on: [self-hosted, relay]`) is dispatched to
the in-box runner, which does `git reset --hard <sha>` + `compose pull && up -d`
locally via `deploy/scripts/remote-deploy.sh`.

Why this shape: the AWS Learner account denies all IAM writes, so CI can't be
given AWS creds for SSH-key-free SSM; and SSH-from-CI is what forced port 22 open.
An in-box runner needs **no inbound anything, no AWS creds, and no GHCR token** (the
`deploy` user is already `docker login`ed to GHCR). No GitHub secrets are needed.

### Install the runner (one time, as the `deploy` user)

Get a registration token: repo → **Settings → Actions → Runners → New self-hosted
runner** (Linux/x64). It shows a `./config.sh ... --token <TOKEN>` line — copy the
token. Then on the box:

```bash
sudo -iu deploy
mkdir -p ~/actions-runner && cd ~/actions-runner
curl -fsSL -o runner.tar.gz \
  https://github.com/actions/runner/releases/download/v2.319.1/actions-runner-linux-x64-2.319.1.tar.gz
tar xzf runner.tar.gz
./config.sh --url https://github.com/bimamaulanaaa/Relay \
  --token <TOKEN> --name relay-box --unattended --replace
```

The workflow uses `runs-on: self-hosted`, so no custom label is required — this
repo's single self-hosted runner matches. (If you ever add a second self-hosted
runner here, label this one and switch the workflow to `[self-hosted, <label>]`.)

Install it as a service so it survives reboots (run as root, it launches as `deploy`):

```bash
exit   # back to your sudo user
cd /home/deploy/actions-runner
sudo ./svc.sh install deploy
sudo ./svc.sh start
sudo ./svc.sh status          # should show "active (running)"
```

The runner should now show **Idle** under repo → Settings → Actions → Runners.

### First deploy

Push any commit to `main` (or use *Run workflow*). Watch the Actions tab — the
`deploy` job runs on `relay-box` and its logs stream live, so a failed rollout is
visible in GitHub (unlike a pull/poll model).

> **Legacy SSH path (removed):** the deploy used to SSH in with `EC2_HOST` /
> `EC2_USER` / `EC2_SSH_KEY` / `GHCR_PULL_TOKEN`. Those secrets are no longer read
> by CI. Keep `EC2_SSH_KEY` only if you still SSH in manually from your own IP.

## 13. Close inbound SSH to the internet (do this AFTER the first runner deploy works)

Once a push to `main` deploys green via the in-box runner, drop the wide-open CI
SSH rule. The runner connects outbound, so CI never needs port 22. Keep only your
own IP for manual ops.

```bash
# Remove the 0.0.0.0/0:22 rule that existed only for CI runners:
aws ec2 revoke-security-group-ingress \
  --region ap-southeast-3 --group-id sg-07fe38207f21cca65 \
  --ip-permissions 'IpProtocol=tcp,FromPort=22,ToPort=22,IpRanges=[{CidrIp=0.0.0.0/0}]'

# Confirm only your /32 remains:
aws ec2 describe-security-groups --region ap-southeast-3 \
  --group-ids sg-07fe38207f21cca65 \
  --query "SecurityGroups[].IpPermissions[?FromPort==\`22\`]"
```

If you ever lose SSH and need a shell without reopening port 22, use SSM (the box
is SSM-registered): `aws ssm start-session --region ap-southeast-3 --target i-089f56c8eac45d9a8`.

## 14. Observability (Grafana Cloud)

Metrics and alerts run on Grafana Cloud's free tier. On the box, a Grafana
Alloy container (`relay_alloy`, service `alloy`) scrapes everything every 60s
and pushes to Grafana Cloud. It covers the host (CPU/RAM/disk), each
container, postgres, redis, the api's internal `/metrics` (`api:9091`, never
published), uptime probes of the website/api/gowa, and backup freshness.
Config: `deploy/alloy/config.alloy`. Each job has a keep-list there, so a
metric the dashboards need must be added to its list or it never leaves the
box. Dashboards and alert rules live in `deploy/grafana/`.

The service sits behind the compose profile `observability`, so it only runs
when `.env` says so.

**Turn it on** (Tencent box, as root, from `/home/deploy/relay`). Only once
the commit that adds `deploy/alloy/` has been deployed: the steps use files
from the box's checkout, and before that deploy `deploy/alloy/config.alloy`
is not there yet (step 3 then stops with "bind source path does not exist").

1. Install the backup script first. The `relay-backup-stale` alert fires
   while no backup metric exists, so let one run write it:
   ```bash
   install -m 0755 deploy/scripts/relay-backup.sh /usr/local/bin/relay-backup.sh
   # Alloy reads backup metrics from here. The script creates it too; making
   # it first means it exists even if this first backup run fails.
   install -d -m 0755 /var/lib/relay-metrics
   /usr/local/bin/relay-backup.sh   # pauses gowa for a few seconds, like the nightly run
   cat /var/lib/relay-metrics/relay_backup.prom
   ```
2. `$EDITOR .env`: fill in `GRAFANA_CLOUD_PROM_URL`, `GRAFANA_CLOUD_PROM_USER`,
   `GRAFANA_CLOUD_TOKEN` (and `GRAFANA_URL`, `GRAFANA_SA_TOKEN` for step 4),
   then set `COMPOSE_PROFILES=observability`. Paste the tokens in the editor;
   never `echo ... >> .env`. `.env.prod.example` explains each value.
3. Start it (the next push to `main` would also do this):
   ```bash
   docker compose --env-file .env -f deploy/docker-compose.prod.yml up -d alloy
   docker logs relay_alloy   # warn level: silent when healthy
   ```
4. Push dashboards and alert rules (safe to rerun):
   ```bash
   python3 -I deploy/grafana/provision.py --env-file .env
   ```
5. Check in Grafana Cloud → Explore: `count by (job) (up{host="relay-tencent"})`
   lists `relay-api`, `node`, `cadvisor`, `postgres`, `redis` and `blackbox`.

Alloy's UI/API listens on the container's loopback only, since it has no auth.
To query it from the host:

```bash
nsenter -t "$(docker inspect -f '{{.State.Pid}}' relay_alloy)" -n \
  curl -s http://127.0.0.1:12345/api/v0/web/components
```

**Turn it off:** set `COMPOSE_PROFILES=` in `.env`, then
`docker rm -f relay_alloy`. Compose leaves a running container alone once its
profile is switched off, even with `--remove-orphans`.

**Backups:** `/usr/local/bin/relay-backup.sh` (repo copy:
`deploy/scripts/relay-backup.sh`) runs from `/etc/cron.d/relay-backup` as root
at `0 19 * * *`. The box's clock is Asia/Beijing (UTC+8), so that is 11:00 UTC
/ 18:00 WIB. It writes to `/mnt/data/backups` (7 days kept) and logs to
`/var/log/relay-backup.log`. After every fully successful run it rewrites
`/var/lib/relay-metrics/relay_backup.prom`, which Alloy reads. Deploys do not
update the installed copy; repeat step 1 after changing the script.
(`deploy/scripts/backup-postgres.sh` and section 10 describe the old EC2 S3
backup and are not scheduled on this box.)
