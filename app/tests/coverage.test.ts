// Cross-checks every EEPROM map (all releases, all lights) against the UI:
// every stored field must have an editor, every enum value a label, and
// every editor must render with the factory defaults.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { defaultSettings, makeBuild, type Build, type MapFile } from '../src/core/maps';
import {
  META, RAMP_GROUPS, TABS, auxColors, tabRows, auxPatterns, aux1Patterns, aux1Split, auxrgbSplit,
  channels, strobes, voltCorr,
} from '../src/core/catalog';
import { FieldEditor } from '../src/fields';

const maps: MapFile = JSON.parse(readFileSync(join(__dirname, '../src/data/maps.json'), 'utf8'));
const builds: Build[] = [];
for (const r of maps.releases) for (const t of r.targets) builds.push(makeBuild(maps, r, t));
const id = (b: Build) => `${b.release.ref} ${b.target.model} ${b.target.name}`;

const ARRAY_LEN: Record<string, (b: Build) => number> = {
  ramp_floors: () => 3, ramp_ceils: () => 3, ramp_stepss: () => 3,
  tactical_levels: () => 3, strobe_delays: () => 2,
  channel_mode_args: (b) => channels(b).length,
  manual_memory_channel_args: (b) => channels(b).length,
  strobe_channels: (b) => strobes(b).length,
};

describe(`coverage across ${maps.releases.length} releases, ${builds.length} builds`, () => {
  it('every stored field has a catalog entry in an existing tab', () => {
    const missing = new Set<string>();
    for (const b of builds)
      for (const f of b.fields) {
        const m = META.get(f.key);
        if (!m || !TABS.some((t) => t.id === m.tab)) missing.add(`${f.raw} (${id(b)})`);
      }
    expect([...missing]).toEqual([]);
  });

  it('every stored field is shown on a tab (directly or in a ramp row)', () => {
    const bad: string[] = [];
    for (const b of builds) {
      const shown = new Set<string>();
      for (const t of TABS)
        for (const k of tabRows(b, t.id)) {
          if (RAMP_GROUPS[k]) ['ramp_floors', 'ramp_ceils', 'ramp_stepss'].forEach((x) => shown.add(x));
          else shown.add(k);
        }
      for (const f of b.fields) if (!shown.has(f.key)) bad.push(`${f.raw} (${id(b)})`);
    }
    expect(bad).toEqual([]);
  });

  it('Simple UI comes first on the ramp tab', () => {
    for (const b of builds) {
      const r = tabRows(b, 'ramp');
      if (b.byKey.has('simple_ui_active')) expect(r.slice(0, 2)).toEqual(['simple_ui_active', 'ramp.simple']);
    }
  });

  it('aux tab: off and lockout first, then the low and high levels, then while on', () => {
    const order = ['auxrgb_off_mode', 'auxrgb_lockout_mode', 'aux1_mode', 'indicator_led_mode',
      'aux_low_ramp_level', 'aux_high_ramp_level', 'aux_while_on'];
    for (const b of builds) {
      const r = tabRows(b, 'aux'), first = order.filter((k) => b.byKey.has(k));
      expect(r.slice(0, first.length)).toEqual(first);
    }
  });

  it('array fields have the shape their editor expects', () => {
    const bad: string[] = [];
    for (const b of builds)
      for (const f of b.fields) {
        const want = ARRAY_LEN[f.key];
        if (!want) {
          if (f.esize) bad.push(`${f.raw} is an array but its editor expects a scalar (${id(b)})`);
          continue;
        }
        const n = want(b);
        if (f.count !== n) bad.push(`${f.raw}: ${f.count} stored, editor shows ${n} (${id(b)})`);
      }
    expect(bad).toEqual([]);
  });

  it('every channel mode, strobe, aux pattern and aux color has a label', () => {
    const bad = new Set<string>();
    for (const b of builds) {
      for (const c of channels(b))
        if (c.label === c.name.replace(/^CM_/, '') || /^CH\d/.test(c.name)) bad.add(`channel ${c.name} (${id(b)})`);
      for (const s of strobes(b)) if (s.label.includes('_') || s.label === s.name) bad.add(`strobe ${s.name}`);
      const pe = b.traits.enums.aux_patterns?.filter(([n]) => n !== 'aux_num_modes_e') ?? [];
      if (pe.length && pe.length !== auxPatterns(b).length) bad.add(`aux pattern without label (${id(b)}): ${pe.map(([n]) => n)}`);
      const ce = b.traits.enums.aux_colors?.filter(([n]) => !/num_colors|voltage_again/.test(n)) ?? [];
      if (ce.length && ce.length !== auxColors(b).length) bad.add(`aux color without label (${id(b)})`);
    }
    expect([...bad]).toEqual([]);
  });

  it('every channel that stores a value has a known meaning', () => {
    const bad = new Set<string>();
    for (const b of builds)
      for (const c of channels(b)) if (c.argKind === 'unknown') bad.add(`${c.name} (${id(b)})`);
    expect([...bad]).toEqual([]);
  });

  it('channel names come from the firmware, not a fallback', () => {
    const bad: string[] = [];
    for (const b of builds) {
      const ch = channels(b);
      if (b.byKey.has('channel_mode') && !b.traits.enums.channel_modes && ch.length > 1)
        bad.push(`${id(b)}: ${ch.length} channels without names`);
    }
    expect(bad).toEqual([]);
  });

  it('factory defaults are valid choices in every select-type editor', () => {
    const bad: string[] = [];
    for (const b of builds) {
      const s = defaultSettings(b);
      for (const f of b.fields) {
        const m = META.get(f.key)!;
        const v = s[f.key] as number;
        if (m.kind === 'select') {
          if (!m.options!(b).some((o) => o.value === v)) bad.push(`${f.raw}=${v} not an option (${id(b)})`);
        } else if (m.kind === 'chanselect') {
          if (v >= channels(b).length) bad.push(`${f.raw}=${v} not a channel (${id(b)})`);
        } else if (m.kind === 'auxrgb') {
          const { pattern, color } = auxrgbSplit(v);
          if (!auxPatterns(b).some((p) => p.value === pattern) || !auxColors(b).some((c) => c.value === color))
            bad.push(`${f.raw}=0x${v.toString(16)} not a pattern/color (${id(b)})`);
        } else if (m.kind === 'aux1') {
          const p = aux1Patterns(b), x = aux1Split(f.raw, v);
          if (x.off >= p.length || x.lockout >= p.length) bad.push(`${f.raw}=0x${v.toString(16)} (${id(b)})`);
        } else if (m.kind === 'voltcorr') {
          const vc = voltCorr(b);
          if (v < vc.min || v > vc.max) bad.push(`${f.raw}=${v} outside ${vc.min}-${vc.max} (${id(b)})`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('every editor renders for every build', () => {
    const bad: string[] = [];
    for (const b of builds) {
      const s = defaultSettings(b);
      for (const f of b.fields) {
        const m = META.get(f.key)!;
        try {
          const html = renderToString(h(FieldEditor, { build: b, meta: m, raw: f.raw, value: s[f.key],
            def: s[f.key], all: s, set: () => {} }));
          if (!/<(input|select|button)/.test(html)) bad.push(`${f.raw}: no control (${id(b)})`);
        } catch (e) {
          bad.push(`${f.raw}: ${(e as Error).message} (${id(b)})`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
