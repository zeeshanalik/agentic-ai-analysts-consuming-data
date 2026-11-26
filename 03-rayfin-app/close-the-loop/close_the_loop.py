#!/usr/bin/env python3
"""Helpers for close-the-loop.sh and close-the-loop.ps1. Python 3.10+, standard library only; calls the fab CLI.

Subcommands:
  model-check <workspace id> <model id>          exit 0 when the deployed model already has ./model
  model-patch <SemanticModel folder>             add ./model to an exported model definition (prints changed/unchanged)
  refresh <workspace id> <model id>              refresh (reframe) the model and wait for it
  totals <workspace id> <model id>               check that Trips and Revenue still match model-spec.md
  targets <workspace id> <model id>              print how many targets the model shows
  dax <workspace id> <model id> <DAX query>      run a DAX query, print the rows as JSON
  report-render <out folder> <workspace name> <model id>
  report-same <deployed .Report folder> <rendered .Report folder>
"""

import json
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
MODEL_DIR = HERE / "model"
TABLE_FILE = MODEL_DIR / "Zone Target.tmdl"
MEASURES_FILE = MODEL_DIR / "Trip.targets.tmdl"
REPORT_NAME = "NYC Taxi Targets"
REPORT_TEMPLATE = HERE / "report" / f"{REPORT_NAME}.Report"
# The report registers the same themes as NYC Taxi Operations; report-render copies them in unchanged.
THEMES = {
    "StaticResources/RegisteredResources/NYCTaxiOperations-7c3e91b2.json": ROOT / "02-report/theme/NYCTaxiOperations-7c3e91b2.json",
    "StaticResources/SharedResources/BaseThemes/Fluent2-CY26SU10.json": ROOT
    / "02-report/reference/NYC Taxi Operations.Report/StaticResources/SharedResources/BaseThemes/Fluent2-CY26SU10.json",
}
REF_LINE = "ref table 'Zone Target'"
TMDL_TYPES = {"string": "Text", "int64": "Integer", "decimal": "Currency", "double": "Number", "dateTime": "Date", "boolean": "Boolean"}

MEASURE_RE = re.compile(r"^\tmeasure ('(?:[^']|'')+'|[^\s=]+)\s*=")
COLUMN_RE = re.compile(r"^\tcolumn ('(?:[^']|'')+'|\S+)\s*$")
FAB = shutil.which("fab") or "fab"


class Failure(Exception):
    pass


# ---------------------------------------------------------------- TMDL


def unquote(name: str) -> str:
    return name[1:-1].replace("''", "'") if name.startswith("'") else name


def squash(text) -> str:
    return " ".join(str(text or "").split())


def lines_of(text: str) -> list[str]:
    return text.replace("\r\n", "\n").split("\n")


def object_blocks(lines: list[str], pattern: re.Pattern) -> list[tuple[str, int, int]]:
    """(name, start, end) of one-tab TMDL objects, including their /// description and trailing blank lines."""
    blocks = []
    for i, line in enumerate(lines):
        match = pattern.match(line)
        if not match:
            continue
        start = i
        while start > 0 and lines[start - 1].startswith("\t///"):
            start -= 1
        end = i + 1
        while end < len(lines) and (lines[end].startswith("\t\t") or lines[end].strip() == ""):
            end += 1
        blocks.append((unquote(match.group(1)), start, end))
    return blocks


def description_of(body: list[str]) -> str:
    return " ".join(line.strip()[3:].strip() for line in body if line.startswith("\t///"))


def parse_measures(text: str) -> dict[str, dict]:
    lines = lines_of(text)
    result = {}
    for name, start, end in object_blocks(lines, MEASURE_RE):
        body = lines[start:end]
        head = next(i for i, line in enumerate(body) if MEASURE_RE.match(line))
        expression = [body[head].split("=", 1)[1]]
        props = {}
        for line in body[head + 1 :]:
            if line.startswith("\t\t\t") or line.strip() == "":
                expression.append(line)
            elif ":" in line:
                key, value = line.strip().split(":", 1)
                props[key] = value.strip()
        result[name] = {
            "Expression": squash("\n".join(expression)),
            "FormatString": props.get("formatString", ""),
            "DisplayFolder": props.get("displayFolder", ""),
            "Description": description_of(body),
        }
    return result


