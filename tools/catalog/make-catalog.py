#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
Build the flasher widget's catalog for the editor.

The <anduril-light> widget (zeroflow/anduril-webflasher, MIT) identifies a
light by its firmware: a flash identical to a release hex, or the build's
default settings found in the flash ("layout-only" releases). Its own catalog
covers a few releases. This script copies that catalog and adds a layout-only
release for every other release in the editor's maps (and the unofficial
forks), so the widget can read and write those lights too.

usage: make-catalog.py <upstream public/> <maps.json> <out dir> [--history <forks-history.json>] [--check]
  --history  older default settings of fork lights (fork-history.py): each commit's
             versions become a layout-only release <fork release>-<commit>
  --check    also rebuild the releases the upstream catalog has and compare
"""
import json
import os
import shutil
import sys

UPDI = {'attiny1616', 'avr32dd20'}
SENTINELS = {'strobe_mode_END', 'aux_num_modes_e', 'aux_rgb_num_colors_e'}


def field_type(esize, signed):
    if esize == 2:
        return 'u16'
    return 'i8' if signed else 'u8'


# a fact list is only included when the build stores a setting that uses it
FACT_FIELDS = (
    ('channel_modes', 'channelModes', ('channel_mode',)),
    ('strobe_modes', 'strobeModes', ('strobe_type',)),
    ('aux_patterns', 'auxPatterns', ('rgb_led_off_mode', 'auxrgb_off_mode', 'aux1_mode', 'indicator_led_mode', 'button_led_off_mode')),
    ('aux_colors', 'auxColours', ('rgb_led_off_mode', 'auxrgb_off_mode')),
)


def facts_of(traits, field_names):
    v, e = traits.get('values', {}), traits.get('enums', {})
    items = lambda k: [{'name': n, 'value': x} for n, x in e.get(k, []) if n not in SENTINELS and not n.startswith('NUM_')]
    f = {'rampSize': v.get('RAMP_SIZE')}
    for ours, theirs, uses in FACT_FIELDS:
        if e.get(ours) and any(u in field_names for u in uses):
            f[theirs] = items(ours)
    return f


def layout_of(maps, target, release_ref, commit):
    fields = []
    for name, offset, size, _, dims, signed in maps['layouts'][target['layout']]:
        count = 1
        for d in dims:
            count *= d
        fields.append({'name': name, 'offset': offset, 'type': field_type(size // count, signed), 'count': count})
    size = len(target['defaults']) // 2
    return {
        'schema': 2, 'eepStart': target['eepStart'], 'marker': 0xA5, 'size': size,
        'fields': fields, 'defaults': target['defaults'],
        'build': {'commit': commit or release_ref, 'toolchain': 'avr-gcc (anduril-eeprom-editor maps)'},
        'facts': facts_of(maps['traits'][target['traits']], {f['name'] for f in fields}),
        'evidence': 'defaults',
    }


def release_of(maps, rel):
    tag = rel['ref']
    entries, layouts = [], {}
    for t in rel['targets']:
        name = t['name']
        layouts[name] = layout_of(maps, t, tag, rel.get('commit'))
        entries.append({
            'name': name, 'vendor': name.split('-')[0], 'modelNumber': t['model'], 'mcu': t['mcu'],
            'flashable': 'updi' if t['mcu'] in UPDI else 'isp',
            'embeddedVersion': f"{t['model']}.{rel['date']}", 'embeddedModelNumber': t['model'],
            'verified': True, 'layout': f'layouts/{name}.json',
        })
    src = rel.get('repo') or 'https://github.com/ToyKeeper/anduril'
    src = src[:-4] if src.endswith('.git') else src
    manifest = {
        'schema': 1, 'tag': tag, 'releaseDate': rel['date'], 'zip': '', 'zipSha256': '',
        'source': {'release': f'{src}/releases/tag/{tag}' if not rel.get('unofficial') else src,
                   'tree': f"{src}/tree/{rel.get('commit') or tag}", 'license': 'LICENSE'},
        'entries': entries, 'modelsWithoutHex': [], 'hexWithoutModel': [], 'layoutOnly': True,
    }
    if rel.get('unofficial'):
        # the widget names a fork match "loneoceans/anduril, commit 028c70c" (its manifest.ts ForkOrigin)
        path = src.split('github.com/')[-1].rstrip('/')
        manifest['fork'] = {'id': path.split('/')[0], 'name': path, 'commit': (rel.get('commit') or tag)[:7]}
    return manifest, layouts


def check(maps, upstream):
    """Rebuild the upstream releases from our maps and compare layouts."""
    ours = {r['ref']: r for r in maps['releases']}
    total = same = 0
    for tag in sorted(os.listdir(os.path.join(upstream, 'releases'))):
        if tag not in ours:
            continue
        _, mine = release_of(maps, ours[tag])
        ldir = os.path.join(upstream, 'releases', tag, 'layouts')
        if not os.path.isdir(ldir):   # firmware ingested without layouts: filled from our maps (fill_layouts)
            continue
        for fn in sorted(os.listdir(ldir)):
            theirs = json.load(open(os.path.join(ldir, fn)))
            if theirs.get('combined'):
                continue
            name = fn[:-5]
            total += 1
            m = mine.get(name)
            if not m:
                print(f'  {tag} {name}: not in our maps')
                continue
            diffs = [k for k in ('eepStart', 'marker', 'size', 'fields', 'defaults') if m[k] != theirs[k]]
            tf, mf = theirs.get('facts', {}), m['facts']
            diffs += [f'facts.{k}' for k in set(tf) | set(mf) if tf.get(k) != mf.get(k)]
            if diffs:
                print(f'  {tag} {name}: differs in {", ".join(sorted(diffs))}')
            else:
                same += 1
    print(f'check: {same} of {total} upstream layouts rebuilt identically')


def history_releases(maps, path):
    """Layout-only releases for the older defaults of fork lights, one per fork release and commit."""
    hist = json.load(open(path))
    out = []
    for ref, variants in hist.items():
        home = next(r for r in maps['releases'] if r['ref'] == ref)
        by_commit = {}
        for v in variants:
            by_commit.setdefault((v['commit'], v['date']), {})[v['model']] = v['defaults']
        for (commit, date), defaults in sorted(by_commit.items(), key=lambda x: x[0][1]):
            targets = [dict(t, defaults=defaults[t['model']]) for t in home['targets'] if t['model'] in defaults]
            out.append(dict(home, ref=f'{ref}-{commit}', date=date, commit=commit, targets=targets))
    return out


def fill_layouts(maps, out):
    """Releases with firmware but without layouts (ingested with --no-layouts, e.g. older releases added for
    Reforge): give each entry its layout from our maps, which rebuild upstream's layouts identically (--check)."""
    ours = {r['ref']: r for r in maps['releases']}
    filled = []
    for tag in sorted(os.listdir(os.path.join(out, 'releases'))):
        mpath = os.path.join(out, 'releases', tag, 'manifest.json')
        if tag not in ours or not os.path.exists(mpath):
            continue
        manifest = json.load(open(mpath))
        missing = [e for e in manifest['entries'] if not e.get('layout')]
        if not missing:
            continue
        _, mine = release_of(maps, ours[tag])
        ldir = os.path.join(out, 'releases', tag, 'layouts')
        os.makedirs(ldir, exist_ok=True)
        n = 0
        for e in missing:
            l = mine.get(e['name'])
            if not l:
                continue
            json.dump(l, open(os.path.join(ldir, f"{e['name']}.json"), 'w'))
            e['layout'] = f"layouts/{e['name']}.json"
            n += 1
        json.dump(manifest, open(mpath, 'w'), indent=1)
        filled.append(f'{tag} ({n} of {len(missing)})')
    return filled


