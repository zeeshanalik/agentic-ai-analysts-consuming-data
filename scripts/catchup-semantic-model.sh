#!/usr/bin/env bash
# Catch-up for Challenge 1: deploys the reference "NYC Taxi Analytics" semantic model into your workspace,
# refreshes it and checks the totals. Replaces your own model with the same name, so use it only when stuck.
# Usage: ./scripts/catchup-semantic-model.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$ROOT/lab.env" ] || { echo "lab.env not found: run ./00-setup/bootstrap.sh \"<workspace name>\" first."; exit 1; }
# shellcheck disable=SC1091
source "$ROOT/lab.env"
MODEL="NYC Taxi Analytics"

echo "==> Deploying reference model '$MODEL' to '$FABRIC_WORKSPACE'"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp -R "$ROOT/01-semantic-model/reference/$MODEL.SemanticModel" "$TMP/"
EXPR="$TMP/$MODEL.SemanticModel/definition/expressions.tmdl"
sed -e "s/{{WORKSPACE_ID}}/$FABRIC_WORKSPACE_ID/g" -e "s/{{LAKEHOUSE_ID}}/$TAXI_LAKEHOUSE_ID/g" "$EXPR" > "$EXPR.tmp" && mv "$EXPR.tmp" "$EXPR"
fab import "$FABRIC_WORKSPACE.Workspace/$MODEL.SemanticModel" -i "$TMP/$MODEL.SemanticModel" -f

DS=$(fab api -A powerbi "groups/$FABRIC_WORKSPACE_ID/datasets" -q "text.value[?name=='$MODEL'].id | [0]" | tr -d '"[:space:]')
echo "==> Refreshing (Direct Lake framing), dataset $DS"
fab api -A powerbi -X post "groups/$FABRIC_WORKSPACE_ID/datasets/$DS/refreshes" -i '{"notifyOption":"NoNotification"}' >/dev/null
for _ in $(seq 1 40); do
  sleep 6
  STATUS=$(fab api -A powerbi "groups/$FABRIC_WORKSPACE_ID/datasets/$DS/refreshes" -P '$top=1' -q "text.value[0].status" | tr -d '"[:space:]')
  [ "$STATUS" != "Unknown" ] && break
done
echo "refresh status: $STATUS"
[ "$STATUS" = "Completed" ] || { echo "Refresh did not complete. Open the model in Fabric to see the error."; exit 1; }

echo "==> Validating"
fab api -A powerbi -X post "groups/$FABRIC_WORKSPACE_ID/datasets/$DS/executeQueries" \
  -i '{"queries":[{"query":"EVALUATE ROW(\"Trips\", [Trips], \"Revenue\", ROUND([Revenue], 0), \"Tip %\", ROUND([Tip %], 3))"}]}' \
  -q "text.results[0].tables[0].rows[0]"
echo "Expected: Trips 10146220, Revenue 312536305, Tip % 0.13. You can continue with Challenge 2."
