#!/usr/bin/env bash
# Regenerate app/src/data/maps.json from an Anduril checkout
# (plus the unofficial forks listed in forks.json).
# usage: update-maps.sh <anduril git repo with tags> <dfp dir> [since]
# dfp dir: attiny1616/ and avrdd/ unpacked Microchip DFPs
set -euo pipefail
HERE=$(dirname "$(realpath "$0")")
ROOT=$(realpath "$HERE/../..")
REPO=$(realpath "$1"); DFP=$(realpath "$2"); SINCE=${3:-2023-01-01}
WORK=$(mktemp -d)
mapfile -t REFS < <(python3 "$HERE/meta.py" "$REPO" "$SINCE" "$HERE/releases.json")
echo "refs: ${REFS[*]}"
"$HERE/run-all.sh" "$REPO" "$DFP" "$WORK" "${REFS[@]}"
# unofficial forks: only the lights listed in forks.json
python3 "$HERE/forks.py" "$HERE/forks.json" "$DFP" "$WORK/raw" "$HERE/forks-meta.json" "$WORK"
python3 "$HERE/fork-history.py" "$HERE/forks.json" "$DFP" "$WORK/raw" "$HERE/forks-history.json" "$WORK"
python3 "$HERE/pack.py" "$WORK/raw" "$ROOT/app/src/data/maps.json" \
  --meta "$HERE/releases.json" --meta "$HERE/forks-meta.json"
