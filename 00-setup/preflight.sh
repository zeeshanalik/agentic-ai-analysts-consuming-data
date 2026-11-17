#!/usr/bin/env bash
# Pre-flight check for the "Agentic AI for Analysts: Consuming Data" lab.
# Usage: ./00-setup/preflight.sh      (read-only: it changes nothing)
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TESTED_SKILLS="0.3.22"   # skills-for-fabric version this lab was tested with
fails=0
ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; }
warn() { printf '  \033[33m!\033[0m %s\n      %s\n' "$1" "$2"; }
bad()  { printf '  \033[31m✗\033[0m %s\n      %s\n' "$1" "$2"; fails=$((fails + 1)); }
has()  { command -v "$1" >/dev/null 2>&1; }

echo "Tools"
if has copilot; then ok "GitHub Copilot CLI $(copilot --version 2>/dev/null | head -1)"; else bad "GitHub Copilot CLI missing" "npm install -g @github/copilot"; fi
if has node; then
  major=$(node --version | sed -E 's/^v([0-9]+).*/\1/')
  case "$major" in 22|24) ok "Node.js $(node --version)";;
    *) warn "Node.js $(node --version) is not an LTS version Rayfin supports" "install Node.js 22 or 24 LTS";;
  esac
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

echo "Copilot skills"
plugins=$(copilot plugin list 2>/dev/null || true)
for p in "fabric-skills@fabric-collection" "powerbi-authoring@fabric-collection"; do
  if grep -q "$p" <<<"$plugins"; then
    v=$(grep -oE "$p \(v[0-9.]+\)" <<<"$plugins" | grep -oE '[0-9]+\.[0-9]+\.[0-9]+')
    ok "$p v$v"
    if [ "$p" = "fabric-skills@fabric-collection" ] && [ "$(printf '%s\n' "$v" "$TESTED_SKILLS" | sort -V | head -1)" != "$TESTED_SKILLS" ]; then
      warn "fabric-skills v$v is older than the tested v$TESTED_SKILLS" "in Copilot: /plugin update fabric-skills@fabric-collection"
    fi
  else bad "$p missing" "in Copilot: /plugin marketplace add microsoft/skills-for-fabric, then /plugin install $p"; fi
done
if grep -q "@powerbi-agentic-plugins" <<<"$plugins"; then
  warn "the archived powerbi-agentic-plugins bundle is installed" "it duplicates skills-for-fabric; remove it: copilot plugin uninstall powerbi@powerbi-agentic-plugins"
fi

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
