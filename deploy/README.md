# Deploying WHY to AWS — operator runbook

Two-instance topology in ap-southeast-3 (Jakarta). Target cost ~$47/mo, solo
operator, 1–5 tenants.

For the visual: open [`architecture.html`](architecture.html) in a browser.

## What you're building

```
                                    INTERNET
                                       │
                              Registrar DNS A records
                                       │
                                       ▼
   ┌────────────────────────────────────────────────────────┐
   │  Stateless  t3.small  PUBLIC SUBNET   Elastic IP        │
   │  nginx (TLS), web, api, gowa                            │
   │  - has internet                                         │
   │  - takes inbound 22/80/443 from the internet            │
   └────────────────┬───────────────────────────────────────┘
                    │ TLS within VPC
                    ▼
   ┌────────────────────────────────────────────────────────┐
   │  Stateful   t3.small  PRIVATE SUBNET   no public IP    │
   │  postgres + redis (both TLS)                            │
   │  - no internet egress, no NAT                           │
   │  - only inbound: 5432/6379/22 from stateless's SG       │
   │  - reaches S3 via VPC Gateway Endpoint (for backups)    │
   └────────────────────────────────────────────────────────┘

                              S3 (uploads + backups)
                              VPC Gateway Endpoint to S3 (free)
```

## Pre-requisites checklist

- [ ] AWS account, ap-southeast-3 enabled (Console → IAM → Account → Regions
      → enable if greyed out)
