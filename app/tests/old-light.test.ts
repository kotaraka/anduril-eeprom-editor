import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, type MapFile } from '../src/core/maps';
import { hasSavedSettings, identify, mapChoices, olderThanMaps, planLightWrite, type LightRead } from '../src/core/light';
import { planDefaultsUpdate, planUpdate } from '../src/core/update';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const all = { has: () => true };
const SIZE: Record<string, number> = { attiny85: 512, attiny1634: 256, attiny1616: 256 };
const OLD_PLACE: Record<string, number> = { attiny85: 256, attiny1634: 128, attiny1616: 64 };   // the marker before r2023-12-03
const bytes = (hex: string) => Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)));
const eeprom = (mcu: string, at?: number, data: ArrayLike<number> = []) => {
  const e = new Uint8Array(SIZE[mcu]).fill(0xff);
  if (at !== undefined) { e[at] = 0xa5; e.set(data, at + 1); }
  return e;
};
const light = (model: string, build: string, mcu: string, e: Uint8Array, flash?: Uint8Array): LightRead => ({
  model, build, mcu, name: null, serial: null, eeprom: e, layout: null, evidence: null, catalogError: null,
  ...(flash ? { backup: { sections: { flash: { data: flash } } } } : {}) });
// settings as firmware of 2021-12 saved them (its own order: ramp style, floors, ceilings, steps, simple UI, ...)
const SAVED_2021 = [0, 1, 140, 20, 150, 7, 0, 20, 120, 5, 0, 0, 55, 5, 1, 1, 0, 0x21, 0x31, 0, 0, 0, 0, 0, 0];

describe('a light with firmware from before the oldest release (2023-05-30)', () => {
  const cases = [['0113', 'attiny1634'], ['0111', 'attiny85'], ['0631', 'attiny1616'], ['0714', 'attiny1616']] as const;
  it.each(cases)('%s (%s): the newest firmware with its defaults, no map', (model, mcu) => {
    for (const e of [eeprom(mcu, OLD_PLACE[mcu], SAVED_2021), eeprom(mcu)]) {
      const r = light(model, '2021-12-13', mcu, e);
      expect(olderThanMaps(maps, r)).toBe(true);
      expect(identify(maps, r)).toMatchObject({ release: null, preset: { model, ref: '' } });
      expect(identify(maps, r).note).toMatch(/older than the oldest release Reforge knows/);
      expect(planUpdate(maps, r, all).ok).toBe(false);
      expect(mapChoices(maps, r)).toEqual([]);
      const d = planDefaultsUpdate(maps, r, all);
      if (!d.ok) throw new Error(d.reason);
      expect(d.to.target).toMatchObject({ model, mcu });
      expect(d.to.release.ref).toBe('r2026-12-11');
      expect(d.source.model).toBe(model);
    }
  });
  it('goes to a chosen release too', () => {
    const d = planDefaultsUpdate(maps, light('0113', '2021-12-13', 'attiny1634', eeprom('attiny1634', 128, SAVED_2021)), all, 'r2025-07-07');
    expect(d.ok && d.to.release.ref).toBe('r2025-07-07');
  });
  it('gets no settings written, but the way to update it', () => {
    const b = findBuild(maps, 'r2026-12-11', '0113')!;
    const p = planLightWrite(maps, b, defaultSettings(b), light('0113', '2021-12-13', 'attiny1634', eeprom('attiny1634', 128, SAVED_2021)));
    if (p.ok) throw new Error('planned a write');
    expect(p.reason).toMatch(/older than the oldest release.*Automatic Firmware Update/);
    expect(p.report).toBeUndefined();
  });
  it('is known to hold saved settings, or none', () => {
    expect(hasSavedSettings(maps, light('0113', '2021-12-13', 'attiny1634', eeprom('attiny1634', 128, SAVED_2021)))).toBe(true);
    expect(hasSavedSettings(maps, light('0113', '2021-12-13', 'attiny1634', eeprom('attiny1634')))).toBe(false);
  });
  it('without a model Reforge knows is still skipped', () => {
    const r = { ...light('0113', '2021-12-13', 'attiny1634', eeprom('attiny1634', 128, SAVED_2021)), model: null, build: null };
    const p = planUpdate(maps, r, all);
    expect(!p.ok && p.reason).toMatch(/no model number Reforge knows/);
    expect(planDefaultsUpdate(maps, r, all).ok).toBe(false);
  });
});

