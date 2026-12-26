import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, imageFromSettings, type Build, type MapFile, type Settings } from '../src/core/maps';
import { type LightRead } from '../src/core/light';
import { MODEL_CHANGE_CAUTION, MODEL_CHANGE_WARNING, OVER_RATING_WARNING, PARTNER_MODELS, planUpdate, type FirmwareIndex } from '../src/core/update';

// 2.2.3: a 0281 can be flashed as 0282 and back (0283/0284 likewise), with a warning; 2.2.12: the eight Lume N1 ratings
const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const official = maps.releases.filter((r) => !r.unreleased && !r.unofficial);
const newest = official[0];
const flasherLayout = (b: Build) => ({
  eepStart: b.base - 1, size: b.configSize,
  fields: b.fields.map((f) => ({ name: f.raw, offset: f.offset, type: (f.signed ? 'i' : 'u') + 8 * (f.esize || f.size), count: f.count })),
});
const light = (b: Build, s?: Settings): LightRead => ({
  model: b.target.model, build: b.release.date, mcu: b.target.mcu, name: b.target.name, serial: 'AA',
  eeprom: imageFromSettings(b, s ?? defaultSettings(b)), layout: flasherLayout(b), evidence: 'identical', catalogError: null,
});
const allFw: FirmwareIndex = { has: (ref) => official.some((r) => r.ref === ref) };

describe('Automatic Firmware Update: flashing a light as its partner model', () => {
  const pairs = Object.entries(PARTNER_MODELS).flatMap(([own, others]) => others.map((o) => [own, o] as const));
  it.each(pairs)('flashes a %s as %s, settings carried, with a warning', (own, other) => {
    const b = findBuild(maps, newest.ref, own)!;
    const s = { ...defaultSettings(b), ramp_style: 1 };
    const p = planUpdate(maps, light(b, s), allFw, undefined, undefined, undefined, other);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.to.target.model).toBe(other);
    expect(p.source).toEqual({ build: newest.date, model: other });
    expect(p.modelChange).toEqual({ from: own, to: other });
    expect(p.upToDate).toBe(false);               // same release, but another model: it has to be flashed
    expect(p.settings.ramp_style).toBe(1);
    // one short warning, the same both ways
    expect(p.confirm).toContain(own === '0261' || own === '0264' ? MODEL_CHANGE_CAUTION : MODEL_CHANGE_WARNING);
  });

  it('without a partner chosen nothing changes', () => {
    const b = findBuild(maps, newest.ref, '0281')!;
    const p = planUpdate(maps, light(b), allFw);
    expect(p.ok && p.modelChange).toBeFalsy();
    expect(p.ok && p.upToDate).toBe(true);
  });

  it('refuses any other model', () => {
    const b = findBuild(maps, newest.ref, '0281')!;
    const p = planUpdate(maps, light(b), allFw, undefined, undefined, undefined, '0283');
    expect(p.ok).toBe(false);
    const q = planUpdate(maps, light(findBuild(maps, newest.ref, '0135')!), allFw, undefined, undefined, undefined, '0136');
    expect(q.ok).toBe(false);
  });

  it('goes only to the chosen release: refused where the partner model is missing', () => {
    // 0282 and 0284 exist from r2026-10-26; a 0281 asked to go to an older release as 0282 is refused, not moved to another release
    const older = official.find((r) => r.targets.some((t) => t.model === '0281') && !r.targets.some((t) => t.model === '0282'))!;
    const b = findBuild(maps, older.ref, '0281')!;
    const p = planUpdate(maps, light(b), allFw, undefined, undefined, older.ref, '0282');
    expect(p.ok).toBe(false);
    expect(!p.ok && p.reason).toMatch(/has no firmware for model 0282/);
    // as its own model it goes there
    expect(planUpdate(maps, light(b), allFw, undefined, undefined, older.ref).ok).toBe(true);
  });

  it('Lume N1: every rating can be flashed as every other', () => {
    const n1 = ['0206', '0205', '0204', '0203', '0202', '0207', '0201', '0200'];
    for (const m of n1) expect([...PARTNER_MODELS[m]].sort()).toEqual(n1.filter((x) => x !== m).sort());
  });

  it('Lume N1: a higher current rating gets the extra warning, a lower one does not', () => {
    const at = (own: string, as: string) => {
      const p = planUpdate(maps, light(findBuild(maps, newest.ref, own)!), allFw, undefined, undefined, undefined, as);
      expect(p.ok).toBe(true);
      return p.ok ? p.confirm : [];
    };
    for (const as of ['0207', '0200', '0204', '0205']) expect(at('0206', as)).toEqual(expect.arrayContaining([MODEL_CHANGE_WARNING, OVER_RATING_WARNING]));
    expect(at('0207', '0206')).toContain(MODEL_CHANGE_WARNING);
    expect(at('0207', '0206')).not.toContain(OVER_RATING_WARNING);
    expect(at('0200', '0201')).not.toContain(OVER_RATING_WARNING);
    expect(at('0201', '0200')).toContain(OVER_RATING_WARNING);
    // the Lume X1 pairs keep only the general warning
    expect(at('0282', '0281')).not.toContain(OVER_RATING_WARNING);
  });

  it.each([['0261', '0264'], ['0264', '0261']])('%s as %s: only the caution, no warning', (own, as) => {
    const p = planUpdate(maps, light(findBuild(maps, newest.ref, own)!), allFw, undefined, undefined, undefined, as);
    expect(p.ok && p.confirm).toEqual([MODEL_CHANGE_CAUTION]);
  });
});
