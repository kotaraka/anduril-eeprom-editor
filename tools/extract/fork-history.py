#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
Record every version of the default settings a fork's lights can carry.

A fork without release tags builds its lights from any commit, so a light's
defaults are those of whichever commit it was built from. The flasher widget
recognises a build by finding a layout's defaults in its flash, so the
catalog needs each version, not only the fork tip's.

For each fork in forks.json with a "history" section, every commit on its
branch since "since" is built for the listed models. Each distinct set of
defaults is assigned to the fork release (in the raw dir, from forks.py)
whose layout for that model is the same; defaults equal to that release's
own are left out. Output: {release id: [{model, commit, date, defaults}]}.

usage: fork-history.py <forks.json> <dfp dir> <raw dir> <out.json> [work dir]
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


def targets(raw):
    """model -> (layout fields as JSON, defaults) of one extract.py output."""
    j = json.load(open(raw))
    return {t['model']: (json.dumps(t['layout'], sort_keys=True), t['defaults'])
            for t in j['targets']}


def main():
    forks = json.load(open(sys.argv[1]))
    dfp = os.path.realpath(sys.argv[2])
    raw = sys.argv[3]
    out_path = sys.argv[4]
    work = sys.argv[5] if len(sys.argv) > 5 else tempfile.mkdtemp()
    out = {}
    for f in forks:
        h = f.get('history')
        if not h:
            continue
        # releases of the same fork, by the layout each has for a model
        releases = {g['id']: targets(os.path.join(raw, g['id'] + '.json'))
                    for g in forks if g['repo'] == f['repo']}
        src = os.path.join(work, f['id'] + '-history')
        if not os.path.isdir(src):
            git('clone', '-q', '-b', f['branch'], f['repo'], src)
        os.makedirs(os.path.join(src, 'arch'), exist_ok=True)
        commits = git('log', '--format=%H %cs', '--since=' + h['since'], cwd=src).splitlines()
        seen = set()
        variants = {}
        unplaced = []
        for line in reversed(commits):  # oldest first
            sha, date = line.split()
            git('checkout', '-q', '--force', sha, cwd=src)
            git('clean', '-qfdx', '-e', 'arch/dfp', cwd=src)
            link = os.path.join(src, 'arch', 'dfp')
            if not os.path.islink(link):
                os.symlink(dfp, link)
            res = os.path.join(work, '%s-%s.json' % (f['id'], sha[:7]))
            subprocess.run([sys.executable, os.path.join(HERE, 'extract.py'), src,
                            sha[:7], res, *f['models']], check=True, capture_output=True)
            for model, (layout, defaults) in targets(res).items():
                if (model, defaults) in seen:
                    continue
                seen.add((model, defaults))
                home = next((rid for rid, ts in releases.items()
                             if model in ts and ts[model][0] == layout), None)
                if home is None:
                    unplaced.append('%s@%s' % (model, sha[:7]))
                elif releases[home][model][1] != defaults:
                    variants.setdefault(home, []).append(
                        dict(model=model, commit=sha[:7], date=date, defaults=defaults))
            print('  %s %s' % (sha[:7], date), flush=True)
        if unplaced:
            print('  no release with the same layout: ' + ' '.join(unplaced))
        out.update(variants)
    json.dump(out, open(out_path, 'w'), indent=1)
    open(out_path, 'a').write('\n')
    print('defaults versions: ' + ', '.join('%s %d' % (k, len(v)) for k, v in out.items()))


if __name__ == '__main__':
    main()
