#!/usr/bin/env bash
# Deploys the pre-built "Taxi Zone Action Center" Rayfin app to your workspace, connected to your
# "NYC Taxi Analytics" semantic model. Safe to re-run: a second run updates the same app.
# Usage: ./03-rayfin-app/deploy.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$ROOT/03-rayfin-app/taxi-zone-action-center"
APP_NAME="Taxi Zone Action Center"
MODEL="NYC Taxi Analytics"
export RAYFIN_TELEMETRY_OPTOUT=1
[ -f "$ROOT/lab.env" ] || { echo "lab.env not found: run ./00-setup/bootstrap.sh \"<workspace name>\" first."; exit 1; }
# shellcheck disable=SC1091
source "$ROOT/lab.env"
command -v node >/dev/null || { echo "Node.js is missing: install Node.js 22 or 24 LTS."; exit 1; }

echo "==> Finding your semantic model '$MODEL'"
MODEL_ID=$(fab api -A powerbi "groups/$FABRIC_WORKSPACE_ID/datasets" -q "text.value[?name=='$MODEL'].id | [0]" | tr -d '"[:space:]')
[ -n "$MODEL_ID" ] && [ "$MODEL_ID" != "null" ] || { echo "'$MODEL' not found. Finish Challenge 1 or run ./scripts/catchup-semantic-model.sh."; exit 1; }
TENANT=$(fab auth status 2>&1 | grep -oE 'Tenant ID: [0-9a-f-]+' | awk '{print $3}')
echo "model $MODEL_ID in workspace $FABRIC_WORKSPACE_ID"

echo "==> Pointing the app's connector at your model"
python3 - "$APP/rayfin/rayfin.yml" "$FABRIC_WORKSPACE_ID" "$MODEL_ID" <<'PY'
import re, sys
path, workspace_id, model_id = sys.argv[1:4]
text = open(path, encoding="utf-8").read()
pattern = r"(- name: taximodel\s+type: fabric-semanticmodel\s+config:\s+workspaceId: )\S+(\s+itemId: )\S+"
text, count = re.subn(pattern, lambda m: f"{m.group(1)}{workspace_id}{m.group(2)}{model_id}", text)
if count != 1:
    sys.exit("Could not find the taximodel connector in rayfin/rayfin.yml")
open(path, "w", encoding="utf-8").write(text)
PY

cd "$APP"
echo "==> Installing the app (first run takes a few minutes)"
npm install --no-audit --no-fund --loglevel=error

echo "==> Signing in to Rayfin (a browser window may open: use your lab account)"
npx rayfin login -t "$TENANT"

echo "==> Deploying to '$FABRIC_WORKSPACE'"
RESULT=$(npx rayfin up --workspace-id "$FABRIC_WORKSPACE_ID" --item-name "$APP_NAME" --yes --json) || true
URL=$(python3 - "$RESULT" <<'PY'
import json, sys
text = sys.argv[1]
try:
    result = json.loads(text[text.find("{"):])
except ValueError:
    sys.exit(1)
if result.get("status") != "success":
    sys.exit(1)
print(result.get("deployment", {}).get("hostingUrl", ""))
PY
) || { echo "$RESULT"; echo "Deployment failed (see above). Re-run this script; it continues where it stopped."; exit 1; }
echo
echo "Your app is live: $URL"
echo "Open it, pick September 2026, open a zone, set a target and add an action."
