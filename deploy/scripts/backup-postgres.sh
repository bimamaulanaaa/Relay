#!/bin/bash
# Nightly Postgres dump -> gzip -> S3.
#
# Wire this to cron on the EC2 box:
#   sudo crontab -e
#   0 20 * * *  /home/deploy/relay/deploy/scripts/backup-postgres.sh >> /var/log/relay-backup.log 2>&1
#
# (20:00 UTC = 03:00 WIB, i.e. Jakarta 3am — off-peak for a WhatsApp workload.)
#
# AWS credentials: because IAM role creation is denied on this learner account,
# this script authenticates via `aws configure` (an IAM user's access key) OR
# via env vars AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY sourced from
# /home/deploy/relay/.env.backup (mode 600, deploy-user only).
#
# Retention: the S3 bucket has a 30-day lifecycle rule (set at create time),
# so this script does NOT clean up on its own.

set -euo pipefail

BUCKET="${RELAY_BACKUP_BUCKET:-relay-backups-092201262369-ap-southeast-3}"
DB_CONTAINER="${RELAY_DB_CONTAINER:-relay_postgres}"
DB_USER="${POSTGRES_USER:-relay}"
DB_NAME="${POSTGRES_DB:-relay}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
KEY="postgres/${DB_NAME}-${STAMP}.sql.gz"

# Load AWS creds from the backup env file if present.
if [ -f /home/deploy/relay/.env.backup ]; then
  set -a; . /home/deploy/relay/.env.backup; set +a
fi

echo "[$(date -Iseconds)] starting dump of ${DB_NAME}"

# pg_dump inside the container -> gzip on the host -> stream to S3 with no
# intermediate file. Keeps disk footprint at ~0 and works on any DB size.
docker exec -i "${DB_CONTAINER}" \
  pg_dump -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists --no-owner --no-privileges \
  | gzip -9 \
  | aws s3 cp - "s3://${BUCKET}/${KEY}" \
      --content-type application/gzip \
      --content-encoding gzip \
      --expected-size 0

echo "[$(date -Iseconds)] uploaded s3://${BUCKET}/${KEY}"
