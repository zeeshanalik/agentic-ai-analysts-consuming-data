#!/usr/bin/env bash
# Catch-up for Challenge 2: publishes the reference "NYC Taxi Operations" report into your workspace,
# bound to your "NYC Taxi Analytics" model. Replaces your own report with the same name, so use it only when stuck.
# Usage: ./scripts/catchup-report.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$ROOT/lab.env" ] || { echo "lab.env not found: run ./00-setup/bootstrap.sh \"<workspace name>\" first."; exit 1; }
# shellcheck disable=SC1091
source "$ROOT/lab.env"
MODEL="NYC Taxi Analytics"
REPORT="NYC Taxi Operations"

DS=$(fab api -A powerbi "groups/$FABRIC_WORKSPACE_ID/datasets" -q "text.value[?name=='$MODEL'].id | [0]" | tr -d '"[:space:]')
[ -n "$DS" ] && [ "$DS" != "null" ] || { echo "Semantic model '$MODEL' not found. Run ./scripts/catchup-semantic-model.sh first."; exit 1; }

echo "==> Publishing reference report '$REPORT' bound to model $DS"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp -R "$ROOT/02-report/reference/$REPORT.Report" "$TMP/"
PBIR="$TMP/$REPORT.Report/definition.pbir"
python3 - "$PBIR" "$FABRIC_WORKSPACE" "$DS" <<'PY'
import sys
path, workspace, model_id = sys.argv[1:4]
text = open(path, encoding="utf-8").read()
text = text.replace("{{WORKSPACE_NAME}}", workspace).replace("{{SEMANTIC_MODEL_ID}}", model_id)
open(path, "w", encoding="utf-8").write(text)
PY
fab import "$FABRIC_WORKSPACE.Workspace/$REPORT.Report" -i "$TMP/$REPORT.Report" -f

RID=$(fab get "$FABRIC_WORKSPACE.Workspace/$REPORT.Report" -q id | tr -d '"[:space:]')
echo "Open your report: https://app.powerbi.com/groups/$FABRIC_WORKSPACE_ID/reports/$RID"