def main():
    upstream, maps_path, out = sys.argv[1:4]
    maps = json.load(open(maps_path))
    if '--history' in sys.argv:
        maps['releases'] += history_releases(maps, sys.argv[sys.argv.index('--history') + 1])
    if '--check' in sys.argv:
        check(maps, upstream)
        return
    if os.path.exists(out):
        shutil.rmtree(out)
    shutil.copytree(upstream, out, ignore=shutil.ignore_patterns('img', 'favicon.svg'))
    filled = fill_layouts(maps, out)
    if filled:
        print('layouts from our maps for:', ', '.join(filled))
    lindex = json.load(open(os.path.join(out, 'layout-releases.json')))
    have = {r['tag'] for r in json.load(open(os.path.join(out, 'releases.json')))['releases']}
    have |= {r['tag'] for r in lindex['releases']}
    lic = os.path.join(os.path.dirname(os.path.realpath(__file__)), 'TOYKEEPER-LICENSE')
    added = []
    for rel in maps['releases']:
        if rel['unreleased'] or rel['ref'] in have:
            continue
        manifest, layouts = release_of(maps, rel)
        d = os.path.join(out, 'releases', rel['ref'])
        os.makedirs(os.path.join(d, 'layouts'))
        json.dump(manifest, open(os.path.join(d, 'manifest.json'), 'w'), indent=1)
        for name, l in layouts.items():
            json.dump(l, open(os.path.join(d, 'layouts', f'{name}.json'), 'w'))
        if os.path.exists(lic):
            shutil.copy(lic, os.path.join(d, 'LICENSE'))
        lindex['releases'].append({'tag': rel['ref'], 'releaseDate': rel['date'], 'hexCount': 0,
                                   'manifest': f"releases/{rel['ref']}/manifest.json"})
        added.append(f"{rel['ref']} ({len(layouts)})")
    # newest first; entries without a date (the upstream catalog's fork builds) after the dated ones
    lindex['releases'].sort(key=lambda r: (r['releaseDate'] is not None, r['releaseDate'] or ''), reverse=True)
    json.dump(lindex, open(os.path.join(out, 'layout-releases.json'), 'w'), indent=2)
    print('added layout-only releases:', ', '.join(added))


if __name__ == '__main__':
    main()
