# /// script
# requires-python = ">=3.10"
# dependencies = ["pyodbc"]
# ///
"""Measure how fast a target saved in the app's SQL database reaches OneLake and the NYC Taxi Analytics model.

Upserts one test target with T-SQL (the same upsert on target_key the app does), then polls every 5 seconds:
  - the OneLake Delta log of TaxiLakehouse/Tables/dbo/zone_target (the shortcut to the replicated table),
  - the semantic model with DAX (executeQueries) until the new value is visible.
Afterwards it restores the row that was there before (or deletes the test row) and measures that change too.
With --reframe it refreshes (reframes) the model as soon as the Delta log changes, instead of waiting for
the model's automatic updates.

Needs: az signed in to the lab tenant, the ODBC Driver 18 for SQL Server, uv.
Usage (repository root):
  uv run 03-rayfin-app/close-the-loop/measure-latency.py [--zone-id 132] [--month 2026-09] [--value 12500000] [--reframe]
On macOS with Homebrew OpenSSL 4 as default, prefix DYLD_LIBRARY_PATH=/opt/homebrew/opt/openssl@3/lib.
"""

import argparse
import json
import shlex
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import pyodbc

ROOT = Path(__file__).resolve().parents[2]
APP = "Taxi Zone Action Center"
MODEL = "NYC Taxi Analytics"
SHORTCUT = "Tables/dbo/zone_target"
POLL_SECONDS = 5
MARKER = "close-the-loop"  # set_by_id of the test row
TIMEOUT_SECONDS = 600


def lab_env() -> dict:
    values = {}
    for line in (ROOT / "lab.env").read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            values[key.strip()] = shlex.split(value)[0] if value.strip() else ""
    return values


_tokens: dict[str, tuple[float, str]] = {}


def token(resource: str) -> str:
    cached = _tokens.get(resource)
    if cached and cached[0] > time.time() + 120:
        return cached[1]
    out = subprocess.run(
        ["az", "account", "get-access-token", "--resource", resource, "--query", "[accessToken, expires_on]", "-o", "tsv"],
        capture_output=True, text=True, check=True,
    ).stdout.split()
    _tokens[resource] = (float(out[1]), out[0])
    return out[0]


def http(method: str, url: str, resource: str, body: dict | None = None) -> tuple[int, dict | list | str]:
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(url, data=data, method=method)
    request.add_header("Authorization", f"Bearer {token(resource)}")
    if data is not None:
        request.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            text = response.read().decode() or "{}"
            return response.status, json.loads(text)
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()


FABRIC = "https://api.fabric.microsoft.com"
POWERBI = "https://analysis.windows.net/powerbi/api"
STORAGE = "https://storage.azure.com"
DATABASE = "https://database.windows.net"


def now() -> float:
    return time.time()


def stamp(seconds: float) -> str:
    return datetime.fromtimestamp(seconds, timezone.utc).strftime("%H:%M:%S UTC")


