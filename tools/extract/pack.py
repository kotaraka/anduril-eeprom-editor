#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
Combine per-release extraction results into the compact map file the app
loads.  Layouts and per-build traits are stored once and referenced by key.

usage: pack.py <raw dir> <out.json> [--meta releases.json] [--meta forks-meta.json]
Each meta file maps ref -> {"date": ..., "commit": ..., "unreleased": bool}.
Fork entries also carry "unofficial", "label" and "short"; they are listed
after the official releases.
"""
import glob
import hashlib
import json
import os
import sys


# build flags the app looks at; the rest only bloat the file
FEATURES = {
    'USE_AUXRGB_LEDS', 'USE_AUX1_LED', 'USE_INDICATOR_LED', 'USE_AW2016',
    'TICK_DURING_STANDBY', 'USE_SIMPLE_UI', 'USE_SMOOTH_STEPS',
    'USE_2C_STYLE_CONFIG', 'USE_MANUAL_MEMORY_TIMER',
    'USE_RAMP_AFTER_MOON_CONFIG', 'USE_VOLTAGE_CORRECTION',
    'USE_THERMAL_REGULATION', 'USE_POST_OFF_VOLTAGE',
    'USE_AUX_THRESHOLD_CONFIG', 'USE_AUTOLOCK', 'USE_TACTICAL_MODE',
    'USE_JUMP_START', 'USE_STEPPED_TINT_RAMPING', 'USE_CHANNEL_MODE_ARGS',
    'USE_CHANNEL_FLAGS', 'USE_SMOOTH_POVD', 'USE_CIRCULAR_TINT_3H',
    'USE_HSV2RGB', 'START_AT_MEMORIZED_LEVEL', 'USE_BEACON_MODE',
    'USE_BIKE_FLASHER_MODE', 'USE_PARTY_STROBE_MODE',
    'USE_TACTICAL_STROBE_MODE', 'USE_POLICE_COLOR_STROBE_MODE',
    'USE_LIGHTNING_MODE', 'USE_CANDLE_MODE', 'DUAL_VOLTAGE_FLOOR',
    'POLICE_STROBE_USES_AUX', 'USE_MANUAL_MEMORY', 'USE_EXTENDED_SIMPLE_UI',
}


def key(obj):
    s = json.dumps(obj, sort_keys=True, separators=(',', ':'))
    return hashlib.sha1(s.encode()).hexdigest()[:10]


def main():
    raw_dir, out = sys.argv[1], sys.argv[2]
    meta = {}
    for i, a in enumerate(sys.argv):
        if a == '--meta':
            meta.update(json.load(open(sys.argv[i + 1])))
    layouts, traits, releases = {}, {}, []
    for path in glob.glob(os.path.join(raw_dir, '*.json')):
        d = json.load(open(path))
        ref = d['ref']
        targets = []
        for t in d['targets']:
            lay = [[m['name'], m['offset'], m['size'], m.get('esize') or 0,
                    m.get('dims') or [], 1 if m.get('signed') else 0]
                   for m in t['layout']]
            lk = key(lay)
            layouts[lk] = lay
            tr = dict(enums={k: [[n, v] for n, v in vals]
                             for k, vals in t['enums'].items()},
                      channel_flags=t['channel_flags'],
                      police=t.get('police'),
                      features=[f for f in t['features'] if f in FEATURES],
                      values=t['values'])
            tk = key(tr)
            traits[tk] = tr
            v = t['values']
            targets.append(dict(model=t['model'], name=t['name'], mcu=t['mcu'],
                                layout=lk, traits=tk, defaults=t['defaults'],
                                wl=1 if t['wear_levelled'] else 0,
                                eepStart=v.get('EEP_START', 0),
                                eepromSize=v.get('EEPROM_SIZE', v.get('EEPSIZE', 256))))
        targets.sort(key=lambda t: t['model'])
        m = meta.get(ref, {})
        rel = dict(ref=ref, date=m.get('date', ref[1:11]),
                   commit=m.get('commit'),
                   unreleased=m.get('unreleased', not ref.startswith('r')),
                   targets=targets)
        if m.get('unofficial'):
            rel.update(unofficial=True, label=m['label'], short=m.get('short', ref),
                       repo=m.get('repo'))
        releases.append(rel)
    # official releases newest first, then unofficial forks
    releases.sort(key=lambda r: r['date'], reverse=True)
    releases.sort(key=lambda r: bool(r.get('unofficial')))
    json.dump(dict(format=1, releases=releases, layouts=layouts,
                   traits=traits), open(out, 'w'), separators=(',', ':'))
    print('%d releases, %d layouts, %d trait sets, %d bytes'
          % (len(releases), len(layouts), len(traits), os.path.getsize(out)))


if __name__ == '__main__':
    main()