describe('a build from just before r2023-12-03, which moved the settings to address 0', () => {
  const rel = maps.releases.find((r) => r.ref === 'r2023-10-31')!;
  // with the light's firmware read too: for some models r2023-12-03 has the very same defaults
  it('is first offered a map that finds its saved settings, for every model', () => {
    let sameDefaults = 0;
    for (const t of rel.targets) {
      const flash = new Uint8Array(16384).fill(0x0c);
      flash.set(bytes(t.defaults), 0x1234);
      const e = eeprom(t.mcu, t.eepStart, bytes(t.defaults));
      if (maps.releases.find((x) => x.ref === 'r2023-12-03')!.targets.some((x) => x.model === t.model && x.defaults === t.defaults)) sameDefaults++;
      for (const r of [light(t.model, '2023-11-15', t.mcu, e), light(t.model, '2023-11-15', t.mcu, e, flash)]) {
        const c = mapChoices(maps, r);
        expect(c.length, t.model).toBeGreaterThan(0);
        expect(c.every((x) => e[x.build.base - 1] === 0xa5), t.model).toBe(true);
        expect(identify(maps, r).preset?.ref, t.model).toBe('r2023-10-31');
      }
    }
    expect(sameDefaults).toBeGreaterThan(0);
  });
  it('has its settings carried over', () => {
    const t = rel.targets.find((x) => x.model === '0113')!;
    const from = findBuild(maps, 'r2023-10-31', '0113')!;
    const own = bytes(t.defaults);
    own[from.byKey.get('therm_ceil')!.offset] = 52;
    const r = light('0113', '2023-11-15', 'attiny1634', eeprom('attiny1634', 128, own));
    const c = mapChoices(maps, r)[0].build;
    const p = planUpdate(maps, r, all, undefined, { ref: c.release.ref, model: c.target.model });
    if (!p.ok) throw new Error(p.reason);
    expect(p.blank).toBe(false);
    expect(p.settings.therm_ceil).toBe(52);
    expect(p.confirm.join()).toMatch(/r2023-10-31 map of model 0113.*fits the light's saved settings/);
  });
  it('that never saved settings starts on the defaults, and is told so', () => {
    const r = light('0113', '2023-11-15', 'attiny1634', eeprom('attiny1634'));
    const c = mapChoices(maps, r)[0].build;
    const p = planUpdate(maps, r, all, undefined, { ref: c.release.ref, model: c.target.model });
    if (!p.ok) throw new Error(p.reason);
    expect(p.blank).toBe(true);
    expect(p.confirm.join()).toMatch(/no saved settings.*start on r2026-12-11's default settings/);
    expect(p.confirm.join()).not.toMatch(/fits the light's saved settings/);
  });
});

describe('a newer build between releases', () => {
  it('ignores settings left at the old place by firmware it had before', () => {
    const r = light('0113', '2025-07-10', 'attiny1634', eeprom('attiny1634', 128, SAVED_2021));
    expect(hasSavedSettings(maps, r)).toBe(false);
    expect(mapChoices(maps, r)[0].build).toMatchObject({ target: { model: '0113' }, release: { ref: 'r2026-08-11' } });
    expect(identify(maps, r).preset?.ref).toBe('r2026-08-11');
  });
  it('whose saved settings no map reads: the defaults with a warning, never a map that finds nothing', () => {
    const r = light('0113', '2025-07-10', 'attiny1634', eeprom('attiny1634', 0, new Array(47).fill(0xee)));
    expect(mapChoices(maps, r)).toEqual([]);
    const d = planDefaultsUpdate(maps, r, all);
    expect(d.ok && d.to.release.ref).toBe('r2026-12-11');
    expect(d.ok && d.downgrade).toBeUndefined();
  });
  it('newer than the release it goes to is told that this is a downgrade', () => {
    const r = light('0113', '2027-01-05', 'attiny1634', eeprom('attiny1634', 0, new Array(47).fill(0xee)));
    const d = planDefaultsUpdate(maps, r, all);
    expect(d.ok && d.downgrade).toBe('This is a downgrade: the light runs a 2027-01-05 build, newer than r2026-12-11.');
    const c = planDefaultsUpdate(maps, r, all, 'r2025-07-07');
    expect(c.ok && c.downgrade).toMatch(/newer than r2025-07-07/);
  });
});
