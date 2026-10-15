# Grafana dashboards and alerts

These files are the source of truth for Relay's Grafana Cloud stack. Edit them (not the UI) and re-run `provision.py`.

Dashboards live in the **Relay** folder, tagged `relay`. Each has a `ds` datasource picker that defaults to `grafanacloud-prom`:

- `relay-overview`, **Relay · Ringkasan**: answers "is everything up right now?" It shows the probes, Postgres and Redis, the core containers, uptime %, API traffic and error %, CPU/RAM/disk, WhatsApp numbers, who answered customers, and firing alerts.
- `relay-api`, **Relay · API & Endpoint**: per-route traffic, 4xx and 5xx %, p50/p95/p99 latency, and the slowest and most-failing routes.
- `relay-activity`, **Relay · Aktivitas**: messages, WhatsApp webhooks, AI replies and escalations, the LLM fallback chain (provider, latency, tokens), and iPaymu checkout and callbacks.
- `relay-server`, **Relay · Server**: host CPU, load, RAM, disk and IO; per-container usage and restarts; Postgres; Redis; nightly backup age and size; and the API's Go runtime.

`alert-rules.json` holds 16 Grafana-managed rules in two groups, `relay-critical` and `relay-warning`, both evaluated every 60s. The rules set no receiver, so notifications follow the stack's default policy, which sends them to Grafana Cloud's default email contact point. The script never touches contact points or notification policies.

To provision, put `GRAFANA_URL` and `GRAFANA_SA_TOKEN` (an Admin service-account token) in `.env`. Add `GRAFANA_PROM_DS_UID` only if the Prometheus datasource uid is not `grafanacloud-prom`. Then run:

    cd /home/deploy/relay && python3 -I deploy/grafana/provision.py --env-file .env

The script is idempotent, so it is safe to re-run after every change; dashboards that already match are left alone, so their version history only grows when something changed. `--dry-run` validates the files without touching the network. Deleting a rule from the JSON does not delete it in Grafana; the script lists any leftovers as warnings so you can remove them in the UI. The token is only sent over https and redirects are refused, so `GRAFANA_URL` must be the stack's final address. `--no-auth` only works against a localhost Grafana with anonymous admin, which is meant for local testing.

Every panel query sets Min step to `1m`, matching Alloy's 60s scrape. Keep it on new panels (`--dry-run` checks): without it Grafana sizes `$__rate_interval` from the datasource's scrape interval, and a window shorter than two scrapes makes `rate()` come back empty.