class Lab:
    def __init__(self) -> None:
        env = lab_env()
        self.ws = env["FABRIC_WORKSPACE_ID"]
        self.lakehouse = env["TAXI_LAKEHOUSE_ID"]
        _, items = http("GET", f"{FABRIC}/v1/workspaces/{self.ws}/items?type=SQLDatabase", FABRIC)
        self.db = next(i["id"] for i in items["value"] if i["displayName"] == APP)
        _, props = http("GET", f"{FABRIC}/v1/workspaces/{self.ws}/sqlDatabases/{self.db}", FABRIC)
        self.server = props["properties"]["serverFqdn"]
        self.database = props["properties"]["databaseName"]
        _, datasets = http("GET", f"https://api.powerbi.com/v1.0/myorg/groups/{self.ws}/datasets", POWERBI)
        self.model = next(d["id"] for d in datasets["value"] if d["name"] == MODEL)

    # ---- SQL database (Entra token, the same identity as az)
    def sql(self, statement: str, *params):
        raw = token(DATABASE).encode("utf-16-le")
        attrs = {1256: struct.pack(f"<I{len(raw)}s", len(raw), raw)}  # SQL_COPT_SS_ACCESS_TOKEN
        connection = pyodbc.connect(
            "Driver={ODBC Driver 18 for SQL Server};"
            f"Server={self.server};Database={{{self.database}}};Encrypt=yes;TrustServerCertificate=no;LoginTimeout=90",
            attrs_before=attrs, autocommit=True, timeout=90,
        )
        try:
            cursor = connection.execute(statement, *params)
            return cursor.fetchone() if cursor.description else cursor.rowcount
        finally:
            connection.close()

    # ---- OneLake: Delta log of the shortcut table
    def delta_versions(self) -> dict[int, float]:
        url = (
            f"https://onelake.dfs.fabric.microsoft.com/{self.ws}?resource=filesystem&recursive=false"
            f"&directory={self.lakehouse}/{SHORTCUT}/_delta_log"
        )
        request = urllib.request.Request(url)
        request.add_header("Authorization", f"Bearer {token(STORAGE)}")
        request.add_header("x-ms-version", "2023-11-03")
        with urllib.request.urlopen(request, timeout=60) as response:
            paths = json.loads(response.read().decode()).get("paths", [])
        versions = {}
        for path in paths:
            name = path["name"].rsplit("/", 1)[-1]
            if name.endswith(".json") and name[:-5].isdigit():
                modified = datetime.strptime(path["lastModified"], "%a, %d %b %Y %H:%M:%S %Z").replace(tzinfo=timezone.utc)
                versions[int(name[:-5])] = modified.timestamp()
        return versions

    # ---- semantic model
    def dax(self, query: str) -> list[dict]:
        url = f"https://api.powerbi.com/v1.0/myorg/groups/{self.ws}/datasets/{self.model}/executeQueries"
        status, body = http("POST", url, POWERBI, {"queries": [{"query": query}], "serializerSettings": {"includeNulls": True}})
        if status != 200:
            raise RuntimeError(f"DAX failed ({status}): {str(body)[:300]}")
        return body["results"][0]["tables"][0]["rows"]

    def refresh_history(self, top: int = 10) -> list[dict]:
        _, body = http("GET", f"https://api.powerbi.com/v1.0/myorg/groups/{self.ws}/datasets/{self.model}/refreshes?$top={top}", POWERBI)
        return body.get("value", [])

    def reframe(self) -> None:
        http("POST", f"https://api.powerbi.com/v1.0/myorg/groups/{self.ws}/datasets/{self.model}/refreshes", POWERBI, {"notifyOption": "NoNotification"})


def model_value(lab: Lab, key: str):
    query = (
        'EVALUATE ROW("value", CALCULATE(SUM(\'Zone Target\'[Target Revenue]), '
        f'\'Zone Target\'[Target Key] = "{key}"), "targets", [Targets Set])'
    )
    row = lab.dax(query)[0]
    return row["[value]"], row["[targets]"]