def parse_columns(text: str) -> dict[str, dict]:
    lines = lines_of(text)
    result = {}
    for name, start, end in object_blocks(lines, COLUMN_RE):
        body = lines[start:end]
        props = {"isHidden": False, "description": description_of(body)}
        for line in body:
            stripped = line.strip()
            if stripped == "isHidden":
                props["isHidden"] = True
            elif line.startswith("\t\t") and ":" in stripped:
                key, value = stripped.split(":", 1)
                props[key] = value.strip()
        result[name] = props
    return result


def table_description() -> str:
    lines = lines_of(TABLE_FILE.read_text(encoding="utf-8"))
    return " ".join(line[3:].strip() for line in lines if line.startswith("///"))


# ---------------------------------------------------------------- Fabric calls


def fab_api(args: list[str]) -> dict:
    result = subprocess.run([FAB, "api", *args, "-q", "{status: status_code, body: text}"], capture_output=True, text=True)
    if result.returncode != 0:
        raise Failure(f"fab api {' '.join(args[:4])} failed: {result.stderr.strip() or result.stdout.strip()}")
    return json.loads(result.stdout)


def dax_rows(workspace_id: str, model_id: str, query: str) -> list[dict]:
    body = json.dumps({"queries": [{"query": query}], "serializerSettings": {"includeNulls": True}})
    response = fab_api(["-A", "powerbi", "-X", "post", f"groups/{workspace_id}/datasets/{model_id}/executeQueries", "-i", body])
    data = response["body"]
    if response["status"] != 200 or "results" not in data:
        details = json.dumps(data)
        if "exceeded its limits" in details:
            raise Failure("the Fabric capacity is throttled (compute limits exceeded); wait a few minutes and run the script again")
        raise Failure(f"DAX query failed ({response['status']}): {details[:600]}")
    return data["results"][0]["tables"][0].get("rows", [])


MEASURES_QUERY = """EVALUATE
SELECTCOLUMNS(
    FILTER(INFO.VIEW.MEASURES(), [Name] IN {%s}),
    "Name", [Name], "Table", [Table], "Expression", [Expression], "FormatString", [FormatString],
    "DisplayFolder", [DisplayFolder], "Description", [Description], "State", [State]
)"""
COLUMNS_QUERY = """EVALUATE
SELECTCOLUMNS(
    FILTER(INFO.VIEW.COLUMNS(), [Table] = "Zone Target"),
    "Name", [Name], "DataType", [DataType], "IsHidden", [IsHidden], "SourceColumn", [SourceColumn],
    "FormatString", [FormatString], "Description", [Description], "Type", [Type]
)"""
TABLES_QUERY = """EVALUATE
SELECTCOLUMNS(FILTER(INFO.VIEW.TABLES(), [Name] = "Zone Target"), "Description", [Description], "StorageMode", [StorageMode])"""


