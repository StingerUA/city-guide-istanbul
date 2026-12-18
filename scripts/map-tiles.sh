#!/usr/bin/env bash
# Builds City Guide's own map from the free Protomaps daily world build (OpenStreetMap data, ODbL)
# and uploads it to the city-guide-media R2 bucket, which worker.ts serves under /map/:
#
#   map/turkey-YYYYMMDD.pmtiles    all of Türkiye and its neighbours, zoom 0–10 (cities, roads, borders)
#   map/istanbul-YYYYMMDD.pmtiles  İstanbul and surroundings, zoom 10–15 (every street, building, POI)
#   map/manifest.json              names the current pair; the app reads it (lib/map-config.ts)
#
# Usage:  scripts/map-tiles.sh             build and upload
#         scripts/map-tiles.sh --dry-run   only print what would be downloaded
#         scripts/map-tiles.sh --no-upload build into ./map-out and stop
#
# Needs: pmtiles (github.com/protomaps/go-pmtiles), curl, jq. Upload: CLOUDFLARE_API_TOKEN and
# CLOUDFLARE_ACCOUNT_ID (wrangler, files up to 300 MiB) — or R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY
# (R2's S3 API through the aws CLI, any size). Runs monthly in .github/workflows/map-tiles.yml.
set -euo pipefail

TURKEY_BBOX=${TURKEY_BBOX:-25.0,34.4,45.2,42.6}       # Türkiye, Cyprus, the Aegean islands, the borders
TURKEY_MAXZOOM=${TURKEY_MAXZOOM:-10}
ISTANBUL_BBOX=${ISTANBUL_BBOX:-27.80,40.70,30.05,41.70} # the whole province plus Gebze and the coasts
DETAIL_MINZOOM=${DETAIL_MINZOOM:-$TURKEY_MAXZOOM}
DETAIL_MAXZOOM=15                                      # Protomaps builds stop at 15; MapLibre zooms on
BUCKET=${MAP_BUCKET:-city-guide-media}
OUT=${MAP_OUT:-map-out}
WRANGLER_LIMIT=$((290 * 1024 * 1024))

mode=upload
case "${1:-}" in
  --dry-run) mode=dry ;;
  --no-upload) mode=local ;;
  '') ;;
  *) echo "Unknown option: $1" >&2; exit 2 ;;
esac

for tool in pmtiles curl jq; do
  command -v "$tool" >/dev/null || { echo "Missing tool: $tool" >&2; exit 1; }
done

# 1. The newest daily build (they appear once a day; look back a week).
build=''
for days in 0 1 2 3 4 5 6 7; do
  candidate=$(date -u -d "-$days day" +%Y%m%d)
  if curl -sfI "https://build.protomaps.com/$candidate.pmtiles" >/dev/null; then build=$candidate; break; fi
done
[ -n "$build" ] || { echo 'No Protomaps build found in the last 8 days.' >&2; exit 1; }
source_url="https://build.protomaps.com/$build.pmtiles"
echo "Protomaps build: $build"

# 2. The app's styles (@protomaps/basemaps 5) expect basemap tiles of schema version 4.
schema=$(pmtiles show "$source_url" --metadata | jq -r '.version // empty')
echo "Basemap schema: ${schema:-unknown}"
case "$schema" in
  4.*) ;;
  *) echo "Unexpected basemap schema '$schema': update @protomaps/basemaps before building." >&2; exit 1 ;;
esac

mkdir -p "$OUT"
turkey="turkey-$build.pmtiles"
istanbul="istanbul-$build.pmtiles"
dry=()
[ "$mode" = dry ] && dry=(--dry-run)

# 3. Cut the two archives (only the needed byte ranges are downloaded).
pmtiles extract "$source_url" "$OUT/$turkey" --bbox="$TURKEY_BBOX" \
  --maxzoom="$TURKEY_MAXZOOM" --download-threads=8 "${dry[@]}"
pmtiles extract "$source_url" "$OUT/$istanbul" --bbox="$ISTANBUL_BBOX" \
  --minzoom="$DETAIL_MINZOOM" --maxzoom="$DETAIL_MAXZOOM" --download-threads=8 "${dry[@]}"
[ "$mode" = dry ] && exit 0

ls -l "$OUT/$turkey" "$OUT/$istanbul"
# An extract that starts above zoom 0 keeps the world's centre zoom (0), which verify rejects:
# move the centre zoom into the archive's own zoom range.
for file in "$OUT/$turkey" "$OUT/$istanbul"; do
  pmtiles show "$file" --header-json \
    | jq '.center[2] = ([([.center[2], .minzoom] | max), .maxzoom] | min)' > "$OUT/header.json"
  pmtiles edit "$file" --header-json "$OUT/header.json"
  pmtiles verify "$file"
done

