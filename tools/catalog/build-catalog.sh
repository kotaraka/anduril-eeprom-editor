#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Write the flasher widget's catalog to app/public/catalog/ (not committed):
# the anduril-webflasher catalog plus layout-only releases from the editor's maps.
#
#   tools/catalog/build-catalog.sh <anduril-webflasher checkout>
set -euo pipefail
SRC=$(cd "$1" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT="$HERE/../.."
python3 "$HERE/make-catalog.py" "$SRC/public" "$ROOT/app/src/data/maps.json" "$ROOT/app/public/catalog" \
  --history "$ROOT/tools/extract/forks-history.json"