def model_check(workspace_id: str, model_id: str) -> int:
    """Exit 0 when the deployed model already has the table, columns and measures from ./model."""
    wanted_measures = parse_measures(MEASURES_FILE.read_text(encoding="utf-8"))
    names = ", ".join('"' + name.replace('"', '""') + '"' for name in wanted_measures)
    measures = {row["[Name]"]: row for row in dax_rows(workspace_id, model_id, MEASURES_QUERY % names)}
    columns = {row["[Name]"]: row for row in dax_rows(workspace_id, model_id, COLUMNS_QUERY) if row.get("[Type]") != "RowNumber"}
    tables = dax_rows(workspace_id, model_id, TABLES_QUERY)

    problems = []
    if not tables:
        problems.append("table 'Zone Target' missing")
    else:
        if tables[0].get("[StorageMode]") != "Direct Lake":
            problems.append("table 'Zone Target' is not Direct Lake")
        if (tables[0].get("[Description]") or "") != table_description():
            problems.append("table 'Zone Target' description differs")
    for name, want in wanted_measures.items():
        have = measures.get(name)
        if not have:
            problems.append(f"measure [{name}] missing")
            continue
        if have.get("[Table]") != "Trip":
            problems.append(f"measure [{name}] is on table '{have.get('[Table]')}', expected 'Trip'")
        if have.get("[State]") not in (None, "Valid"):
            problems.append(f"measure [{name}] is {have.get('[State]')}")
        # INFO.VIEW.MEASURES leaves Expression empty through executeQueries; compare it when it is there.
        if have.get("[Expression]") and squash(have["[Expression]"]) != want["Expression"]:
            problems.append(f"measure [{name}] expression differs")
        for key in ("FormatString", "DisplayFolder", "Description"):
            if (have.get(f"[{key}]") or "") != want[key]:
                problems.append(f"measure [{name}] {key} differs")
    wanted_columns = parse_columns(TABLE_FILE.read_text(encoding="utf-8"))
    for name, want in wanted_columns.items():
        have = columns.get(name)
        if not have:
            problems.append(f"column 'Zone Target'[{name}] missing")
            continue
        checks = {
            "visibility": (bool(have.get("[IsHidden]")), want["isHidden"]),
            "source column": (have.get("[SourceColumn]") or "", want.get("sourceColumn", "")),
            "data type": (have.get("[DataType]"), TMDL_TYPES.get(want.get("dataType", ""), want.get("dataType"))),
            "format": (have.get("[FormatString]") or "", want.get("formatString", "")),
            "description": (have.get("[Description]") or "", want["description"]),
        }
        problems += [f"column 'Zone Target'[{name}] {what} differs" for what, (got, expected) in checks.items() if got != expected]
    problems += [f"column 'Zone Target'[{name}] is not in the template" for name in sorted(set(columns) - set(wanted_columns))]
    for problem in problems:
        print(f"    {problem}")
    return 0 if not problems else 1


def model_patch(folder: str) -> int:
    """Add the Zone Target table and the Targets measures to an exported model. Prints 'changed' or 'unchanged'."""
    definition = Path(folder) / "definition"
    changed = False

    table_target = definition / "tables" / TABLE_FILE.name
    table_text = TABLE_FILE.read_text(encoding="utf-8")
    if not table_target.exists() or table_target.read_text(encoding="utf-8") != table_text:
        table_target.write_text(table_text, encoding="utf-8")
        changed = True

    model_tmdl = definition / "model.tmdl"
    model_lines = lines_of(model_tmdl.read_text(encoding="utf-8"))
    if REF_LINE not in model_lines:
        last_ref = max(i for i, line in enumerate(model_lines) if line.startswith("ref table "))
        model_lines.insert(last_ref + 1, REF_LINE)
        model_tmdl.write_text("\n".join(model_lines), encoding="utf-8")
        changed = True

    trip = definition / "tables" / "Trip.tmdl"
    original = trip.read_text(encoding="utf-8")
    lines = lines_of(original)
    managed = set(parse_measures(MEASURES_FILE.read_text(encoding="utf-8")))
    for name, start, end in reversed(object_blocks(lines, MEASURE_RE)):
        if name in managed:
            del lines[start:end]
    remaining = object_blocks(lines, MEASURE_RE)
    insert_at = remaining[-1][2] if remaining else next(i for i, line in enumerate(lines) if line.startswith("table ")) + 2
    lines[insert_at:insert_at] = lines_of(MEASURES_FILE.read_text(encoding="utf-8").rstrip("\n") + "\n")
    patched = "\n".join(lines)
    if patched != original:
        trip.write_text(patched, encoding="utf-8")
        changed = True

    print("changed" if changed else "unchanged")
    return 0


def parse_time(value: str) -> datetime:
    value = value.rstrip("Z")
    head, _, fraction = value.partition(".")
    return datetime.fromisoformat(head + ("." + fraction[:6].ljust(6, "0") if fraction else "")).replace(tzinfo=timezone.utc)


