import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { decodeConfig, defaultSettings, findBuild, imageFromSettings, relShort, configFromImage, type Build, type MapFile, type Settings } from '../src/core/maps';
import { planLightWrite, type LightRead } from '../src/core/light';
import { changedItems, makePreset, parsePreset, presetItems } from '../src/core/preset';
import { planDefaultsUpdate, planUpdate } from '../src/core/update';
import { applyAutoPreset, presetCalibration, presetOnDefaults, presetText, settingsHex, withAutoPreset, type AutoPreset, type Planned } from '../src/core/auto-preset';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const all = { has: () => true };
const NEW = 'r2026-12-11';
const B = (ref: string, model: string) => findBuild(maps, ref, model)!;
const noCal = (b: Build) => new Set(presetItems(b).filter((i) => !i.calibration).map((i) => i.id));
const preset = (b: Build, s: Settings, ids: Set<string>, template = false): AutoPreset =>
  ({ name: 'mine.prst', file: parsePreset(JSON.stringify(makePreset(b, s, ids, 'mine', template))) });
/** A light on release `ref` with these settings saved. */
const light = (ref: string, model: string, s: Settings): LightRead => {
  const b = B(ref, model), img = imageFromSettings(b, s);
  const e = new Uint8Array(b.target.mcu === 'attiny85' ? 512 : 256).fill(0xff);
  e.set(img.subarray(0, e.length));
  return { model, build: b.release.date, mcu: b.target.mcu, name: b.target.name, serial: null, eeprom: e, layout: null, evidence: null, catalogError: null };
};
const plan = (r: LightRead): Planned => { const p = planUpdate(maps, r, all); if (!p.ok) throw new Error(p.reason); return p; };
/** What a flash with these bytes leaves on the light. */
const written = (b: Build, hex: string) => {
  const e = new Uint8Array(512).fill(0xff);
  for (const l of hex.trim().split(/\s+/)) if (l.slice(7, 9) === '00') {
    const n = parseInt(l.slice(1, 3), 16), a = parseInt(l.slice(3, 7), 16);
    for (let i = 0; i < n; i++) e[a + i] = parseInt(l.slice(9 + 2 * i, 11 + 2 * i), 16);
  }
  expect(e[b.base - 1]).toBe(0xa5);
  return decodeConfig(b, configFromImage(b, e));
};
/** D4v2 on r2023-12-03 with its own ceiling, thermal limit and calibration. */
const mine = (() => {
  const b = B('r2023-12-03', '0113'), s = defaultSettings(b);
  s.ramp_ceils = [115, ...(s.ramp_ceils as number[]).slice(1)];
  s.therm_ceil = 52; s.therm_cal_offset = 37; s.voltage_correction = 9;
  return light('r2023-12-03', '0113', s);
})();
const src = B('r2026-10-26', '0135');       // the preset comes from another light and release
const forced = (() => { const s = defaultSettings(src); s.ramp_floors = [5, ...(s.ramp_floors as number[]).slice(1)]; s.autolock_time = 10; return s; })();

describe('Auto Preset on an updated light', () => {
  it('an ordinary preset goes on top of the light\'s own settings, and into the bytes that are flashed', () => {
    const before = plan(mine), p = withAutoPreset(before, preset(src, forced, new Set(['ramp_floors.0', 'autolock_time'])));
    expect(p.preset).toEqual({ name: 'mine.prst', changes: 2, all: false });
    expect((p.settings.ramp_floors as number[])[0]).toBe(5);
    expect(p.settings.autolock_time).toBe(10);
    for (const k of Object.keys(before.settings)) if (!['ramp_floors', 'autolock_time'].includes(k)) expect(p.settings[k], k).toEqual(before.settings[k]);
    expect(p.settings.therm_ceil).toBe(52);
    expect(written(p.to, p.eeprom)).toEqual(p.settings);
    // what is new in the release and not in the preset is at its default
    const def = defaultSettings(p.to);
    for (const [k, f] of Object.entries(p.fresh)) if (f.kind === 'new') expect(p.settings[k], k).toEqual(def[k]);
  });

  it('a template leaves only its forced values and the light\'s own calibration', () => {
    const before = plan(mine), p = withAutoPreset(before, preset(src, forced, noCal(src), true));
    const off = changedItems(p.to, p.settings);
    expect([...off].sort()).toEqual(['autolock_time', 'ramp_floors.0', 'therm_cal_offset', 'voltage_correction'].filter((k) => off.has(k)).sort());
    expect(off.has('ramp_floors.0') && off.has('autolock_time')).toBe(true);
    expect(p.settings.therm_cal_offset).toBe(37);
    expect(p.settings.voltage_correction).toEqual(before.settings.voltage_correction);
    expect(p.preset!.all).toBe(true);
    expect(written(p.to, p.eeprom)).toEqual(p.settings);
  });

  it('never takes calibration from the preset, even when it was ticked', () => {
    const s = { ...forced, voltage_correction: 25, therm_cal_offset: 60 };
    for (const template of [false, true]) {
      const x = preset(src, s, new Set(presetItems(src).map((i) => i.id)), template);
      expect(presetCalibration(x.file)).toHaveLength(2);
      const p = withAutoPreset(plan(mine), x);
      expect(p.settings.therm_cal_offset).toBe(37);
      expect(p.settings.voltage_correction).toEqual(plan(mine).settings.voltage_correction);
    }
  });

  it('says nothing of settings the preset replaces anyway', () => {
    // a two-channel light going back to a release without some of its settings
    const b = B(NEW, '0135'), s = defaultSettings(b), r = light(NEW, '0135', s);
    const p = planUpdate(maps, r, all, undefined, undefined, 'r2025-07-07');
    if (!p.ok) throw new Error(p.reason);
    expect(p.losses.length).toBeGreaterThan(0);
    expect(withAutoPreset(p, preset(src, forced, noCal(src), true)).losses).toEqual([]);
    expect(withAutoPreset(p, preset(src, forced, new Set(['autolock_time']))).losses).toEqual(p.losses);
  });

  it('isn\'t applied when the light can\'t have it, and says why', () => {
    const s = defaultSettings(src);
    s.ramp_floors = [120, ...(s.ramp_floors as number[]).slice(1)];
    const before = plan(mine), p = withAutoPreset(before, preset(src, s, new Set(['ramp_floors.0'])));   // the light's ceiling is 115
    expect(p.preset).toBeUndefined();
    expect(p.presetErr).toBe('Smooth ramp floor 120 would be above its ceiling 115');
    expect(p.settings).toEqual(before.settings);
    expect(p.eeprom).toBe(before.eeprom);
  });

  it('counts nothing on a light that already has it', () => {
    const x = preset(src, forced, noCal(src), true), once = applyAutoPreset(B(NEW, '0113'), plan(mine).settings, x);
    if (!once.ok) throw new Error(once.reason);
    const twice = applyAutoPreset(B(NEW, '0113'), once.settings, x);
    expect(twice.ok && twice.use.changes).toBe(0);
    expect(twice.ok && twice.settings).toEqual(once.settings);
    expect(presetText({ name: 'a.prst', changes: 0, all: true })).toBe('Preset a.prst applied: no changes needed.');
    expect(presetText({ name: 'a.prst', changes: 1, all: true })).toBe('Preset a.prst applied: 1 change.');
    expect(presetText({ name: 'a.prst', changes: 12, all: true })).toBe('Preset a.prst applied: 12 changes.');
  });
});

