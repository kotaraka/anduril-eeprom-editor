// SPDX-License-Identifier: GPL-3.0-or-later
// Presets: a chosen subset of settings, stored by meaning, that can be
// applied on top of any light and release.

import { defaultSettings, findBuild, relShort, type Build, type MapFile, type Settings, type Value } from './maps';
import {
  RAMP_GROUPS, TABS, aux1Patterns, aux1Split, describeValue, freshSettings, fromSemantic, metaFor,
  tabRows, toSemantic, validate, type Fresh, type Semantic, type TabId,
} from './catalog';

export const PRESET_FORMAT = 'anduril-eeprom-preset';
export const PRESET_EXT = '.prst';

/** One checkbox in the preset list. */
export interface PresetItem {
  id: string;           // "auxrgb_off_mode", "ramp_stepss.0", "aux1_mode.off"
  label: string;
  tab: TabId;
  key: string;          // field key in this build
  sem: string;          // key in the semantic profile
  part?: number | 'off' | 'lockout';
  calibration?: boolean;
}

export interface PresetFile {
  format: typeof PRESET_FORMAT;
  version: 1;
  name: string;
  saved: string;
  source: { release: string; model: string; name: string };
  // text: the value as shown on the light it was saved from, e.g. "Low · Green"
  items: { id: string; label: string; value: unknown; text?: string }[];
}

/** Settings that belong to one physical driver: presets skip them, and a write from another light keeps the light's own. */
export const CALIBRATION = new Set(['voltage_correction', 'therm_cal_offset']);
const RAMP_PARTS: [string, string][] = [['ramp_floors', 'floor'], ['ramp_ceils', 'ceiling'], ['ramp_stepss', 'steps']];

/** Every setting this build has, in the same order as the editor tabs. */
export function presetItems(b: Build): PresetItem[] {
  const out: PresetItem[] = [];
  const def = defaultSettings(b);
  for (const t of TABS) {
    for (const row of tabRows(b, t.id)) {
      const g = RAMP_GROUPS[row];
      if (g) {
        for (const [key, what] of RAMP_PARTS) {
          const v = b.byKey.has(key) ? (def[key] as number[] | undefined) : undefined;
          if (!v || v.length <= g.idx) continue;
          const word = key === 'ramp_stepss' && g.idx === 0 ? 'speed' : what;
          out.push({ id: `${key}.${g.idx}`, label: `${g.label} ${word}`, tab: t.id, key, sem: key, part: g.idx });
        }
        continue;
      }
      const f = b.byKey.get(row);
      if (!f) continue;
      if (row === 'aux1_mode' || f.raw === 'indicator_led_mode') {
        out.push({ id: 'aux1_mode.off', label: 'Button LED when off', tab: t.id, key: row, sem: 'aux1_mode', part: 'off' });
        out.push({ id: 'aux1_mode.lockout', label: 'Button LED in lockout', tab: t.id, key: row, sem: 'aux1_mode', part: 'lockout' });
        continue;
      }
      out.push({ id: row, label: metaFor(row).label, tab: t.id, key: row, sem: row,
                 calibration: CALIBRATION.has(row) || undefined });
    }
  }
  return out;
}

const pick = (sem: Semantic, it: PresetItem): unknown => {
  const v = sem[it.sem];
  if (it.part === undefined) return v;
  return (v as Record<string | number, unknown> | undefined)?.[it.part];
};

/** Human-readable value of one item. */
export function describeItem(b: Build, it: PresetItem, s: Settings): string {
  const v = s[it.key] as Value;
  if (typeof it.part === 'number') {
    const n = (v as number[])[it.part];
    if (it.key === 'ramp_stepss') return it.part === 0 ? (n <= 1 ? 'full speed' : `1/${n} speed`) : `${n} steps`;
    return `level ${n}`;
  }
  if (it.part === 'off' || it.part === 'lockout') {
    const p = aux1Split(b.byKey.get(it.key)!.raw, v as number)[it.part];
    return aux1Patterns(b)[p]?.label ?? String(p);
  }
  return describeValue(b, it.key, v);
}

/** Raw value of one item, for comparing. */
const rawOf = (b: Build, it: PresetItem, s: Settings) => {
  const v = s[it.key] as Value;
  if (typeof it.part === 'number') return (v as number[])[it.part];
  if (it.part === 'off' || it.part === 'lockout') return aux1Split(b.byKey.get(it.key)!.raw, v as number)[it.part];
  return JSON.stringify(v);
};