def refresh(workspace_id: str, model_id: str) -> int:
    """Refresh a Direct Lake model (reframes it on the latest Delta versions) and wait until it finishes."""
    path = f"groups/{workspace_id}/datasets/{model_id}/refreshes"
    started = datetime.now(timezone.utc).replace(microsecond=0)
    response = fab_api(["-A", "powerbi", "-X", "post", path, "-i", json.dumps({"notifyOption": "NoNotification"})])
    if response["status"] not in (200, 202):
        raise Failure(f"refresh request failed ({response['status']}): {json.dumps(response['body'])[:400]}")
    for _ in range(60):
        time.sleep(3)
        history = fab_api(["-A", "powerbi", path, "-P", "$top=5"])["body"].get("value", [])
        # History is newest first; allow for clock skew between this machine and the service.
        mine = [r for r in history if r.get("refreshType") in ("ViaApi", "ViaEnhancedApi") and parse_time(r["startTime"]).timestamp() >= started.timestamp() - 30]
        if mine and mine[0].get("status") not in (None, "Unknown", "NotStarted"):
            seconds = (datetime.now(timezone.utc) - started).total_seconds()
            print(f"{mine[0]['status']} in {seconds:.0f}s")
            return 0 if mine[0]["status"] == "Completed" else 1
    print("still running after 3 minutes")
    return 1


def dax(workspace_id: str, model_id: str, query: str) -> int:
    print(json.dumps(dax_rows(workspace_id, model_id, query), indent=1))
    return 0


EXPECTED_TOTALS = {"Trips": 10146220, "Revenue": 312536305}


def totals(workspace_id: str, model_id: str) -> int:
    """The additions must not change the model's existing totals (01-semantic-model/model-spec.md)."""
    row = dax_rows(workspace_id, model_id, 'EVALUATE ROW("Trips", [Trips], "Revenue", ROUND([Revenue], 0), "Targets Set", [Targets Set])')[0]
    ok = True
    for name, expected in EXPECTED_TOTALS.items():
        actual = row.get(f"[{name}]")
        same = actual is not None and round(float(actual)) == expected
        ok &= same
        print(f"    {name}: {actual:,.0f} ({'unchanged' if same else f'expected {expected:,}'})" if actual is not None else f"    {name}: blank")
    print(f"    Targets Set: {row.get('[Targets Set]')}")
    return 0 if ok else 1


def targets(workspace_id: str, model_id: str) -> int:
    print(dax_rows(workspace_id, model_id, 'EVALUATE ROW("Targets Set", [Targets Set])')[0]["[Targets Set]"])
    return 0


# ---------------------------------------------------------------- report


def report_render(out: str, workspace: str, model_id: str) -> int:
    target = Path(out) / REPORT_TEMPLATE.name
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(REPORT_TEMPLATE, target)
    for relative, source in THEMES.items():
        (target / relative).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target / relative)
    pbir = target / "definition.pbir"
    text = pbir.read_text(encoding="utf-8")
    pbir.write_text(text.replace("{{WORKSPACE_NAME}}", workspace).replace("{{SEMANTIC_MODEL_ID}}", model_id), encoding="utf-8")
    print(target)
    return 0


def normalized(path: Path):
    text = path.read_text(encoding="utf-8-sig")
    try:
        return json.loads(text)
    except ValueError:
        return text


def report_same(deployed: str, rendered: str) -> int:
    """Exit 0 when the deployed report definition equals the rendered template (JSON-aware, .platform ignored)."""
    a, b = Path(deployed), Path(rendered)
    files_a = {p.relative_to(a).as_posix() for p in a.rglob("*") if p.is_file() and p.name != ".platform"}
    files_b = {p.relative_to(b).as_posix() for p in b.rglob("*") if p.is_file() and p.name != ".platform"}
    differences = sorted(files_a ^ files_b) + sorted(f for f in files_a & files_b if normalized(a / f) != normalized(b / f))
    for name in differences:
        print(f"    differs: {name}")
    return 0 if not differences else 1


def main(argv: list[str]) -> int:
    commands = {
        "model-check": (model_check, 2),
        "model-patch": (model_patch, 1),
        "refresh": (refresh, 2),
        "totals": (totals, 2),
        "targets": (targets, 2),
        "dax": (dax, 3),
        "report-render": (report_render, 3),
        "report-same": (report_same, 2),
    }
    if len(argv) < 2 or argv[1] not in commands or len(argv) - 2 != commands[argv[1]][1]:
        print(__doc__)
        return 2
    function, _ = commands[argv[1]]
    try:
        return function(*argv[2:])
    except Failure as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 3


if __name__ == "__main__":
    sys.exit(main(sys.argv))
