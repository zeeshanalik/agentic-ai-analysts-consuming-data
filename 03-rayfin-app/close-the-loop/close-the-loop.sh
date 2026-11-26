#!/usr/bin/env bash
# Close the loop: revenue targets saved in the Taxi Zone Action Center app show up in Power BI next to actual revenue.
#   1. OneLake shortcut TaxiLakehouse Tables/dbo/zone_target -> the app's SQL database table dbo.ZoneTargets (replicated to OneLake)
#   2. Table 'Zone Target' and the Targets measures in the deployed "NYC Taxi Analytics" model (only that workspace's copy)
#   3. Report "NYC Taxi Targets", live connected to that model
# Every step first reads what is deployed and changes only what is missing or different, so it is safe to re-run.
# Usage: ./03-rayfin-app/close-the-loop/close-the-loop.sh [--refresh] [--force]
#   --refresh  reframe the model at the end, so targets saved a moment ago show up right away
#   --force    re-apply the model definition and republish the report even when they look up to date
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
[ -f "$ROOT/lab.env" ] || { echo "lab.env not found: run ./00-setup/bootstrap.sh \"<workspace name>\" first."; exit 1; }
# shellcheck disable=SC1091
source "$ROOT/lab.env"

REFRESH=0; FORCE=0
for arg in "$@"; do
  case "$arg" in
    --refresh) REFRESH=1 ;;
    --force) FORCE=1 ;;
    *) echo "Usage: $0 [--refresh] [--force]"; exit 2 ;;
  esac
done

APP="Taxi Zone Action Center"; MODEL="NYC Taxi Analytics"; REPORT="NYC Taxi Targets"; SHORTCUT="zone_target"
WS="$FABRIC_WORKSPACE"; WSID="$FABRIC_WORKSPACE_ID"; LH="$TAXI_LAKEHOUSE_ID"
HELPER=(python3 "$HERE/close_the_loop.py")
WORK="$HERE/.work"
rm -rf "$WORK"; mkdir -p "$WORK"; trap 'rm -rf "$WORK"' EXIT

