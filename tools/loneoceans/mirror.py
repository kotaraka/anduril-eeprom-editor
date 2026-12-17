#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
Mirror Loneoceans' published Anduril firmware into Reforge's own site, for the
Automatic Firmware Update's "Continue with latest: Loneoceans" choice.

Loneoceans publishes .hex files for his Lume drivers on his own page; his
GitHub repo holds no compiled firmware, and builds of his repo don't match his
files byte for byte, so Reforge serves copies of his files instead.

For every .hex linked on the page:
  - the model number and the version string come from inside the file (never
    from the page or the file name, which have been inconsistent);
  - the build is recognised by its default settings, which Anduril keeps in the
    flash: they must appear exactly once, and match the defaults of a
    Loneoceans layout in Reforge's maps (maps.json) or of a commit recorded in
    forks-history.json. Several of his files were built from uncommitted
    changes, so the commit in the version string is not trusted for this;
  - "release" is the Loneoceans release in the maps whose layout the file has,
    "defaults" its default settings as found in the file;
  - per model, only the newest published file is mirrored. A newest file that
    is not recognised is not offered; the copy mirrored before stays.

Nothing changes when the page can't be read or lists no firmware.

Output, in <out dir>: the mirrored .hex files and index.json:
  {"page", "checked", "commits": {hash7: date}, "firmware": [...], "skipped": [...]}

usage: mirror.py <maps.json> <forks-history.json> <loneoceans git checkout> <out dir>
                 [--page URL] [--hex-dir DIR (use these files, not the page)]