- [ ] A domain registered (Cloudflare / Namecheap / Route 53, doesn't matter)
- [ ] SSH key pair created **in ap-southeast-3** (Console → EC2 → Key Pairs).
      Download the `.pem`, `chmod 400` it on your laptop
- [ ] Google Cloud OAuth client from local dev (you'll add a prod redirect URI
      to it in the last step)
- [ ] About 2 hours focused time. Realistic: 3 hours if it's your first deploy

---

## Phase 1 — AWS networking + supporting resources (~30 min)

### 1.1 VPC

If you have a default VPC in ap-southeast-3 with public + private subnets,
use it. Otherwise:

1. Console → **VPC** → Create VPC → "VPC and more"
2. Name tag: `why-prod`, IPv4 CIDR `10.0.0.0/16`
3. **2 AZs**, **2 public subnets**, **2 private subnets**, **NAT gateways = None**
   (we genuinely don't want NAT for this architecture)
4. **Create VPC**

You'll get four subnets. Note the IDs of one public subnet and one private
subnet in the same AZ — that's where the two EC2 instances will go.

### 1.2 Security groups

Console → **EC2 → Security Groups → Create**:

**`why-stateless-sg`** (for the public-facing instance):

| Type | Protocol | Port | Source | Purpose |
|---|---|---|---|---|
| SSH | TCP | 22 | Your IP / `<your-ip>/32` | shell access |
| HTTP | TCP | 80 | `0.0.0.0/0` | Let's Encrypt + nginx redirect |
| HTTPS | TCP | 443 | `0.0.0.0/0` | the actual app |

Outbound: leave the default (all).

**`why-stateful-sg`** (for the private instance):

| Type | Protocol | Port | Source | Purpose |
|---|---|---|---|---|
| SSH | TCP | 22 | **`why-stateless-sg`** | SSH jump from stateless |
| Custom TCP | TCP | 5432 | **`why-stateless-sg`** | postgres |
| Custom TCP | TCP | 6379 | **`why-stateless-sg`** | redis |

> For the Source on the stateful SG rules, pick "Security group" in the
> dropdown and select `why-stateless-sg` — not a CIDR. This is what enforces
> "only the stateless instance can reach the database."

Outbound on stateful: **remove the default 0.0.0.0/0 rule** and replace with:

| Type | Protocol | Port | Destination | Purpose |
|---|---|---|---|---|
| HTTPS | TCP | 443 | `0.0.0.0/0` | S3 endpoint + AL2023 yum repos |

(The actual `0.0.0.0/0` here is fine because routing is what blocks the
real internet — without an IGW route, packets to public IPs go nowhere.
The S3 endpoint and yum repos still resolve because the route table for the
private subnet sends those prefixes through the gateway endpoint, not IGW.)

### 1.3 VPC Gateway Endpoint for S3

Console → **VPC → Endpoints → Create endpoint**:

- Name: `why-s3-endpoint`
- Service category: AWS services
- Service: search **S3** → pick the one with type **Gateway** (NOT Interface)
- VPC: `why-prod`
- Route tables: select the **private subnet's route table** (the one
  associated with the subnet your stateful instance will live in)
- Policy: Full Access (default; you can scope later)

**Create**. This costs nothing and makes S3 reachable from the stateful
instance without an internet route.

### 1.4 S3 bucket

Console → **S3 → Create bucket**:

- Name: `why-prod-data` (or anything globally unique — note it for the .env)
- Region: **ap-southeast-3**
- ACLs: disabled
- Block public access: **all on** (default)
- Versioning: enable
- Encryption: SSE-S3 (default, no cost)

**Create bucket**.

Inside the bucket, create two folders (just for visual organization, not
required):

- `uploads/`
- `backups/`

### 1.5 IAM role for the stateless EC2

Console → **IAM → Roles → Create role**:

- Trusted entity: **AWS service** → **EC2**
- Permissions: create an inline policy with this JSON
  (replace `why-prod-data` with your bucket name):

  ```json
  {
    "Version": "2012-10-17",
    "Statement": [
      {
        "Effect": "Allow",
        "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
        "Resource": "arn:aws:s3:::why-prod-data/uploads/*"
      },
      {
        "Effect": "Allow",
        "Action": ["s3:ListBucket"],
        "Resource": "arn:aws:s3:::why-prod-data"
      }
    ]
  }
  ```

- Role name: `why-stateless-role`

**Create**.

(The stateful instance doesn't need an IAM role for v1 — we're skipping
backup-to-S3 setup. Add it later when wiring `pg_dump → S3`.)

### 1.6 Elastic IP

Console → **EC2 → Elastic IPs → Allocate**. Save the IP (e.g.
`52.221.xx.xx`) — you'll use it for DNS records and for SSH.

---

## Phase 2 — Launch the two EC2 instances (~20 min)

### 2.1 Stateful instance first

Console → **EC2 → Launch instance**:

- Name: `why-stateful`
- AMI: Amazon Linux 2023 (x86_64)
- Instance type: **t3.small**
- Key pair: the one from your pre-reqs
- Network:
  - VPC: `why-prod`
  - Subnet: a **private** subnet
  - Auto-assign public IP: **Disable** (this is the whole point)
- Firewall: pick **existing security group → `why-stateful-sg`**
- Storage: **50 GiB gp3** (the default 8 is too small once postgres data + WAL
  builds up)
- Advanced details → User data: paste the **entire contents** of
  `deploy/bootstrap-stateful.sh` from this repo

**Launch instance**. While it's booting, also note its **private IPv4
address** — you'll need it in 5 minutes. (e.g. `10.0.2.123`)

### 2.2 Stateless instance

Same flow:

- Name: `why-stateless`
- AMI: Amazon Linux 2023 (x86_64)
- Instance type: **t3.small**
- Key pair: same as above
- Network:
  - VPC: `why-prod`
  - Subnet: a **public** subnet (same AZ as stateful for cheaper traffic)
  - Auto-assign public IP: Enable (temporary; we'll replace with the EIP)
- Firewall: existing SG → `why-stateless-sg`
- Storage: **30 GiB gp3**
- IAM instance profile: `why-stateless-role`
- Advanced details → User data: paste the contents of
  `deploy/bootstrap-stateless.sh`

**Launch instance**.

After it boots:

- EC2 → Elastic IPs → select your Elastic IP → Actions → **Associate
  Elastic IP address** → pick `why-stateless`
- Confirm the EIP now shows in the instance's Public IPv4 column

### 2.3 Wait for both bootstraps to finish

Bootstrap takes ~5 min on each. You can tail progress by SSHing in:

```bash
# Stateless
ssh -i ~/.ssh/your-key.pem ec2-user@<elastic-ip>
sudo tail -f /var/log/cloud-init-output.log
```

Wait until you see the "Stateless bootstrap complete" message. Then `cat
/opt/why/READY.txt`.

For the stateful, you can't SSH directly — use the stateless as a jump box.
Add SSH agent forwarding by either:

- Adding to `~/.ssh/config` on your laptop:
  ```
  Host why-stateless
    HostName <elastic-ip>
    User ec2-user
    IdentityFile ~/.ssh/your-key.pem
    ForwardAgent yes

  Host why-stateful
    HostName <stateful-private-ip>
    User ec2-user
    IdentityFile ~/.ssh/your-key.pem
    ProxyJump why-stateless
  ```
- Then: `ssh why-stateful` works directly.

Or one-liner: `ssh -A -i key.pem -J ec2-user@<eip> ec2-user@<stateful-private-ip>`

---

## Phase 3 — Bring up the stateful tier (~20 min)

The stateful instance can't pull docker images (by design). We hand-ship
them from the stateless box.

### 3.1 Build + save images on the stateless instance

```bash
ssh why-stateless
cd /opt/why
bash deploy/scripts/save-images-for-stateful.sh
# → produces /tmp/why-images/postgres.tar (~250 MB) + redis.tar (~30 MB)
```

### 3.2 Copy the tarballs to the stateful instance

From the stateless shell:

```bash
scp /tmp/why-images/*.tar ec2-user@<stateful-private-ip>:/tmp/
```

### 3.3 Load + start on the stateful instance

```bash
ssh why-stateful
docker load -i /tmp/postgres.tar
docker load -i /tmp/redis.tar
docker images   # verify pgvector/pgvector:pg15 and redis:7-alpine show up
rm /tmp/postgres.tar /tmp/redis.tar
```

### 3.4 Drop the stateful .env

Stateful needs only four env vars. Create `/opt/why/.env`:

```bash
cat > /opt/why/.env <<'ENV'
POSTGRES_USER=why
POSTGRES_PASSWORD=<paste-strong-random>
POSTGRES_DB=why
REDIS_PASSWORD=<paste-strong-random>
ENV
```

Generate the passwords on your laptop and save them in your password
manager — you'll need the same values in the stateless `.env`:

```bash
openssl rand -base64 24 | tr -d '/+='
```

### 3.5 Start postgres + redis

```bash
cd /opt/why
docker compose -f docker-compose.stateful.yml up -d
docker compose -f docker-compose.stateful.yml logs --tail=30 postgres
docker compose -f docker-compose.stateful.yml logs --tail=10 redis
```

You should see postgres log `database system is ready to accept connections`
and redis log `Ready to accept connections tls`.

---

## Phase 4 — Bring up the stateless tier (~30 min)

### 4.1 Drop the stateless .env

`/opt/why/.env` on the stateless instance — full list:

```bash
ssh why-stateless
cat > /opt/why/.env <<'ENV'
# Connection to stateful (replace <stateful-private-ip> with the real one)
DATABASE_URL=postgres://why:<POSTGRES_PASSWORD>@<stateful-private-ip>:5432/why?sslmode=require
REDIS_URL=rediss://:<REDIS_PASSWORD>@<stateful-private-ip>:6379/0
REDIS_PASSWORD=<same-as-stateful>

# App auth
JWT_SECRET=<openssl rand -base64 48>
WHATSAPP_WEBHOOK_SECRET=<openssl rand -hex 32>

# Origins + URLs (replace YOUR-DOMAIN.com)
ALLOWED_ORIGINS=https://app.YOUR-DOMAIN.com
GOOGLE_OAUTH_REDIRECT_URL=https://api.YOUR-DOMAIN.com/api/integrations/oauth/google/callback
FRONTEND_BASE_URL=https://app.YOUR-DOMAIN.com
NEXT_PUBLIC_API_URL=https://api.YOUR-DOMAIN.com
NEXT_PUBLIC_SOCKET_URL=wss://api.YOUR-DOMAIN.com/ws

# Third-party API keys
OPENROUTER_API_KEY=<from openrouter.ai>
LLAMACLOUD_API_KEY=<from cloud.llamaindex.ai>
GOOGLE_CLIENT_ID=<from GCP>
GOOGLE_CLIENT_SECRET=<from GCP>
OAUTH_ENCRYPTION_KEY=<openssl rand -base64 32>

# S3
AWS_REGION=ap-southeast-3
S3_BUCKET=why-prod-data
ENV

chmod 600 /opt/why/.env
```

### 4.2 Verify connectivity to stateful

```bash
nc -zv <stateful-private-ip> 5432   # → Connection succeeded
nc -zv <stateful-private-ip> 6379   # → Connection succeeded
```

If either fails, check the stateful SG inbound rules — both 5432 and 6379
must allow `why-stateless-sg`.

### 4.3 Start the stateless stack

```bash
cd /opt/why
docker compose -f docker-compose.stateless.yml up -d --build
docker compose -f docker-compose.stateless.yml logs --tail=30 api
```

The api logs should show `Public schema initialized.` and
`Starting server on port 3000` — no `password authentication failed` loop.

If the api can't reach postgres, double-check `DATABASE_URL` in the .env
(IP and password) and that `sslmode=require` is in the connection string.

### 4.4 nginx + Let's Encrypt

Edit the nginx site config to use your real domains:

```bash
sudo sed -i \
    -e 's/app\.example\.com/app.YOUR-DOMAIN.com/g' \
    -e 's/api\.example\.com/api.YOUR-DOMAIN.com/g' \
    /opt/why/deploy/nginx/why.conf

sudo cp /opt/why/deploy/nginx/why.conf /etc/nginx/conf.d/why.conf
sudo systemctl enable nginx
```

(`nginx -t` will fail right now because the cert files referenced inside
the config don't exist yet. That's expected — certbot creates them next.)

---

## Phase 5 — DNS + TLS (~30 min, mostly waiting)

### 5.1 DNS records

At your registrar, add two A records pointing at the Elastic IP:

```
app    A    <elastic-ip>    TTL 300
api    A    <elastic-ip>    TTL 300
```

If you're on Cloudflare: **disable the proxy (gray cloud) on both records**
during initial cert issuance — Let's Encrypt's HTTP challenge needs to hit
your nginx directly, not Cloudflare's proxy. Turn the proxy back on after
certbot succeeds if you want CF's CDN.

Verify propagation from your laptop:

```bash
dig +short app.YOUR-DOMAIN.com   # → <elastic-ip>
dig +short api.YOUR-DOMAIN.com   # → <elastic-ip>
```

Sometimes takes 5–15 minutes.

### 5.2 Provision the certs

```bash
ssh why-stateless
sudo certbot --nginx \
    -d app.YOUR-DOMAIN.com -d api.YOUR-DOMAIN.com \
    --non-interactive --agree-tos -m you@your-domain.com
```

certbot edits `/etc/nginx/conf.d/why.conf` to point at the freshly-issued
certs and reloads nginx. Auto-renewal is set up via `/etc/cron.d/certbot`.

If certbot fails with "DNS problem" or "Connection refused on port 80",
your A records haven't propagated yet or port 80 isn't open. Re-check both.

### 5.3 Smoke test from your laptop

```bash
curl -I https://api.YOUR-DOMAIN.com/health
# → HTTP/2 200

curl -I https://app.YOUR-DOMAIN.com/
# → HTTP/2 200
```

Open `https://app.YOUR-DOMAIN.com/` in your browser — you should see the
WHY landing page with a valid cert.

---

## Phase 6 — Wire OAuth + final smoke test (~10 min)

### 6.1 Register the prod OAuth redirect URI

GCP Console → APIs & Services → Credentials → your existing OAuth 2.0
Client → Authorized redirect URIs → **+ Add URI**:

```
https://api.YOUR-DOMAIN.com/api/integrations/oauth/google/callback
```

**Save.** Keep the localhost URI too — local dev still needs it.

### 6.2 End-to-end smoke test

1. Browser → `https://app.YOUR-DOMAIN.com` → register account → log in
2. Channels → connect a WhatsApp number via QR (SSH-tunnel to the gowa
   admin: `ssh -L 3001:127.0.0.1:3001 ec2-user@<elastic-ip>`, then
   `http://localhost:3001`)
3. Agents → create an agent → add a Gmail "Send Email" tool → Connect Google
4. Send yourself a WhatsApp message that should trigger the AI to email you

If all four work, you're live.

---

## Operating

### Common commands

```bash
# Tail api logs
ssh why-stateless 'cd /opt/why && docker compose -f docker-compose.stateless.yml logs --tail=50 -f api'

# Restart the api after editing /opt/why/.env
ssh why-stateless 'cd /opt/why && docker compose -f docker-compose.stateless.yml up -d api'

# Pull latest code + rebuild stateless
ssh why-stateless 'cd /opt/why && git pull && docker compose -f docker-compose.stateless.yml up -d --build'

# psql into postgres (from your laptop, via stateless jump)
ssh -L 5432:<stateful-private-ip>:5432 why-stateless
# second terminal:
psql "postgres://why:PASSWORD@localhost:5432/why?sslmode=require"

# Replace docker images on stateful (when bumping versions)
# 1) on stateless: bash /opt/why/deploy/scripts/save-images-for-stateful.sh
# 2) scp /tmp/why-images/*.tar ec2-user@<stateful-private>:/tmp/
# 3) on stateful: docker load -i /tmp/postgres.tar; docker load -i /tmp/redis.tar
# 4) docker compose -f docker-compose.stateful.yml up -d
```

### Health checks worth running

- `https://api.YOUR-DOMAIN.com/health` → 200
- gowa admin (SSH tunnel) → device shows CONNECTED
- `docker compose -f docker-compose.stateless.yml ps` → all `running`
- On stateful: `docker compose -f docker-compose.stateful.yml ps` → all `running`

---

## Backup + monitoring (deferred — set up when you have customers)

- **EBS daily snapshots:** Console → EC2 → Lifecycle Manager → snapshot both
  EBS volumes daily, retain 7. ~$2/mo.
- **pg_dump nightly to S3:** add a cron on the stateful that runs
  `pg_dump | gzip | aws s3 cp - s3://why-prod-data/backups/<date>.sql.gz`.
  Needs an IAM role on the stateful instance with S3 write perms (same shape
  as the stateless role but scoped to `backups/*`).
- **Uptime monitor:** Uptime Robot or similar pinging `/health` every minute.
  Free tier covers it.
- **Billing alarm:** Console → Billing → Budgets → set at $80/mo with email
  alert at 80%/100%/120%.

---

## Tearing it all down

1. EC2 → terminate `why-stateless` and `why-stateful` (data on EBS is lost)
2. EC2 → Elastic IPs → release the EIP
3. VPC → endpoints → delete `why-s3-endpoint`
4. S3 → empty + delete bucket
5. IAM → delete `why-stateless-role`
6. VPC → delete the VPC (only after instances + endpoint are gone)
7. Registrar → remove A records

Total cleanup ~10 min. AWS Cost Explorer will show $0/day within 24 hours.