jq -n --arg build "$build" --arg schema "$schema" --arg turkey "$turkey" --arg istanbul "$istanbul" \
  --argjson minzoom "$DETAIL_MINZOOM" --argjson maxzoom "$DETAIL_MAXZOOM" --argjson tmaxzoom "$TURKEY_MAXZOOM" \
  --arg tbox "$TURKEY_BBOX" --arg ibox "$ISTANBUL_BBOX" '{
    version: 1, build: $build, schema: $schema,
    turkey: {file: $turkey, minzoom: 0, maxzoom: $tmaxzoom, bbox: ($tbox | split(",") | map(tonumber))},
    istanbul: {file: $istanbul, minzoom: $minzoom, maxzoom: $maxzoom, bbox: ($ibox | split(",") | map(tonumber))},
    attribution: "© OpenStreetMap contributors (ODbL), Protomaps"
  }' > "$OUT/manifest.json"
cat "$OUT/manifest.json"
[ "$mode" = local ] && exit 0

# 4. Upload: archives first, the manifest last, so the app never points at a missing file.
use_s3=false
if [ -n "${R2_ACCESS_KEY_ID:-}" ] && [ -n "${R2_SECRET_ACCESS_KEY:-}" ]; then use_s3=true; fi
: "${CLOUDFLARE_ACCOUNT_ID:?Set CLOUDFLARE_ACCOUNT_ID}"
if ! $use_s3; then : "${CLOUDFLARE_API_TOKEN:?Set CLOUDFLARE_API_TOKEN (or R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY)}"; fi
endpoint="https://$CLOUDFLARE_ACCOUNT_ID.r2.cloudflarestorage.com"

r2_put() { # file key content-type cache-control
  if $use_s3; then
    AWS_ACCESS_KEY_ID=$R2_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY=$R2_SECRET_ACCESS_KEY AWS_DEFAULT_REGION=auto \
      aws s3 cp "$1" "s3://$BUCKET/$2" --endpoint-url "$endpoint" --content-type "$3" --cache-control "$4" --only-show-errors
  else
    if [ "$(stat -c %s "$1")" -gt "$WRANGLER_LIMIT" ]; then
      echo "$1 is larger than wrangler's 300 MiB upload limit." >&2
      echo 'Add R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY (an R2 API token) as secrets, or narrow ISTANBUL_BBOX.' >&2
      exit 1
    fi
    npx --yes wrangler@4 r2 object put "$BUCKET/$2" --file "$1" --content-type "$3" --cache-control "$4" --remote
  fi
}
r2_get() { # key file
  if $use_s3; then
    AWS_ACCESS_KEY_ID=$R2_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY=$R2_SECRET_ACCESS_KEY AWS_DEFAULT_REGION=auto \
      aws s3 cp "s3://$BUCKET/$1" "$2" --endpoint-url "$endpoint" --only-show-errors
  else
    npx --yes wrangler@4 r2 object get "$BUCKET/$1" --file "$2" --remote
  fi
}
r2_delete() { # key
  if $use_s3; then
    AWS_ACCESS_KEY_ID=$R2_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY=$R2_SECRET_ACCESS_KEY AWS_DEFAULT_REGION=auto \
      aws s3 rm "s3://$BUCKET/$1" --endpoint-url "$endpoint" --only-show-errors
  else
    npx --yes wrangler@4 r2 object delete "$BUCKET/$1" --remote
  fi
}

# The archives the app uses now stay one more month (open pages may still read them);
# the pair before them is removed.
old=()
if r2_get map/manifest.json "$OUT/previous-manifest.json" >/dev/null 2>&1; then
  mapfile -t old < <(jq -r '(.previous // [])[]' "$OUT/previous-manifest.json" | grep -E '^[a-z]{3,20}-[0-9]{8}\.pmtiles$' || true)
  current=$(jq -c '[.turkey.file, .istanbul.file]' "$OUT/previous-manifest.json")
else
  current='[]'
fi
jq --argjson previous "$current" '.previous = ($previous - [.turkey.file, .istanbul.file])' \
  "$OUT/manifest.json" > "$OUT/manifest.next.json" && mv "$OUT/manifest.next.json" "$OUT/manifest.json"

archive_cache='public, max-age=31536000, immutable'
r2_put "$OUT/$turkey" "map/$turkey" application/vnd.pmtiles "$archive_cache"
r2_put "$OUT/$istanbul" "map/$istanbul" application/vnd.pmtiles "$archive_cache"
r2_put "$OUT/manifest.json" map/manifest.json application/json 'public, max-age=300'
echo "Uploaded map build $build to $BUCKET/map/."

for file in "${old[@]}"; do
  if ! jq -e --arg f "$file" '[.turkey.file, .istanbul.file] + (.previous // []) | index($f)' "$OUT/manifest.json" >/dev/null; then
    r2_delete "map/$file" && echo "Removed old map/$file" || echo "Could not remove map/$file (remove it by hand)"
  fi
done