"""
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request

PAGE = 'https://loneoceans.com/labs/lume/'
SINCE = '2023-01-01'
UA = {'User-Agent': 'Kotaraks-Anduril-Config-Reforge-mirror (+https://reforge.kotarak.net/)'}


def fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def load_hex(text):
    """Intel HEX text -> flash image bytes (gaps 0xFF). Raises ValueError on bad input."""
    mem, base = {}, 0
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if not line.startswith(':'):
            raise ValueError('not Intel HEX')
        b = bytes.fromhex(line[1:])
        if len(b) < 5 or len(b) != b[0] + 5 or sum(b) & 0xff:
            raise ValueError('bad Intel HEX record')
        n, addr, typ, data = b[0], (b[1] << 8) | b[2], b[3], b[4:4 + b[0]]
        if typ == 0:
            for i, v in enumerate(data):
                mem[base + addr + i] = v
        elif typ == 2:
            base = int.from_bytes(data, 'big') << 4
        elif typ == 4:
            base = int.from_bytes(data, 'big') << 16
        elif typ == 1:
            break
    if not mem:
        raise ValueError('empty')
    return bytes(mem.get(i, 0xff) for i in range(max(mem) + 1))


def version_of(flash):
    """(model, build) from the version string, e.g. ('0283', '0.584d524')."""
    found = re.findall(rb'(\d{4})\.(0\.[0-9a-f]{7,40}|\d{4}-\d{2}-\d{2}[0-9+#]*)\x00', flash)
    return (found[0][0].decode(), found[0][1].decode()) if len(found) == 1 else (None, None)


def candidates(maps, history):
    """model -> [(release ref, commit, layout key, defaults bytes)] of every Loneoceans build Reforge knows."""
    out = {}
    lo = [r for r in maps['releases'] if r.get('unofficial') and 'loneoceans' in (r.get('repo') or '')]
    for r in lo:
        for t in r['targets']:
            out.setdefault(t['model'], []).append((r['ref'], r['commit'], t['layout'], bytes.fromhex(t['defaults'])))
    for r in lo:
        for v in history.get(r['ref'], []):
            t = next((t for t in r['targets'] if t['model'] == v['model']), None)
            if t:
                out.setdefault(v['model'], []).append((r['ref'], v['commit'], t['layout'], bytes.fromhex(v['defaults'])))
    return out


def recognise(flash, model, cands):
    """The one known build whose defaults are in this flash, or (None, reason)."""
    hits = [c for c in cands.get(model, []) if flash.count(c[3]) == 1]
    if not hits:
        return None, 'its default settings match no Loneoceans build in Reforge\'s maps'
    if len({(c[2], c[3]) for c in hits}) > 1:
        return None, 'its default settings match more than one Loneoceans layout'
    return hits[0], None


def main():
    args = sys.argv[1:]
    opt = {}
    for k in ('--page', '--hex-dir'):
        if k in args:
            i = args.index(k)
            opt[k] = args[i + 1]
            del args[i:i + 2]
    maps_path, history_path, repo, out_dir = args
    page = opt.get('--page', PAGE)
    maps = json.load(open(maps_path))
    history = json.load(open(history_path))
    cands = candidates(maps, history)
    commits = dict(line.split() for line in subprocess.run(
        ['git', 'log', '--all', '--format=%h %cs', '--abbrev=7', '--since=' + SINCE],
        cwd=repo, check=True, capture_output=True, text=True).stdout.splitlines())

    # the files: from the page, or (testing) a local folder
    files = {}
    if '--hex-dir' in opt:
        for f in sorted(os.listdir(opt['--hex-dir'])):
            if f.endswith('.hex'):
                files[f] = open(os.path.join(opt['--hex-dir'], f), 'rb').read()
    else:
        html = fetch(page).decode('utf-8', 'replace')
        links = sorted({urllib.parse.urljoin(page, h) for h in re.findall(r'href=["\']([^"\']+\.hex)["\']', html, re.I)})
        print('%d .hex links on %s' % (len(links), page))
        for url in links:
            name = urllib.parse.unquote(url.rsplit('/', 1)[1])
            try:
                files[name] = fetch(url)
            except Exception as e:  # noqa: BLE001 - one bad link must not stop the rest
                print('  could not download %s: %s' % (name, e))
    if not files:
        sys.exit('no firmware found: nothing changed')

    index_path = os.path.join(out_dir, 'index.json')
    old = json.load(open(index_path)) if os.path.exists(index_path) else {'firmware': []}
    old_by_model = {f['model']: f for f in old['firmware']}

    # newest published file per model (the date in the file name, as he names them)
    seen, skipped = {}, []
    for name, data in files.items():
        try:
            flash = load_hex(data.decode('ascii'))
        except (ValueError, UnicodeDecodeError) as e:
            skipped.append(dict(file=name, reason='not a firmware file (%s)' % e))
            continue
        model, version = version_of(flash)
        if not model:
            skipped.append(dict(file=name, reason='no single version string in the firmware'))
            continue
        m = re.search(r'(\d{4}-\d{2}-\d{2})\.hex$', name)
        published = m.group(1) if m else ''
        item = dict(file=name, model=model, version=version, published=published, data=data, flash=flash)
        prev = seen.get(model)
        if prev and (prev['published'], prev['version']) >= (published, version):
            skipped.append(dict(file=name, model=model, reason='a newer file for this model is published'))
            continue
        if prev:
            skipped.append(dict(file=prev['file'], model=model, reason='a newer file for this model is published'))
        seen[model] = item

    firmware = []
    for model, it in sorted(seen.items()):
        hit, why = recognise(it['flash'], model, cands)
        if not hit:
            keep = old_by_model.get(model)
            skipped.append(dict(file=it['file'], model=model, reason=why + (
                '; the copy mirrored before (%s) is kept' % keep['file'] if keep else '')))
            if keep:
                firmware.append(keep)
            continue
        ref, _, _, defaults = hit
        label = it['version'][2:9] if it['version'].startswith('0.') else ''
        firmware.append(dict(
            model=model, file=it['file'], published=it['published'] or commits.get(label, ''),
            version=it['version'], versionDate=commits.get(label, ''), release=ref, defaults=defaults.hex(),
            sha256=hashlib.sha256(it['data']).hexdigest(), size=len(it['data'])))
        print('  %s %s: %s, layout of %s' % (model, it['file'], it['version'], ref))
    for s in skipped:
        s.pop('data', None)
        s.pop('flash', None)
        print('  skipped %s: %s' % (s['file'], s['reason']))

    # write: the chosen files, and nothing else
    os.makedirs(out_dir, exist_ok=True)
    keep = {f['file'] for f in firmware}
    for f in firmware:
        path = os.path.join(out_dir, f['file'])
        if f['file'] in files and f['model'] in seen and seen[f['model']]['file'] == f['file']:
            open(path, 'wb').write(files[f['file']])
    for f in os.listdir(out_dir):
        if f.endswith('.hex') and f not in keep:
            os.remove(os.path.join(out_dir, f))
    changed = [f for f in firmware if old_by_model.get(f['model'], {}).get('sha256') != f['sha256']]
    index = dict(page=page, checked=datetime.date.today().isoformat(), commits=commits,
                 firmware=firmware, skipped=sorted(skipped, key=lambda s: s['file']))
    # keep the file unchanged (no "checked" bump) when nothing else changed, so a quiet day makes no commit
    if os.path.exists(index_path):
        prev = json.load(open(index_path))
        if {k: v for k, v in prev.items() if k != 'checked'} == {k: v for k, v in index.items() if k != 'checked'}:
            print('mirror unchanged')
            return
    json.dump(index, open(index_path, 'w'), indent=1)
    open(index_path, 'a').write('\n')
    print('%d firmware files mirrored (%d new or changed), %d skipped' % (len(firmware), len(changed), len(skipped)))


if __name__ == '__main__':
    main()
