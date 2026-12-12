#!/usr/bin/env bash
# Extract EEPROM maps for every release tag (and trunk) of an Anduril repo.
# usage: run-all.sh <anduril git repo> <dfp dir> <out dir> [ref ...]
# The dfp dir holds attiny/, attiny1616/ and avrdd/ unpacked DFPs.
set -euo pipefail
REPO=$(realpath "$1"); DFP=$(realpath "$2"); OUT=$(realpath -m "$3"); shift 3
HERE=$(dirname "$(realpath "$0")")
mkdir -p "$OUT/raw"
if [ $# -gt 0 ]; then REFS=("$@"); else
  mapfile -t REFS < <(git -C "$REPO" tag -l 'r20*' --sort=creatordate)
fi
for ref in "${REFS[@]}"; do
  wt=$(mktemp -d)
  git -C "$REPO" worktree add -f --detach "$wt" "$ref" >/dev/null 2>&1
  mkdir -p "$wt/arch"; ln -sfn "$DFP" "$wt/arch/dfp"
  name=$ref
  if [ "$ref" = trunk ] || [[ "$ref" =~ ^[0-9a-f]{7,40}$ ]]; then
    name="trunk-$(git -C "$REPO" rev-parse --short=7 "$ref")"
  fi
  python3 "$HERE/extract.py" "$wt" "$name" "$OUT/raw/$name.json" || true
  git -C "$REPO" worktree remove --force "$wt"
done