step() { printf '\n==> %s\n' "$*"; }
fail() { echo "ERROR: $*" >&2; exit 1; }
# Single value from a fab JMESPath query; empty when null.
value() { local out; out=$(fab "$@") || fail "fab $1 $2 failed"; out=$(printf '%s' "$out" | tr -d '"[:space:]'); [ "$out" = "null" ] && out=""; printf '%s' "$out"; }
# Field from a JSON document: jget '<json>' a.b.c
jget() { python3 -c 'import json,sys
d = json.loads(sys.argv[1])
for key in sys.argv[2].split("."):
    d = d.get(key) if isinstance(d, dict) else None
print("" if d is None else d)' "$1" "$2"; }

step "1/3 OneLake shortcut TaxiLakehouse/Tables/dbo/$SHORTCUT"
DB=$(value api "workspaces/$WSID/items" -P "type=SQLDatabase" -q "text.value[?displayName=='$APP'].id | [0]")
[ -n "$DB" ] || fail "SQL database '$APP' not found in '$WS'. Deploy the app first: ./03-rayfin-app/deploy.sh"
LISTING=$(fab ls --json "$WS.Workspace/$APP.SQLDatabase/Tables/dbo") || fail "cannot list the tables of the app's SQL database"
SOURCE_TABLE=$(python3 -c 'import json,sys
names = [d["name"] for d in json.loads(sys.argv[1])["result"]["data"]]
print(next((n for n in names if n.lower() in ("zonetargets", "zonetarget")), ""))' "$LISTING")
[ -n "$SOURCE_TABLE" ] || fail "table ZoneTargets not found in OneLake for the app's SQL database $DB"
TARGET_PATH="Tables/dbo/$SOURCE_TABLE"
echo "app SQL database $DB, replicated table $TARGET_PATH"

SC_URL="workspaces/$WSID/items/$LH/shortcuts/Tables/dbo/$SHORTCUT"
CURRENT=$(fab api "$SC_URL" -q "{status: status_code, target: text.target.oneLake}") || fail "cannot read shortcut $SHORTCUT"
WANT="$WSID|$DB|$TARGET_PATH"
HAVE="$(jget "$CURRENT" target.workspaceId)|$(jget "$CURRENT" target.itemId)|$(jget "$CURRENT" target.path)"
if [ "$(jget "$CURRENT" status)" = "200" ] && [ "$HAVE" = "$WANT" ]; then
  echo "unchanged: $SHORTCUT already points at $TARGET_PATH"
else
  if [ "$(jget "$CURRENT" status)" = "200" ]; then
    echo "re-pointing $SHORTCUT (was $HAVE)"
    fab api -X delete "$SC_URL" -q status_code >/dev/null || fail "cannot delete the old shortcut"
  fi
  BODY="{\"path\":\"Tables/dbo\",\"name\":\"$SHORTCUT\",\"target\":{\"oneLake\":{\"workspaceId\":\"$WSID\",\"itemId\":\"$DB\",\"path\":\"$TARGET_PATH\"}}}"
  STATUS=$(value api -X post "workspaces/$WSID/items/$LH/shortcuts" -i "$BODY" -q status_code)
  [ "$STATUS" = "201" ] || [ "$STATUS" = "200" ] || fail "creating the shortcut failed (HTTP $STATUS)"
  echo "created: Tables/dbo/$SHORTCUT -> $APP/$TARGET_PATH"
fi

step "2/3 Table 'Zone Target' and the Targets measures in '$MODEL'"
DS=$(value api -A powerbi "groups/$WSID/datasets" -q "text.value[?name=='$MODEL'].id | [0]")
[ -n "$DS" ] || fail "semantic model '$MODEL' not found. Run ./scripts/catchup-semantic-model.sh first."
RC=1
if [ "$FORCE" = 0 ]; then set +e; "${HELPER[@]}" model-check "$WSID" "$DS"; RC=$?; set -e; fi
case "$RC" in
  0) echo "unchanged: model $DS already has 'Zone Target' and the Targets measures" ;;
  1)
    echo "exporting the model definition (1-2 minutes on F2)"
    fab export "$WS.Workspace/$MODEL.SemanticModel" -o "$WORK" -f >/dev/null || fail "export of '$MODEL' failed"
    PATCH=$("${HELPER[@]}" model-patch "$WORK/$MODEL.SemanticModel")
    if [ "$PATCH" = "changed" ]; then
      echo "importing the extended definition (1-4 minutes on F2)"
      fab import "$WS.Workspace/$MODEL.SemanticModel" -i "$WORK/$MODEL.SemanticModel" -f >/dev/null || fail "import of '$MODEL' failed"
    else
      echo "the definition already has the additions"
    fi
    printf 'refresh (reframe): '; "${HELPER[@]}" refresh "$WSID" "$DS" || fail "refresh failed: open the model's refresh history in Fabric"
    "${HELPER[@]}" model-check "$WSID" "$DS" || fail "the model still differs from ./model after the import"
    echo "existing totals:"
    "${HELPER[@]}" totals "$WSID" "$DS" || fail "Trips or Revenue changed: compare the model with 01-semantic-model/model-spec.md"
    REFRESH=0
    ;;
  *) fail "could not read model $DS (see the message above)" ;;
esac

step "3/3 Report '$REPORT'"
"${HELPER[@]}" report-render "$WORK/rendered" "$WS" "$DS" >/dev/null
RENDERED="$WORK/rendered/$REPORT.Report"
if command -v powerbi-report-author >/dev/null 2>&1; then
  ERRORS=$(powerbi-report-author validate "$RENDERED" | python3 -c 'import json,sys; print(json.load(sys.stdin)["data"]["errorCount"])')
  [ "$ERRORS" = "0" ] || fail "powerbi-report-author validate found $ERRORS errors in $RENDERED"
  echo "validated: 0 errors"
fi
RID=$(value api "workspaces/$WSID/reports" -q "text.value[?displayName=='$REPORT'].id | [0]")
PUBLISH=1
if [ -n "$RID" ] && [ "$FORCE" = 0 ]; then
  mkdir -p "$WORK/deployed"
  fab export "$WS.Workspace/$REPORT.Report" -o "$WORK/deployed" -f >/dev/null || fail "export of '$REPORT' failed"
  if "${HELPER[@]}" report-same "$WORK/deployed/$REPORT.Report" "$RENDERED"; then
    echo "unchanged: report $RID matches the template"
    PUBLISH=0
  fi
fi
if [ "$PUBLISH" = 1 ]; then
  fab import "$WS.Workspace/$REPORT.Report" -i "$RENDERED" -f >/dev/null || fail "publishing '$REPORT' failed"
  RID=$(value api "workspaces/$WSID/reports" -q "text.value[?displayName=='$REPORT'].id | [0]")
  echo "published: report $RID bound to model $DS"
fi

if [ "$REFRESH" = 1 ]; then
  step "Reframing '$MODEL' on the latest targets"
  "${HELPER[@]}" refresh "$WSID" "$DS" || fail "refresh failed"
fi
echo "targets in the model now: $("${HELPER[@]}" targets "$WSID" "$DS")"
echo "Open the report: https://app.powerbi.com/groups/$WSID/reports/$RID"
