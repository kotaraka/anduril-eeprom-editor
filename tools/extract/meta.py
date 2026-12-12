#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
List the Anduril refs to extract and write releases.json.

usage: meta.py <anduril repo> <since YYYY-MM-DD> <releases.json> [trunk-branch]
Prints one ref per line: every r20* tag dated on/after <since>, then the
trunk branch if it has commits after the newest tag.
"""
import json
import subprocess
import sys

repo, since, out = sys.argv[1], sys.argv[2], sys.argv[3]
trunk = sys.argv[4] if len(sys.argv) > 4 else 'trunk'


def git(*a):
    return subprocess.check_output(['git', '-C', repo] + list(a), text=True).strip()


meta, refs = {}, []
for tag in git('tag', '-l', 'r20*', '--sort=creatordate').split():
    date = tag[1:11]
    if date < since:
        continue
    refs.append(tag)
    meta[tag] = dict(date=date, commit=git('rev-list', '-n1', tag)[:7], unreleased=False)

newest = refs[-1] if refs else None
ahead = int(git('rev-list', '--count', '%s..%s' % (newest, trunk))) if newest else 1
if ahead:
    sha = git('rev-parse', '--short=7', trunk)
    date = git('log', '-1', '--format=%ad', '--date=short', trunk)
    refs.append(trunk)
    meta['trunk-' + sha] = dict(date=date, commit=sha, unreleased=True)

json.dump(meta, open(out, 'w'), indent=1)
print('\n'.join(refs))
