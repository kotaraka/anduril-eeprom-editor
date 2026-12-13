#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
Extract maps for selected lights from unofficial Anduril forks.

Each fork in forks.json is cloned at the tip of its branch (or at "commit",
for an older layout of the same fork) and only the listed models are built.  The result goes into <raw dir>/<id>.json with
ref = id, and the fork's commit and date into forks-meta.json, which
pack.py reads alongside releases.json.

usage: forks.py <forks.json> <dfp dir> <raw dir> <forks-meta.json> [work dir]
"""
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.realpath(__file__))


def git(*args, cwd=None):
    return subprocess.run(['git', *args], cwd=cwd, check=True,
                          capture_output=True, text=True).stdout.strip()


def main():
    forks = json.load(open(sys.argv[1]))
    dfp = os.path.realpath(sys.argv[2])
    raw = sys.argv[3]
    meta_out = sys.argv[4]
    work = sys.argv[5] if len(sys.argv) > 5 else tempfile.mkdtemp()
    os.makedirs(raw, exist_ok=True)
    meta = {}
    for f in forks:
        src = os.path.join(work, f['id'])
        if not os.path.isdir(src):
            if f.get('commit'):
                os.makedirs(src)
                git('init', '-q', cwd=src)
                git('fetch', '-q', '--depth', '1', f['repo'], f['commit'], cwd=src)
                git('checkout', '-q', 'FETCH_HEAD', cwd=src)
            else:
                git('clone', '-q', '--depth', '1', '-b', f['branch'], f['repo'], src)
        os.makedirs(os.path.join(src, 'arch'), exist_ok=True)
        link = os.path.join(src, 'arch', 'dfp')
        if not os.path.islink(link):
            os.symlink(dfp, link)
        commit = git('rev-parse', '--short=7', 'HEAD', cwd=src)
        date = git('log', '-1', '--format=%cs', cwd=src)
        out = os.path.join(raw, f['id'] + '.json')
        subprocess.run([sys.executable, os.path.join(HERE, 'extract.py'),
                        src, f['id'], out, *f['models']], check=True)
        got = {t['model'] for t in json.load(open(out))['targets']}
        lost = [m for m in f['models'] if m not in got]
        if lost:
            print('  %s: not built: %s' % (f['id'], ' '.join(lost)))
        meta[f['id']] = dict(date=date, commit=commit, unreleased=False,
                             unofficial=True, label=f['label'],
                             short=f.get('short', f['id']), repo=f['repo'])
    json.dump(meta, open(meta_out, 'w'), indent=2)
    open(meta_out, 'a').write('\n')


if __name__ == '__main__':
    main()
