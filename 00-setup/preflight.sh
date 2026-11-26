#!/usr/bin/env bash
# Pre-flight check for the "Agentic AI for Analysts: Consuming Data" lab.
# Usage: ./00-setup/preflight.sh      (read-only: it changes nothing)
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fails=0
ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; }
warn() { printf '  \033[33m!\033[0m %s\n      %s\n' "$1" "$2"; }
bad()  { printf '  \033[31m✗\033[0m %s\n      %s\n' "$1" "$2"; fails=$((fails + 1)); }
has()  { command -v "$1" >/dev/null 2>&1; }

echo "Tools"
if has copilot; then ok "GitHub Copilot CLI $(copilot --version 2>/dev/null | head -1)"; else bad "GitHub Copilot CLI missing" "npm install -g @github/copilot"; fi
if has node; then
  major=$(node --version | sed -E 's/^v([0-9]+).*/\1/')
  if [ "$major" -ge 22 ]; then ok "Node.js $(node --version)"
  else warn "Node.js $(node --version) is too old for the Copilot and report CLIs" "install Node.js 22 or 24 LTS"; fi
else bad "Node.js missing" "install Node.js 22 or 24 LTS from https://nodejs.org"; fi
if has python3 && python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then ok "Python $(python3 --version | cut -d' ' -f2)"; else bad "Python 3.10 or later missing" "install Python 3.12 or later"; fi
if has az; then ok "Azure CLI"; else bad "Azure CLI missing" "https://aka.ms/installazurecli"; fi
if has fab; then ok "Fabric CLI $(fab --version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1)"; else bad "Fabric CLI missing" "uv tool install ms-fabric-cli   (or: pip install ms-fabric-cli)"; fi
if has powerbi-report-author; then ok "Power BI report CLI $(powerbi-report-author --version 2>/dev/null)"; else bad "Power BI report CLI missing" "npm install -g @microsoft/powerbi-report-authoring-cli"; fi

echo "Sign-in"
az_tenant=$(az account show --query tenantId -o tsv 2>/dev/null || true)
fab_status=$(fab auth status 2>&1 || true)
fab_tenant=$(grep -oE 'Tenant ID: [0-9a-f-]+' <<<"$fab_status" | awk '{print $3}')
fab_user=$(grep -oE 'Account: .+' <<<"$fab_status" | cut -d' ' -f2)
if [ -n "$az_tenant" ]; then ok "az signed in (tenant $az_tenant)"; else bad "az not signed in" "az login --tenant <lab tenant>"; fi
if grep -q "Logged In: True" <<<"$fab_status"; then ok "fab signed in as $fab_user"; else bad "fab not signed in" "fab auth login"; fi
if [ -n "$az_tenant" ] && [ -n "$fab_tenant" ] && [ "$az_tenant" != "$fab_tenant" ]; then
  bad "az and fab use different tenants" "sign both in to the lab tenant: az login --tenant $fab_tenant"
fi

echo "Copilot skills (installed by .github/copilot/settings.json for this folder only)"
pinned=$(python3 -c 'import json,sys; s=json.load(open(sys.argv[1])); print(s["extraKnownMarketplaces"]["fabric-lab"]["source"]["ref"].lstrip("v"))' "$ROOT/.github/copilot/settings.json" 2>/dev/null || echo "?")
plugins=$(cd "$ROOT" && copilot plugin list 2>/dev/null || true)
for p in "fabric-skills@fabric-lab" "powerbi-authoring@fabric-lab"; do
  line=$(grep -F "$p" <<<"$plugins" || true)
  v=$(grep -oE '\(v[0-9.]+\)' <<<"$line" | tr -d '(v)')
  if [ -z "$line" ]; then
    warn "$p not installed yet" "start copilot in this folder and choose \"Yes, and remember this folder\""
  elif grep -q disabled <<<"$line"; then
    warn "$p is installed, but this folder is not trusted yet" "start copilot in this folder and choose \"Yes, and remember this folder\""
  elif [ "$v" != "$pinned" ]; then
    warn "$p is v$v, the lab is tested with v$pinned" "copilot plugin uninstall $p, then start copilot in this folder again"
  else ok "$p v$v"; fi
done

echo "Lab"
if [ -f "$ROOT/lab.env" ]; then
  # shellcheck disable=SC1091
  source "$ROOT/lab.env"
  ok "lab.env found (workspace $FABRIC_WORKSPACE)"
else
  warn "lab.env not found yet" "run ./00-setup/bootstrap.sh \"<your workspace name>\""
fi

echo
if [ "$fails" -eq 0 ]; then echo "All set. Start with Challenge 0."; else echo "$fails item(s) need attention (see the fixes above)."; exit 1; fi
