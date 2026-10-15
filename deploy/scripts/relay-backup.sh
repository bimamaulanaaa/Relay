#!/usr/bin/env bash
# Daily Relay backup: Postgres dump + the WhatsApp session/uploads volumes.
# Keeps 7 days locally. Local copies survive app-level mistakes (bad migration,
# accidental delete) but NOT loss of this disk — see deploy/README for offsite.
#
# Repo copy of /usr/local/bin/relay-backup.sh on the box, run daily by
# /etc/cron.d/relay-backup (see "Observability" in deploy/README.md). Edits
# here do NOT reach the box on deploy; install it by hand:
#   sudo install -m 0755 deploy/scripts/relay-backup.sh /usr/local/bin/relay-backup.sh
set -euo pipefail
DEST=/mnt/data/backups
STAMP=$(date -u +%Y%m%d-%H%M%S)
METRICS_DIR=/var/lib/relay-metrics
umask 077

# If any step fails while gowa is stopped, set -e would exit and leave
# WhatsApp offline until someone notices. This trap brings it back on every
# exit path, including a failed `docker start` below (it tries once more).
GOWA_STOPPED=0
METRICS_TMP=""
cleanup() {
  if [ "$GOWA_STOPPED" = 1 ]; then
    if docker start relay_gowa >/dev/null; then
      GOWA_STOPPED=0
    else
      echo "$(date -Iseconds) backup: could not start relay_gowa, start it by hand" >&2
    fi
  fi
  if [ -n "$METRICS_TMP" ]; then
    rm -f "$METRICS_TMP"
  fi
}
trap cleanup EXIT

docker exec relay_postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > "$DEST/pg-$STAMP.dump"

# gowa holds the WhatsApp pairing in SQLite; stop it briefly for a consistent copy.
# Flagged before the stop: if the stop half-works and errors, the trap still
# makes sure gowa ends up running.
GOWA_STOPPED=1
docker stop relay_gowa >/dev/null
# GNU tar exits 1 when a file changed while it was being read: an upload the
# api wrote mid-backup. Everything else in the archive is intact and gowa's db
# is stopped, so that is still a good backup; under set -e it would abort the
# run and skip the .env copy, the pruning and the metric. Exit 2 is fatal.
TAR_RC=0
tar czf "$DEST/data-$STAMP.tar.gz" -C /mnt/data gowa uploads || TAR_RC=$?
if [ "$TAR_RC" -gt 1 ]; then
  exit "$TAR_RC"
elif [ "$TAR_RC" = 1 ]; then
  echo "$(date -Iseconds) backup: a file changed while tar read it (see tar's message above); archive kept" >&2
fi
docker start relay_gowa >/dev/null
GOWA_STOPPED=0

cp /home/deploy/relay/.env "$DEST/env-$STAMP.backup"

find "$DEST" -type f -mtime +7 -delete

# Freshness + size for monitoring, read by Alloy's textfile collector (the
# relay-backup-stale alert fires when the timestamp is older than 26h).
# Written last, so the timestamp only moves when every step above succeeded.
# Written to a temp file and renamed so Alloy never reads a half-written file;
# the temp name doesn't end in .prom, so the collector ignores it.
SIZE=$(du -cb "$DEST/pg-$STAMP.dump" "$DEST/data-$STAMP.tar.gz" "$DEST/env-$STAMP.backup" | tail -n 1 | cut -f 1)
mkdir -p -m 0755 "$METRICS_DIR"
METRICS_TMP=$(mktemp "$METRICS_DIR/.relay_backup.prom.XXXXXX")
cat > "$METRICS_TMP" <<EOF
# HELP relay_backup_last_success_timestamp_seconds Unix time the last fully successful backup finished.
# TYPE relay_backup_last_success_timestamp_seconds gauge
relay_backup_last_success_timestamp_seconds $(date +%s)
# HELP relay_backup_size_bytes Total bytes of the files written by the last successful backup.
# TYPE relay_backup_size_bytes gauge
relay_backup_size_bytes $SIZE
EOF
# Not secret (a timestamp and a size), and umask 077 would make it root-only.
chmod 0644 "$METRICS_TMP"
mv "$METRICS_TMP" "$METRICS_DIR/relay_backup.prom"
METRICS_TMP=""

echo "$(date -Iseconds) backup ok: $(ls -1 "$DEST" | wc -l) files, $(du -sh "$DEST" | cut -f1)"