/** Ids of the items whose value differs from this build's defaults. */
export function changedItems(b: Build, s: Settings): Set<string> {
  const def = defaultSettings(b);
  return new Set(presetItems(b).filter((it) => rawOf(b, it, s) !== rawOf(b, it, def)).map((it) => it.id));
}

export function makePreset(b: Build, s: Settings, ids: Set<string>, name: string): PresetFile {
  const sem = toSemantic(b, s);
  return {
    format: PRESET_FORMAT, version: 1, name, saved: new Date().toISOString().slice(0, 10),
    source: { release: b.release.ref, model: b.target.model, name: b.target.name },
    items: presetItems(b).filter((it) => ids.has(it.id))
      .map((it) => ({ id: it.id, label: it.label, value: pick(sem, it), text: describeItem(b, it, s) })),
  };
}

export function parsePreset(text: string): PresetFile {
  let j: PresetFile;
  try { j = JSON.parse(text); } catch { throw new Error('This is not a preset file.'); }
  if (j?.format !== PRESET_FORMAT || !Array.isArray(j.items)) throw new Error('This is not a preset file.');
  return j;
}

export interface PlanRow {
  item: PresetItem;
  before: string;
  after: string;
  same: boolean;          // already set to this value
  status: 'change' | 'same' | 'not' | 'partly';
  wanted?: string;        // the preset's value, as shown where it was saved
  problem?: string;       // value out of range here, or couldn't be carried over
}

export interface Plan {
  rows: PlanRow[];
  skipped: { id: string; label: string }[];  // not on this light / release
  next: Settings;
  changes: number;
}

/** What applying a preset to these settings would do. */
export function planPreset(b: Build, s: Settings, p: PresetFile): Plan {
  const items = new Map(presetItems(b).map((it) => [it.id, it]));
  const cur = toSemantic(b, s);
  const partial: Semantic = {};
  const used: PresetItem[] = [];
  const wanted = new Map(p.items.map((x) => [x.id, x.text]));
  const skipped: Plan['skipped'] = [];
  for (const pi of p.items) {
    const it = items.get(pi.id);
    if (!it) { skipped.push({ id: pi.id, label: pi.label }); continue; }
    if (it.part === undefined) partial[it.sem] = pi.value;
    else {
      const whole = (partial[it.sem] ?? structuredClone(cur[it.sem])) as Record<string | number, unknown>;
      whole[it.part] = pi.value;
      partial[it.sem] = whole;
    }
    used.push(it);
  }
  const { settings: next, losses } = fromSemantic(b, partial, s);
  const probs = validate(b, next);
  const rows = used.map((it): PlanRow => {
    const loss = losses.filter((l) => l.key === it.key).map((l) => l.message);
    const prob = probs.find((x) => x.key === it.key);
    const same = rawOf(b, it, s) === rawOf(b, it, next);
    const status = loss.length ? (same ? 'not' : 'partly') : same ? 'same' : 'change';
    const want = wanted.get(it.id);
    const lost = [...new Set(loss)].join(', ');
    const problem = status === 'not'
      ? `Not on this light: preset has ${want ?? lost}`
      : status === 'partly' ? `Partly applied, some channels aren't on this light${want ? `. Preset has ${want}` : ` (${lost})`}`
      : prob?.message;
    return { item: it, before: describeItem(b, it, s), after: describeItem(b, it, next), same, status, wanted: want, problem };
  });
  return { rows, skipped, next, changes: rows.filter((r) => !r.same).length };
}

/**
 * Settings to review after applying `preset` to build `b`: the ones its source release didn't
 * have (they keep whatever the light or file holds, often the defaults after a reflash) and the
 * ones that gained choices since. Empty when the source release is unknown or the same.
 */
export function presetFresh(maps: MapFile, b: Build, preset: PresetFile): Record<string, Fresh> {
  const src = preset.source;
  if (!src || src.release === b.release.ref) return {};
  const from = findBuild(maps, src.release, src.model) ?? findBuild(maps, src.release, b.target.model);
  if (!from) return {};
  const out = freshSettings(from, b, toSemantic(from, defaultSettings(from)), []);
  const rel = relShort(from.release);
  for (const k of Object.keys(out))
    if (out[k].kind === 'new') out[k] = { kind: 'new', note: `Not in the preset: ${rel}, which it was saved from, didn't have this setting.` };
  return out;
}
