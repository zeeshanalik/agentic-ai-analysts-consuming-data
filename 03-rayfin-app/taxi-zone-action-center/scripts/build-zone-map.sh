#!/usr/bin/env bash
# Builds packages/frontend/src/assets/taxi-zones.topo.json from the NYC TLC taxi zones shapefile.
#
# Run once at development time from the app folder:   bash scripts/build-zone-map.sh
# The app bundles the result, so it never calls a map service, tile server or CDN at runtime.
#
# Source: NYC TLC taxi zones (NYC Open Data, public), https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip
# Steps:  reproject from NY State Plane (feet) to WGS84, merge the parts of zones that are split
#         over several records, simplify, keep LocationID, zone and borough, write TopoJSON (< 300 KB).
set -euo pipefail

cd "$(dirname "$0")/.."
work=node_modules/.cache/taxi-zones
out=packages/frontend/src/assets/taxi-zones.topo.json
mkdir -p "$work" "$(dirname "$out")"

if [ ! -f "$work/taxi_zones/taxi_zones.shp" ]; then
  curl -sSfL -o "$work/taxi_zones.zip" https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip
  unzip -o -q "$work/taxi_zones.zip" -d "$work"
fi

# mapshaper 0.8.5 is pinned so the output is reproducible.
npm exec --yes --package=mapshaper@0.8.5 -- mapshaper \
  -i "$work/taxi_zones/taxi_zones.shp" \
  -proj wgs84 \
  -dissolve LocationID copy-fields=zone,borough \
  -simplify 12% keep-shapes \
  -filter-fields LocationID,zone,borough \
  -rename-layers zones \
  -o "$out" format=topojson quantization=20000 force

ls -l "$out"
