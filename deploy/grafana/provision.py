#!/usr/bin/env python3
"""Push Relay's dashboards and alert rules to Grafana (Grafana Cloud in prod).

Run on the box from the repo root:

    python3 -I deploy/grafana/provision.py --env-file .env

Idempotent: dashboards and alert rules are matched by uid, created when
missing, rewritten when they differ from these files and left alone when they
already match, so running it twice changes nothing (no new versions either).
It never touches contact points or notification policies: alerts go to
whatever the stack's default policy points at (Grafana Cloud's default email).

Stdlib only so it runs on the bare VPS python3 without a venv.
"""

import argparse
import copy
import http.client
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

HERE = Path(__file__).resolve().parent
DASHBOARD_DIR = HERE / "dashboards"
RULES_FILE = HERE / "alert-rules.json"

FOLDER_UID = "relay"
FOLDER_TITLE = "Relay"
RULE_GROUPS = ("relay-critical", "relay-warning")
GROUP_INTERVAL_SECONDS = 60
# Grafana Cloud gives every stack's hosted Prometheus this uid.
DEFAULT_PROM_DS_UID = "grafanacloud-prom"
PROM_PLACEHOLDER = "__PROM_DS__"
EXPR_DS_UID = "__expr__"
DASHBOARD_DS = {"type": "prometheus", "uid": "${ds}"}
NO_DATA_STATES = ("Alerting", "NoData", "OK", "KeepLast")
EXEC_ERR_STATES = ("Alerting", "Error", "OK", "KeepLast")
LOCAL_HOSTS = ("localhost", "127.0.0.1", "::1")
# Alloy scrapes every 60s. A panel query's Min step must be at least that, or
# Grafana sizes $__rate_interval from the datasource's scrape interval (15s
# unless set), and a 60-75s window holds one sample: rate() returns nothing.
MIN_STEP = "1m"


class ProvisionError(Exception):
    pass


# ---------------------------------------------------------------- config


def read_env_file(path: Path) -> Dict[str, str]:
    """Parse KEY=VALUE lines the way docker compose reads .env (good enough
    for our keys): comments and blank lines skipped, `export ` allowed,
    surrounding quotes stripped, ` #` comments dropped from unquoted values."""
    values = {}
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError as e:
        raise ProvisionError(f"cannot read env file {path}: {e.strerror}")
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[len("export "):].lstrip()
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        elif " #" in value:
            value = value.split(" #", 1)[0].rstrip()
        values[key] = value
    return values


def load_config(env_file: Optional[str]) -> Dict[str, str]:
    cfg = read_env_file(Path(env_file)) if env_file else {}
    # The real environment wins, so one value can be overridden on the command
    # line without editing .env.
    for key in ("GRAFANA_URL", "GRAFANA_SA_TOKEN", "GRAFANA_PROM_DS_UID"):
        if os.environ.get(key):
            cfg[key] = os.environ[key]
    return cfg


# ---------------------------------------------------------------- validation


def iter_panels(panels: List[dict]):
    for panel in panels:
        yield panel
        # Collapsed rows keep their children inside the row panel.
        yield from iter_panels(panel.get("panels") or [])


