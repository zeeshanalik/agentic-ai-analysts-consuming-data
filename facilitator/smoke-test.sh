#!/usr/bin/env bash
# Smoke test for facilitators: runs the whole lab unattended in a fresh clone, the way a participant does,
# and prints a table with time, AI credits and checkpoint results per step. Run it before each session
# date: it takes about 20 minutes and uses about 100 to 230 AI credits, depending on the model.
#
# Usage:  ./facilitator/smoke-test.sh "<test workspace name>" <capacity name> [model]
# Needs:  the tools from the handout, signed in to the lab tenant (az, fab, copilot).
#         KEEP=1 keeps the test workspace for inspection.
#
# The prompts come from README.md, and the Fabric skills from the version pinned in
# .github/copilot/settings.json, so the test always matches the handout.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WS="${1:?Usage: smoke-test.sh \"<test workspace name>\" <capacity name> [model]}"
CAP="${2:?Usage: smoke-test.sh \"<test workspace name>\" <capacity name> [model]}"
MODEL="${3:-}"
TMP="$(mktemp -d)"
LOGS="$ROOT/_out/smoke-test-$(date +%Y%m%d-%H%M)"; mkdir -p "$LOGS"
SUMMARY="$LOGS/summary.tsv"

REF=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["extraKnownMarketplaces"]["fabric-lab"]["source"]["ref"])' "$ROOT/.github/copilot/settings.json")
echo "==> Fabric skills $REF, lab branch $(git -C "$ROOT" rev-parse --abbrev-ref HEAD), logs in $LOGS"
git clone -q --depth 1 --branch "$REF" https://github.com/microsoft/skills-for-fabric "$TMP/skills" || { echo "Could not clone skills-for-fabric $REF"; exit 1; }
git clone -q "$ROOT" "$TMP/lab" || { echo "Could not clone the lab"; exit 1; }

# The handout's prompts, in order: the text blocks that start a challenge.
PROMPTS=()
while IFS= read -r line; do PROMPTS+=("$line"); done < <(python3 - "$ROOT/README.md" <<'EOF'
import re, sys
blocks = re.findall(r"```text\n(.*?)\n```", open(sys.argv[1], encoding="utf-8").read(), re.S)
starts = ("Build the NYC Taxi Analytics", "Make NYC Taxi Analytics", "Build the NYC Taxi Operations", "Among pickup zones")
for start in starts:
    print(" ".join(next(b for b in blocks if b.strip().startswith(start)).split()))
EOF
)
[ "${#PROMPTS[@]}" -eq 4 ] || { echo "Could not read the four prompts from README.md"; exit 1; }

export COPILOT_PLUGIN_DIR_ONLY=true COPILOT_AUTO_UPDATE=false
COPILOT_ARGS=(--plugin-dir "$TMP/skills/plugins/fabric-skills" --plugin-dir "$TMP/skills/plugins/powerbi-authoring"
  --disable-mcp-server powerbi-modeling-mcp --no-ask-user --allow-all)
[ -n "$MODEL" ] && COPILOT_ARGS+=(--model "$MODEL")

printf "step\texit\tseconds\tAI credits\tPASS\tCHECK\tFAIL\n" > "$SUMMARY"
step() {  # step <name> <command...>
  local name="$1"; shift
  local start; start=$(date +%s)
  "$@" > "$LOGS/$name.log" 2>&1
  local rc=$?
  local credits; credits=$(grep -aoE 'AI Credits [0-9.]+' "$LOGS/$name.log" | tail -1 | awk '{print $3}')
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\n" "$name" "$rc" "$(( $(date +%s) - start ))" "${credits:--}" \
    "$(grep -acE '\| *PASS *\|' "$LOGS/$name.log")" "$(grep -acE '\| *CHECK *\|' "$LOGS/$name.log")" \
    "$(grep -acE '\| *FAIL *\|' "$LOGS/$name.log")" | tee -a "$SUMMARY"
}

cd "$TMP/lab" || exit 1
step bootstrap ./00-setup/bootstrap.sh "$WS" "$CAP"
step model copilot -p "${PROMPTS[0]}" "${COPILOT_ARGS[@]}"
step ai-ready copilot -p "${PROMPTS[1]}" "${COPILOT_ARGS[@]}"
step report copilot -p "${PROMPTS[2]}" "${COPILOT_ARGS[@]}"
step question copilot -p "${PROMPTS[3]}" "${COPILOT_ARGS[@]}"
step data-agent python3 04-talk-to-your-data/create_data_agent.py
if [ "${KEEP:-0}" != "1" ]; then
  step cleanup ./scripts/cleanup.sh -y
  step remove-workspace fab rm "$WS.Workspace" -f
fi
rm -rf "$TMP"

echo
column -t -s $'\t' "$SUMMARY"
if awk -F'\t' 'NR > 1 && ($2 != 0 || $7 > 0) { bad = 1 } END { exit !bad }' "$SUMMARY"; then
  echo "Some steps failed: see $LOGS"; exit 1
fi
echo "All steps passed. Logs: $LOGS"
