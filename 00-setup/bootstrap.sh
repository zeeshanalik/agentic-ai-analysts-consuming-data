#!/usr/bin/env bash
# Bootstrap the NYC Taxi lakehouse for the "Agentic AI for Analysts: Consuming Data" challenge.
#
# Usage:  ./00-setup/bootstrap.sh ["<workspace name>"] [capacity name]
#
# - Uses your existing workspace, or creates it on [capacity name] when it does not exist yet.
#   Without arguments it reuses the workspace stored in lab.env by a previous run.
# - Creates the lakehouse "TaxiLakehouse" (schemas enabled) when it is missing.
# - Imports the notebook "00_Bootstrap_TaxiLakehouse", binds it to the lakehouse and runs it.
# - Writes lab.env (workspace name and IDs) in the repository root for the AI agent and the other scripts.
# Safe to re-run: every step is idempotent and the notebook overwrites its tables.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAB_ENV="$HERE/../lab.env"
if [ -z "${1:-}" ] && [ -f "$LAB_ENV" ]; then
  # shellcheck disable=SC1090
  source "$LAB_ENV"
fi
WS="${1:-${FABRIC_WORKSPACE:-}}"
[ -n "$WS" ] || { echo "Usage: bootstrap.sh \"<workspace name>\" [capacity name]"; exit 1; }
CAP="${2:-}"
LH="TaxiLakehouse"
NB="00_Bootstrap_TaxiLakehouse"

step() { printf '\n==> %s\n' "$*"; }
# Capture output before grepping: with pipefail, "grep -q" closing the pipe early would fail the check.
exists() { local out; out=$(fab exists "$1" 2>/dev/null || true); grep -qi "true" <<<"$out"; }

command -v fab >/dev/null || { echo "The Fabric CLI (fab) is not installed. Install it with: uv tool install ms-fabric-cli"; exit 1; }
auth=$(fab auth status 2>&1 || true)
grep -q "Logged In: True" <<<"$auth" || { echo "You are not signed in to Fabric. Run: fab auth login"; exit 1; }

started=$(date +%s)

step "Workspace '$WS'"
if exists "$WS.Workspace"; then
  echo "found"
elif [ -n "$CAP" ]; then
  fab create "$WS.Workspace" -P capacityname="$CAP"
else
  echo "Workspace '$WS' does not exist. Pass a capacity name as the second argument to create it."; exit 1
fi

step "Lakehouse '$LH'"
if exists "$WS.Workspace/$LH.Lakehouse"; then
  echo "found"
else
  fab create "$WS.Workspace/$LH.Lakehouse" -P enableSchemas=true
fi

WS_ID=$(fab get "$WS.Workspace" -q id | tr -d '"[:space:]')
LH_ID=$(fab get "$WS.Workspace/$LH.Lakehouse" -q id | tr -d '"[:space:]')
echo "workspace id: $WS_ID"
echo "lakehouse id: $LH_ID"
cat > "$LAB_ENV" <<EOF
# Written by 00-setup/bootstrap. The AI agent and the scripts read this file.
FABRIC_WORKSPACE="$WS"
FABRIC_WORKSPACE_ID="$WS_ID"
TAXI_LAKEHOUSE_ID="$LH_ID"
EOF
echo "saved lab.env"

step "Import notebook '$NB' (bound to $LH)"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cp -R "$HERE/notebooks/$NB.Notebook" "$TMP/"
CONTENT="$TMP/$NB.Notebook/notebook-content.py"
sed -e "s/{{WORKSPACE_ID}}/$WS_ID/g" -e "s/{{LAKEHOUSE_ID}}/$LH_ID/g" "$CONTENT" > "$CONTENT.tmp" && mv "$CONTENT.tmp" "$CONTENT"
fab import "$WS.Workspace/$NB.Notebook" -i "$TMP/$NB.Notebook" --format .py -f

step "Run notebook (this loads about 10 million trips; expect a few minutes)"
fab job run "$WS.Workspace/$NB.Notebook" --timeout 1800 --polling_interval 15

step "Tables in $LH"
fab ls "$WS.Workspace/$LH.Lakehouse/Tables/dbo"

printf '\nDone in %ss. Your lakehouse is ready for the challenge.\n' "$(( $(date +%s) - started ))"
