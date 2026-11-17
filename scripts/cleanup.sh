#!/usr/bin/env bash
# Removes the lab items from your workspace (the workspace itself stays).
# Usage: ./scripts/cleanup.sh [--keep-data] [-y]
#   --keep-data  keep TaxiLakehouse and its notebook so you can redo the challenges later
#   -y           do not ask for confirmation
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$ROOT/lab.env" ] || { echo "lab.env not found: nothing to clean up."; exit 0; }
# shellcheck disable=SC1091
source "$ROOT/lab.env"
KEEP_DATA=false; YES=false
for arg in "$@"; do
  case "$arg" in --keep-data) KEEP_DATA=true;; -y|--yes) YES=true;; *) echo "Unknown option: $arg"; exit 1;; esac
done

ITEMS=("NYC Taxi Operations.Report" "Taxi Zone Action Center.AppBackend" "NYC Taxi Analytics.SemanticModel")
$KEEP_DATA || ITEMS+=("00_Bootstrap_TaxiLakehouse.Notebook" "TaxiLakehouse.Lakehouse")

echo "Workspace: $FABRIC_WORKSPACE"
echo "Will delete: NYC Taxi Analyst (data agent)$(printf ', %s' "${ITEMS[@]}")"
if ! $YES; then
  read -r -p "Continue? [y/N] " answer
  [[ "$answer" =~ ^[Yy]$ ]] || { echo "Cancelled."; exit 0; }
fi

AGENT_ID=$(fab api "workspaces/$FABRIC_WORKSPACE_ID/items" -P "type=DataAgent" -q "text.value[?displayName=='NYC Taxi Analyst'].id | [0]" | tr -d '"[:space:]')
if [ -n "$AGENT_ID" ] && [ "$AGENT_ID" != "null" ]; then
  fab api -X delete "workspaces/$FABRIC_WORKSPACE_ID/items/$AGENT_ID" >/dev/null && echo "deleted NYC Taxi Analyst"
fi
for item in "${ITEMS[@]}"; do
  out=$(fab exists "$FABRIC_WORKSPACE.Workspace/$item" 2>/dev/null || true)
  if grep -qi "true" <<<"$out"; then
    fab rm "$FABRIC_WORKSPACE.Workspace/$item" -f >/dev/null && echo "deleted $item"
  fi
done
echo "Done."