describe('Auto Preset on other lights', () => {
  it('one already on the newest release gets a settings write with just the preset\'s changes', () => {
    const b = B(NEW, '0113'), s = { ...defaultSettings(b), therm_ceil: 50, therm_cal_offset: 33 }, r = light(NEW, '0113', s);
    const p = withAutoPreset(plan(r), preset(src, forced, new Set(['ramp_floors.0', 'autolock_time'])));
    expect(p.upToDate).toBe(true);
    const w = planLightWrite(maps, p.to, p.settings, r);
    if (!w.ok) throw new Error(w.reason);
    expect(w.problems).toEqual([]);
    expect(w.changes).toHaveLength(p.preset!.changes);
    expect(w.settings).toMatchObject({ therm_ceil: 50, therm_cal_offset: 33, autolock_time: 10 });
    // again: nothing left to write
    const r2 = light(NEW, '0113', w.settings), p2 = withAutoPreset(plan(r2), preset(src, forced, new Set(['ramp_floors.0', 'autolock_time'])));
    const w2 = planLightWrite(maps, p2.to, p2.settings, r2);
    expect(w2.ok && w2.changes).toEqual([]);
  });

  it('one whose settings can\'t be read starts on the defaults with the preset', () => {
    const e = new Uint8Array(256).fill(0xff); e[128] = 0xa5; e.set([0, 1, 140, 20, 150, 7, 0, 20, 120, 5], 129);
    const d = planDefaultsUpdate(maps, { ...mine, build: '2021-12-13', eeprom: e }, all);
    if (!d.ok) throw new Error(d.reason);
    const x = presetOnDefaults(d.to, preset(src, forced, new Set(['ramp_floors.0', 'autolock_time'])));
    if (!x.ok) throw new Error(x.reason);
    expect(x.use.changes).toBe(2);
    expect(changedItems(d.to, x.settings)).toEqual(new Set(['ramp_floors.0', 'autolock_time']));
    expect(written(d.to, settingsHex(d.to, x.settings))).toEqual(x.settings);
  });

  it('every model in every release since 2023-05: updated with a template, on its own calibration', () => {
    const x = preset(src, forced, noCal(src), true);
    let n = 0; const err = new Set<string>();
    for (const rel of maps.releases.filter((r) => !r.unofficial && !r.unreleased)) for (const t of rel.targets) {
      const b = findBuild(maps, rel.ref, t.model)!, s = defaultSettings(b);
      if (b.byKey.has('therm_cal_offset')) s.therm_cal_offset = 31;
      const pl = planUpdate(maps, light(rel.ref, t.model, s), all);
      if (!pl.ok) continue;
      const p = withAutoPreset(pl, x), id = `${relShort(rel)} ${t.model}`;
      if (p.presetErr) { err.add(`${id}: ${p.presetErr}`); continue; }
      expect(p.settings.therm_cal_offset, id).toEqual(pl.settings.therm_cal_offset);
      for (const k of changedItems(p.to, p.settings)) expect(['ramp_floors.0', 'autolock_time', 'therm_cal_offset', 'voltage_correction'], id).toContain(k);
      expect(written(p.to, p.eeprom), id).toEqual(p.settings);
      // calibration a release no longer has (0321's voltage correction) is still a loss: the preset doesn't replace it
      expect(p.losses.filter((l) => !['voltage_correction', 'therm_cal_offset'].includes(l.key)), id).toEqual([]);
      n++;
    }
    expect([...err]).toEqual([]);
    expect(n).toBeGreaterThan(900);
  }, 120000);
});
