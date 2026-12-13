#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Build zeroflow's <anduril-light> widget (MIT) from a checkout of
# kotaraka/anduril-webflasher and vendor it into the editor.
#
#   tools/widget/update-widget.sh <anduril-webflasher checkout> [--dev <out dir>]
#
# --dev builds a development variant instead (with the widget's fake lights,
# ?fake=... in the page URL), for local tests only; it is never committed.
set -euo pipefail
SRC=$(cd "$1" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
OUT="$HERE/../../app/src/vendor/anduril-light"
cd "$SRC"
[ -d node_modules ] || npm ci --ignore-scripts --no-audit --no-fund
if [ "${2:-}" = "--dev" ]; then
  NODE_ENV=development npx vite build -c vite.widget.config.ts --mode development --outDir "$3" --emptyOutDir
  exit 0
fi
npx vite build -c vite.widget.config.ts
mkdir -p "$OUT"
# MIT requires the notice in every copy: keep it at the top of the module
# (a /*! comment, which the minifier keeps in the site and portable builds)
{ printf '/*!\n * <anduril-light> from %s (anduril-webflasher)\n *\n' "$(git remote get-url origin)"
  sed 's/^/ * /; s/ *$//' LICENSE
  printf ' */\n'
  cat dist/widget/v1/anduril-light.js; } > "$OUT/anduril-light.js"
cp LICENSE "$OUT/LICENSE"
# the deploy workflow builds the catalog from this same commit
printf 'repo %s\ncommit %s\ndate %s\n' \
  "$(git remote get-url origin)" "$(git rev-parse HEAD)" "$(git log -1 --format=%cs)" > "$OUT/SOURCE"
cat "$OUT/SOURCE"