def load_dashboards(errors: List[str]) -> List[Tuple[Path, dict]]:
    files = sorted(DASHBOARD_DIR.glob("*.json"))
    if not files:
        errors.append(f"no dashboards found in {DASHBOARD_DIR}")
    out = []
    seen = {}
    for path in files:
        name = path.name
        try:
            dash = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as e:
            errors.append(f"{name}: invalid JSON: {e}")
            continue
        uid = dash.get("uid")
        if not uid or not dash.get("title"):
            errors.append(f"{name}: dashboard needs uid and title")
            continue
        if uid in seen:
            errors.append(f"{name}: uid {uid!r} already used by {seen[uid]}")
        seen[uid] = name
        variables = [v.get("name") for v in dash.get("templating", {}).get("list", [])]
        if "ds" not in variables:
            errors.append(f"{name}: missing the 'ds' datasource variable")
        panel_ids = set()
        for panel in iter_panels(dash.get("panels", [])):
            where = f"{name}: panel {panel.get('id')} {panel.get('title')!r}"
            if panel.get("id") in panel_ids:
                errors.append(f"{where}: duplicate panel id")
            panel_ids.add(panel.get("id"))
            targets = panel.get("targets") or []
            if targets and panel.get("datasource") != DASHBOARD_DS:
                errors.append(f"{where}: panel datasource must be {DASHBOARD_DS}")
            for target in targets:
                if target.get("datasource") != DASHBOARD_DS:
                    errors.append(f"{where}: target {target.get('refId')} has no ${{ds}} datasource")
                if not (target.get("expr") or "").strip():
                    errors.append(f"{where}: target {target.get('refId')} has an empty expr")
                if "$__rate_interval" in target.get("expr", "") and target.get("interval") != MIN_STEP:
                    errors.append(f"{where}: target {target.get('refId')} uses $__rate_interval, "
                                  f"so it needs \"interval\": \"{MIN_STEP}\" (Min step)")
        out.append((path, dash))
    return out


