"""Create (or update) the Fabric data agent "NYC Taxi Analyst" on the "NYC Taxi Analytics" semantic model.

Usage:  python3 04-talk-to-your-data/create_data_agent.py

Reads the workspace from lab.env and the AI instructions from docs/business-context.md, then creates the
data agent through the Fabric REST API (via `fab api`, so it uses your existing `fab auth login`).
The agent is created in a published state, ready to chat with in Fabric and to share with Microsoft 365 Copilot.
"""
import base64
import json
import re
import subprocess
import sys
import time
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AGENT = "NYC Taxi Analyst"
MODEL = "NYC Taxi Analytics"


def lab_env():
    env_file = ROOT / "lab.env"
    if not env_file.exists():
        sys.exit("lab.env not found: run 00-setup/bootstrap first.")
    pairs = re.findall(r'^\s*([A-Z_]+)="?(.*?)"?\s*$', env_file.read_text(), flags=re.M)
    return dict(pairs)


def fab_api(endpoint, method="get", body=None, audience="fabric"):
    cmd = ["fab", "api", endpoint, "-X", method, "-A", audience, "--output_format", "json"]
    if body is not None:
        cmd += ["-i", json.dumps(body)]
    out = subprocess.run(cmd, capture_output=True, text=True)
    text = out.stdout.strip()
    try:
        payload = json.loads(text[text.find("{"):])
    except ValueError:
        sys.exit(f"fab api {endpoint} failed:\n{out.stdout}\n{out.stderr}")
    result = payload.get("result", payload)
    data = result.get("data", [result])[0] if isinstance(result.get("data"), list) else result
    status = data.get("status_code", 200)
    if isinstance(status, int) and status >= 400:
        sys.exit(f"fab api {method.upper()} {endpoint} returned {status}: {json.dumps(data.get('text'))[:600]}")
    return data


def ai_instructions():
    text = (ROOT / "docs" / "business-context.md").read_text()
    block = re.search(r"## AI instructions.*?```text\n(.*?)```", text, flags=re.S)
    if not block:
        sys.exit("Could not find the AI instructions block in docs/business-context.md")
    persona = (
        "You are NYC Taxi Analyst, the data assistant of a NYC yellow-cab fleet operations team. "
        "Answer with numbers from the NYC Taxi Analytics semantic model, name the measures you used, "
        "and keep answers short.\n"
    )
    return persona + block.group(1).strip()


def b64(obj):
    return base64.b64encode(json.dumps(obj, indent=2).encode("utf-8")).decode("ascii")


def dax(ws_id, model_id, query):
    body = {"queries": [{"query": query}], "serializerSettings": {"includeNulls": True}}
    data = fab_api(f"groups/{ws_id}/datasets/{model_id}/executeQueries", "post", body, audience="powerbi")
    rows = data["text"]["results"][0]["tables"][0]["rows"]
    return [{k.strip("[]").split("[")[-1]: v for k, v in row.items()} for row in rows]


def selected_elements(ws_id, model_id):
    """Select every visible table, visible column and measure, as ticking them in the portal would."""
    stable_id = lambda *names: str(uuid.uuid5(uuid.NAMESPACE_URL, "/".join((model_id,) + names)))
    tables = dax(ws_id, model_id, 'EVALUATE SELECTCOLUMNS(INFO.VIEW.TABLES(), "Name", [Name], "IsHidden", [IsHidden])')
    columns = dax(ws_id, model_id, 'EVALUATE SELECTCOLUMNS(INFO.VIEW.COLUMNS(), "Table", [Table], "Name", [Name], "IsHidden", [IsHidden], "DataType", [DataType])')
    measures = dax(ws_id, model_id, 'EVALUATE SELECTCOLUMNS(INFO.VIEW.MEASURES(), "Table", [Table], "Name", [Name])')
    elements = []
    for table in (t["Name"] for t in tables if not t["IsHidden"]):
        children = [
            {"id": stable_id(table, c["Name"]), "display_name": c["Name"], "type": "semantic_model.column",
             "data_type": c["DataType"], "is_selected": True}
            for c in columns if c["Table"] == table and not c["IsHidden"]
        ] + [
            {"id": stable_id(table, m["Name"]), "display_name": m["Name"], "type": "semantic_model.measure", "is_selected": True}
            for m in measures if m["Table"] == table
        ]
        elements.append({"id": stable_id(table), "display_name": table, "type": "semantic_model.table",
                         "is_selected": True, "children": children})
    return elements


def main():
    cfg = lab_env()
    ws_id = cfg["FABRIC_WORKSPACE_ID"]

    datasets = fab_api(f"groups/{ws_id}/datasets", audience="powerbi")
    model_id = next((d["id"] for d in datasets.get("text", {}).get("value", []) if d["name"] == MODEL), None)
    if not model_id:
        sys.exit(f"Semantic model '{MODEL}' not found in {cfg['FABRIC_WORKSPACE']}. Finish Challenge 1 first.")

    instructions = ai_instructions()
    source = {
        "$schema": "1.0.0",
        "artifactId": model_id,
        "workspaceId": ws_id,
        "displayName": MODEL,
        "type": "semantic_model",
        "userDescription": "NYC yellow taxi trips, Q3 2026: trips, revenue, tips, zones, hours and booking channels.",
        "dataSourceInstructions": "Use the existing measures (Trips, Revenue, Tip %, App Booking %, Revenue per Hour and others). Pickup Zone is the default location.",
        "elements": selected_elements(ws_id, model_id),
    }
    stage = {"$schema": "1.0.0", "aiInstructions": instructions}
    folder = f"semantic-model-{MODEL}"  # the folder name Fabric uses for semantic model sources
    parts = {
        "Files/Config/data_agent.json": {"$schema": "2.1.0"},
        "Files/Config/draft/stage_config.json": stage,
        f"Files/Config/draft/{folder}/datasource.json": source,
        "Files/Config/published/stage_config.json": stage,
        f"Files/Config/published/{folder}/datasource.json": source,
        "Files/Config/publish_info.json": {"$schema": "1.0.0", "description": "NYC Taxi Analyst for the Agentic AI for Analysts lab"},
    }
    definition = {"parts": [{"path": p, "payload": b64(c), "payloadType": "InlineBase64"} for p, c in parts.items()]}

    items = fab_api(f"workspaces/{ws_id}/items?type=DataAgent")
    existing = next((i["id"] for i in items.get("text", {}).get("value", []) if i["displayName"] == AGENT), None)
    if existing:
        print(f"Updating data agent '{AGENT}' ({existing})")
        fab_api(f"workspaces/{ws_id}/items/{existing}/updateDefinition", "post", {"definition": definition})
        agent_id = existing
    else:
        print(f"Creating data agent '{AGENT}'")
        fab_api(f"workspaces/{ws_id}/items", "post", {"displayName": AGENT, "type": "DataAgent", "definition": definition})
        agent_id = None
        for _ in range(20):  # creation is a long-running operation
            time.sleep(3)
            items = fab_api(f"workspaces/{ws_id}/items?type=DataAgent")
            agent_id = next((i["id"] for i in items.get("text", {}).get("value", []) if i["displayName"] == AGENT), None)
            if agent_id:
                break
    if not agent_id:
        sys.exit("The data agent was not created. Create it in the Fabric portal instead (see the handout).")
    print(f"Data agent ready: https://app.fabric.microsoft.com/groups/{ws_id}/dataagents/{agent_id}")


if __name__ == "__main__":
    main()