def measure(lab: Lab, label: str, write, key: str, expected, reframe: bool) -> dict:
    """Run one write and time it to OneLake and to the model."""
    before = lab.delta_versions()
    last_version = max(before) if before else -1
    written = write()
    if written is None:
        print(f"[{label}] skipped: the row was changed by someone else in the meantime")
        return {"change": label, "skipped": True}
    print(f"[{label}] committed in SQL at {stamp(written)}; polling every {POLL_SECONDS}s")
    onelake_seen = onelake_commit = model_seen = reframed = None
    while now() - written < TIMEOUT_SECONDS and model_seen is None:
        time.sleep(POLL_SECONDS)
        if onelake_seen is None:
            versions = lab.delta_versions()
            new = {v: t for v, t in versions.items() if v > last_version}
            if new:
                onelake_seen = now()
                onelake_commit = min(new.values())
                print(f"[{label}] OneLake Delta version {min(new)} written {onelake_commit - written:+.0f}s after the SQL commit (seen after {onelake_seen - written:.0f}s)")
                if reframe:
                    lab.reframe()
                    reframed = now()
                    print(f"[{label}] reframe requested {reframed - written:.0f}s after the SQL commit")
        try:
            value, targets = model_value(lab, key)
        except RuntimeError as error:
            print(f"[{label}] {error}")
            continue
        matches = (value is None and expected is None) or (value is not None and expected is not None and abs(float(value) - float(expected)) < 0.005)
        if matches:
            model_seen = now()
            print(f"[{label}] model shows {value} ({targets} targets) {model_seen - written:.0f}s after the SQL commit")
    if onelake_commit is None:
        # The model can pick the change up between two polls; the Delta log still dates the commit exactly.
        new = {v: t for v, t in lab.delta_versions().items() if v > last_version}
        if new:
            onelake_commit = min(new.values())
            print(f"[{label}] OneLake Delta version {min(new)} written {onelake_commit - written:+.0f}s after the SQL commit")
    return {
        "change": label,
        "sql_commit_utc": stamp(written),
        "onelake_commit_s": None if onelake_commit is None else round(onelake_commit - written),
        "onelake_seen_s": None if onelake_seen is None else round(onelake_seen - written),
        "model_seen_s": None if model_seen is None else round(model_seen - written),
        "reframed": reframe,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--zone-id", type=int, default=132)
    parser.add_argument("--zone", default="JFK Airport")
    parser.add_argument("--borough", default="Queens")
    parser.add_argument("--month", default="2026-09")
    parser.add_argument("--value", type=float, default=12_500_000)
    parser.add_argument("--reframe", action="store_true", help="reframe the model as soon as the Delta log changes")
    args = parser.parse_args()

    lab = Lab()
    key = f"{args.zone_id}|{args.month}"
    print(f"SQL database {lab.database}, model {lab.model}, test target {key} = {args.value:,.0f}")
    previous = lab.sql("SELECT target_revenue, note, set_by, set_by_id, set_at FROM dbo.ZoneTargets WHERE target_key = ?", key)
    print("existing row:", "none" if previous is None else f"{previous[0]} set by {previous[2]} at {previous[4]}")
    since = datetime.now(timezone.utc)

    def upsert() -> float:
        lab.sql(
            """
            MERGE dbo.ZoneTargets AS t
            USING (SELECT ? AS target_key) AS s ON t.target_key = s.target_key
            WHEN MATCHED THEN UPDATE SET target_revenue = ?, note = ?, set_by = ?, set_by_id = ?, set_at = SYSUTCDATETIME()
            WHEN NOT MATCHED THEN INSERT (id, target_key, zone_id, zone, borough, month, target_revenue, note, set_by, set_by_id, set_at)
                VALUES (NEWID(), s.target_key, ?, ?, ?, ?, ?, ?, ?, ?, SYSUTCDATETIME());
            """,
            key, args.value, "Latency test", "close-the-loop latency test", MARKER,
            args.zone_id, args.zone, args.borough, args.month, args.value, "Latency test", "close-the-loop latency test", MARKER,
        )
        return now()

    # Restore only while the row still carries the test marker: a save from the app in between wins.
    def restore() -> float | None:
        if previous is None:
            changed = lab.sql("DELETE FROM dbo.ZoneTargets WHERE target_key = ? AND set_by_id = ?", key, MARKER)
        else:
            changed = lab.sql(
                "UPDATE dbo.ZoneTargets SET target_revenue = ?, note = ?, set_by = ?, set_by_id = ?, set_at = ? WHERE target_key = ? AND set_by_id = ?",
                previous[0], previous[1], previous[2], previous[3], previous[4], key, MARKER,
            )
        return now() if changed else None

    results = []
    try:
        results.append(measure(lab, "write", upsert, key, args.value, args.reframe))
    finally:
        results.append(measure(lab, "restore", restore, key, None if previous is None else float(previous[0]), args.reframe))

    framing = [
        r for r in lab.refresh_history()
        if datetime.fromisoformat(r["startTime"].rstrip("Z")[:19]).replace(tzinfo=timezone.utc) >= since
    ]
    print("\nrefresh history since the test (automatic updates show as DirectLakeFraming):")
    for r in reversed(framing):
        print(f"  {r['startTime']}  {r.get('refreshType')}  {r.get('status')}")
    print("\n" + json.dumps(results, indent=1))
    return 0 if all(r.get("skipped") or r["model_seen_s"] is not None for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