def load_rules(errors: List[str]) -> List[dict]:
    try:
        rules = json.loads(RULES_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        errors.append(f"{RULES_FILE.name}: cannot load: {e}")
        return []
    if not isinstance(rules, list) or not rules:
        errors.append(f"{RULES_FILE.name}: expected a non-empty JSON list of rules")
        return []
    seen_uids, seen_titles = set(), set()
    for i, rule in enumerate(rules):
        uid = rule.get("uid") or ""
        where = f"{RULES_FILE.name}: rule {uid or '#' + str(i)}"
        if not uid or len(uid) > 40:
            errors.append(f"{where}: uid missing or longer than 40 chars")
        if uid in seen_uids:
            errors.append(f"{where}: duplicate uid")
        seen_uids.add(uid)
        title = rule.get("title")
        if not title:
            errors.append(f"{where}: missing title")
        if title in seen_titles:
            errors.append(f"{where}: duplicate title {title!r} (Grafana wants unique titles per folder)")
        seen_titles.add(title)
        if rule.get("folderUID") != FOLDER_UID:
            errors.append(f"{where}: folderUID must be {FOLDER_UID!r}")
        if rule.get("ruleGroup") not in RULE_GROUPS:
            errors.append(f"{where}: ruleGroup must be one of {RULE_GROUPS}")
        if rule.get("noDataState") not in NO_DATA_STATES:
            errors.append(f"{where}: bad noDataState {rule.get('noDataState')!r}")
        if rule.get("execErrState") not in EXEC_ERR_STATES:
            errors.append(f"{where}: bad execErrState {rule.get('execErrState')!r}")
        if not rule.get("for"):
            errors.append(f"{where}: missing 'for'")
        if rule.get("labels", {}).get("severity") not in ("critical", "warning"):
            errors.append(f"{where}: labels.severity must be critical or warning")
        annotations = rule.get("annotations", {})
        if not annotations.get("summary") or not annotations.get("description"):
            errors.append(f"{where}: needs annotations.summary and annotations.description")
        data = rule.get("data") or []
        ref_ids = [query.get("refId") for query in data]
        if rule.get("condition") not in ref_ids:
            errors.append(f"{where}: condition {rule.get('condition')!r} is not a refId in data")
        prom_queries = 0
        for query in data:
            ds_uid = query.get("datasourceUid")
            model = query.get("model") or {}
            if ds_uid == PROM_PLACEHOLDER:
                prom_queries += 1
                if not (model.get("expr") or "").strip():
                    errors.append(f"{where}: query {query.get('refId')} has an empty expr")
                if (model.get("datasource") or {}).get("uid") != PROM_PLACEHOLDER:
                    errors.append(f"{where}: query {query.get('refId')} model.datasource must use {PROM_PLACEHOLDER}")
            elif ds_uid == EXPR_DS_UID:
                if model.get("expression") not in ref_ids:
                    errors.append(f"{where}: expression {query.get('refId')} points at unknown refId")
            else:
                errors.append(f"{where}: query {query.get('refId')} datasourceUid must be "
                              f"{PROM_PLACEHOLDER} or {EXPR_DS_UID}, got {ds_uid!r}")
            if "relativeTimeRange" not in query:
                errors.append(f"{where}: query {query.get('refId')} missing relativeTimeRange")
        if prom_queries == 0:
            errors.append(f"{where}: no Prometheus query using the {PROM_PLACEHOLDER} placeholder")
    return rules


# ---------------------------------------------------------------- HTTP


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    # urllib resends every header, Authorization included, to wherever a
    # redirect points, even another host. Refusing redirects keeps the token
    # going to GRAFANA_URL only; a redirect surfaces as an HTTP 3xx error.
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Grafana:
    def __init__(self, url: str, token: Optional[str]):
        self.base = url.rstrip("/")
        self._token = token
        self._opener = urllib.request.build_opener(_NoRedirect)

    def request(self, method: str, path: str, body: Any = None,
                allow_404: bool = False, extra_headers: Optional[Dict[str, str]] = None):
        headers = {"Accept": "application/json", "User-Agent": "relay-provision/1"}
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        if extra_headers:
            headers.update(extra_headers)
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with self._opener.open(req, timeout=30) as resp:
                status, raw = resp.status, resp.read()
        except urllib.error.HTTPError as e:
            if e.code == 404 and allow_404:
                return 404, None
            if 300 <= e.code < 400:
                raise ProvisionError(f"{method} {path} -> HTTP {e.code} redirect to {e.headers.get('Location')!r}; "
                                     "set GRAFANA_URL to the final address")
            excerpt = e.read().decode("utf-8", "replace")
            if self._token:
                # Grafana does not echo the token, but a proxy in front of it might.
                excerpt = excerpt.replace(self._token, "<GRAFANA_SA_TOKEN>")
            raise ProvisionError(f"{method} {path} -> HTTP {e.code}: {excerpt[:300]}")
        except urllib.error.URLError as e:
            raise ProvisionError(f"{method} {path} -> cannot reach Grafana: {e.reason}")
        except (OSError, http.client.HTTPException) as e:
            # Timeouts and dropped connections mid-response land here.
            raise ProvisionError(f"{method} {path} -> connection failed: {e!r}")
        try:
            return status, (json.loads(raw) if raw else None)
        except ValueError:
            # A wrong path on Grafana Cloud answers 200 with the HTML app shell.
            raise ProvisionError(f"{method} {path} -> HTTP {status} but the body is not JSON; "
                                 "is GRAFANA_URL the Grafana root (https://<stack>.grafana.net)?")


def q(value: str) -> str:
    return urllib.parse.quote(value, safe="")


# Writes through the provisioning API are marked as "provisioned" unless this
# header is set; without it nobody could tweak a rule in the UI afterwards.
NO_PROVENANCE = {"X-Disable-Provenance": "true"}


def resolve_prom_datasource(gf: Grafana, override: Optional[str]) -> str:
    if override:
        status, ds = gf.request("GET", f"/api/datasources/uid/{q(override)}", allow_404=True)
        if status == 404:
            raise ProvisionError(f"GRAFANA_PROM_DS_UID={override!r} does not exist in this Grafana")
        if ds.get("type") != "prometheus":
            raise ProvisionError(f"datasource {override!r} is type {ds.get('type')!r}, not prometheus")
        return override
    status, ds = gf.request("GET", f"/api/datasources/uid/{DEFAULT_PROM_DS_UID}", allow_404=True)
    if status != 404 and (ds or {}).get("type") == "prometheus":
        return DEFAULT_PROM_DS_UID
    # Older stacks name it "grafanacloud-<stack>-prom" with a different uid;
    # the -usage and -ruler variants are billing/ruler views, not our metrics.
    _, all_ds = gf.request("GET", "/api/datasources")
    candidates = [
        ds for ds in all_ds or []
        if ds.get("type") == "prometheus"
        and ds.get("name", "").endswith("-prom")
        and "usage" not in ds.get("name", "").lower()
        and "ruler" not in ds.get("name", "").lower()
    ]
    if len(candidates) == 1:
        return candidates[0]["uid"]
    names = ", ".join(sorted(ds.get("name", "?") for ds in candidates)) or "none"
    raise ProvisionError(
        f"cannot pick the Prometheus datasource automatically (matches: {names}); "
        "set GRAFANA_PROM_DS_UID to its uid")


def ensure_folder(gf: Grafana) -> None:
    status, folder = gf.request("GET", f"/api/folders/{FOLDER_UID}", allow_404=True)
    if status == 404:
        gf.request("POST", "/api/folders", {"uid": FOLDER_UID, "title": FOLDER_TITLE})
        print(f"folder   {FOLDER_UID}: created")
    elif folder.get("title") != FOLDER_TITLE:
        gf.request("PUT", f"/api/folders/{FOLDER_UID}",
                   {"title": FOLDER_TITLE, "version": folder.get("version"), "overwrite": True})
        print(f"folder   {FOLDER_UID}: renamed to {FOLDER_TITLE!r}")
    else:
        print(f"folder   {FOLDER_UID}: exists")


def without_instance_fields(dash: dict) -> dict:
    # id/version are per-instance; leaving them in makes Grafana compare
    # against an unrelated dashboard and reject the save.
    dash = copy.deepcopy(dash)
    dash.pop("id", None)
    dash.pop("version", None)
    return dash


def prepare_dashboard(dash: dict, ds_uid: str) -> dict:
    dash = without_instance_fields(dash)
    for var in dash.get("templating", {}).get("list", []):
        if var.get("name") == "ds":
            var["current"] = {"selected": False, "text": ds_uid, "value": ds_uid}
    return dash


def upsert_dashboards(gf: Grafana, dashboards: List[Tuple[Path, dict]], ds_uid: str) -> None:
    for _, dash in dashboards:
        wanted = prepare_dashboard(dash, ds_uid)
        # Every save adds a version to the dashboard's history, so skip the
        # ones Grafana already holds exactly; re-runs then change nothing.
        status, current = gf.request("GET", f"/api/dashboards/uid/{q(dash['uid'])}", allow_404=True)
        if (status != 404 and current.get("meta", {}).get("folderUid") == FOLDER_UID
                and without_instance_fields(current.get("dashboard") or {}) == wanted):
            print(f"dashboard {dash['uid']}: unchanged (version {current['dashboard'].get('version')})")
            continue
        body = {"dashboard": wanted, "folderUid": FOLDER_UID,
                "overwrite": True, "message": "deploy/grafana/provision.py"}
        _, resp = gf.request("POST", "/api/dashboards/db", body)
        print(f"dashboard {dash['uid']}: saved (version {resp.get('version')}) {resp.get('url', '')}")


def prepare_rule(rule: dict, ds_uid: str, org_id: int) -> dict:
    prepared = json.loads(json.dumps(rule).replace(PROM_PLACEHOLDER, ds_uid))
    prepared["orgID"] = org_id
    return prepared


def upsert_rules(gf: Grafana, rules: List[dict], ds_uid: str, org_id: int) -> None:
    for rule in rules:
        body = prepare_rule(rule, ds_uid, org_id)
        path = f"/api/v1/provisioning/alert-rules/{q(rule['uid'])}"
        status, current = gf.request("GET", path, allow_404=True)
        if status == 404:
            gf.request("POST", "/api/v1/provisioning/alert-rules", body, extra_headers=NO_PROVENANCE)
            print(f"rule     {rule['uid']}: created")
        elif all(current.get(key) == value for key, value in body.items()):
            # Grafana bumps a rule's version on every PUT, even an identical one.
            print(f"rule     {rule['uid']}: unchanged")
        else:
            gf.request("PUT", path, body, extra_headers=NO_PROVENANCE)
            print(f"rule     {rule['uid']}: updated")


def set_group_intervals(gf: Grafana, rules: List[dict]) -> None:
    known = {r["uid"] for r in rules}
    for group in sorted({r["ruleGroup"] for r in rules}):
        path = f"/api/v1/provisioning/folder/{FOLDER_UID}/rule-groups/{q(group)}"
        _, body = gf.request("GET", path)
        # This PUT replaces the whole group, so send back exactly the rules
        # Grafana just returned and only change the interval.
        if body.get("interval") != GROUP_INTERVAL_SECONDS:
            body["interval"] = GROUP_INTERVAL_SECONDS
            gf.request("PUT", path, body, extra_headers=NO_PROVENANCE)
            print(f"group    {group}: interval set to {GROUP_INTERVAL_SECONDS}s")
        else:
            print(f"group    {group}: interval already {GROUP_INTERVAL_SECONDS}s")
        stale = sorted(r.get("uid") for r in body.get("rules", []) if r.get("uid") not in known)
        if stale:
            print(f"warning  {group}: rules not in alert-rules.json (delete in the UI if unwanted): "
                  + ", ".join(stale))


# ---------------------------------------------------------------- main


def print_plan(dashboards: List[Tuple[Path, dict]], rules: List[dict]) -> None:
    print(f"plan: folder {FOLDER_UID!r} ({FOLDER_TITLE})")
    for _, dash in dashboards:
        panels = [p for p in iter_panels(dash.get("panels", [])) if p.get("type") != "row"]
        print(f"plan: dashboard {dash['uid']:<16} {len(panels):>2} panels  {dash['title']}")
    for rule in rules:
        print(f"plan: rule {rule['uid']:<28} {rule['ruleGroup']:<15} for={rule['for']:<4} "
              f"nodata={rule['noDataState']}")
    for group in sorted({r["ruleGroup"] for r in rules}):
        print(f"plan: group {group} interval {GROUP_INTERVAL_SECONDS}s")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--env-file", help="KEY=VALUE file with GRAFANA_URL, GRAFANA_SA_TOKEN, ...")
    parser.add_argument("--dry-run", action="store_true",
                        help="validate the files and print the plan; no network")
    parser.add_argument("--no-auth", action="store_true",
                        help="send no token (only for a localhost Grafana with anonymous admin)")
    args = parser.parse_args()

    errors: List[str] = []
    dashboards = load_dashboards(errors)
    rules = load_rules(errors)
    if errors:
        for err in errors:
            print(f"error: {err}", file=sys.stderr)
        return 1
    print_plan(dashboards, rules)
    if args.dry_run:
        print(f"dry run: {len(dashboards)} dashboards and {len(rules)} rules are valid")
        return 0

    try:
        cfg = load_config(args.env_file)
        url = cfg.get("GRAFANA_URL", "").strip()
        if not url:
            raise ProvisionError("GRAFANA_URL is not set (environment or --env-file)")
        parsed = urllib.parse.urlparse(url)
        host = parsed.hostname or ""
        if parsed.scheme not in ("http", "https") or not host:
            raise ProvisionError("GRAFANA_URL must look like https://<stack>.grafana.net")
        if args.no_auth:
            if host not in LOCAL_HOSTS:
                raise ProvisionError(f"--no-auth is only allowed for a localhost GRAFANA_URL, not {host!r}")
            token = None
        else:
            token = cfg.get("GRAFANA_SA_TOKEN", "").strip()
            if not token:
                raise ProvisionError("GRAFANA_SA_TOKEN is not set (environment or --env-file)")
            if parsed.scheme != "https" and host not in LOCAL_HOSTS:
                raise ProvisionError(f"refusing to send GRAFANA_SA_TOKEN to {host!r} over plain http; use https")
        gf = Grafana(url, token)

        ds_uid = resolve_prom_datasource(gf, cfg.get("GRAFANA_PROM_DS_UID", "").strip() or None)
        print(f"datasource: prometheus uid {ds_uid!r}")
        _, org = gf.request("GET", "/api/org")
        ensure_folder(gf)
        upsert_dashboards(gf, dashboards, ds_uid)
        upsert_rules(gf, rules, ds_uid, int(org.get("id", 1)))
        set_group_intervals(gf, rules)
    except ProvisionError as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    print(f"done: {len(dashboards)} dashboards, {len(rules)} alert rules in folder {FOLDER_TITLE!r}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
