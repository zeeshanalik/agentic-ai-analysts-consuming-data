#!/usr/bin/env bash
# Builds the presenter's demo workspace end to end: data, semantic model, report, data agent, the Rayfin app,
# the link that shows the app's targets in Power BI, and a QR code participants scan to join the app.
# Run it from your own clone, signed in to the tenant where the participants are (they open the app with
# their lab accounts). Safe to re-run.
#
# Usage: ./facilitator/setup-presenter.sh "<workspace name>" <capacity name>
#        Use F8 or larger for the demo workspace while the room uses the app.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WS="${1:?Usage: setup-presenter.sh \"<workspace name>\" <capacity name>}"
CAP="${2:?Usage: setup-presenter.sh \"<workspace name>\" <capacity name>}"
JOIN_PATH="${JOIN_PATH:-/join}"
cd "$ROOT"
mkdir -p _out

echo "==> 1/7 Data"
./00-setup/bootstrap.sh "$WS" "$CAP"
echo "==> 2/7 Semantic model"
./scripts/catchup-semantic-model.sh
echo "==> 3/7 Report"
./scripts/catchup-report.sh
echo "==> 4/7 Data agent"
python3 04-talk-to-your-data/create_data_agent.py
echo "==> 5/7 Rayfin app (a browser window may open for the Rayfin sign-in)"
./03-rayfin-app/deploy.sh | tee _out/deploy-app.log
URL=$(grep -oE 'Your app is live: https://[^ ]+' _out/deploy-app.log | awk '{print $NF}')
[ -n "$URL" ] || { echo "Could not read the app link from the deployment; see _out/deploy-app.log"; exit 1; }
echo "==> 6/7 Demo targets and actions"
(cd 03-rayfin-app/taxi-zone-action-center && node scripts/demo-data.mjs)
echo "==> 7/7 Targets in Power BI"
if [ -x 03-rayfin-app/close-the-loop/close-the-loop.sh ]; then
  ./03-rayfin-app/close-the-loop/close-the-loop.sh
else
  echo "03-rayfin-app/close-the-loop/close-the-loop.sh not found: skipping"
fi

JOIN="${URL%/}$JOIN_PATH"
uv run --quiet --with "segno>=1.6" python - "$JOIN" "$ROOT/_out/join-qr.png" <<'EOF'
import sys
import segno
qr = segno.make(sys.argv[1], error="m")
qr.save(sys.argv[2], scale=14, border=2)
qr.terminal(compact=True)
EOF
echo
echo "App:  $URL"
echo "Join: $JOIN   (QR code: _out/join-qr.png)"
echo "Next: share the app with the participants: see 03-rayfin-app/README.md."
