import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, imageFromSettings, type Build, type MapFile, type Settings } from '../src/core/maps';
import { type LightRead } from '../src/core/light';
import { PARTNER_MODELS, planUpdate, type FirmwareIndex } from '../src/core/update';

// 2.2.3: a 0281 can be flashed as 0282 and back (0283/0284 likewise), with a warning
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
  it.each(Object.entries(PARTNER_MODELS))('flashes a %s as %s, settings carried, with a warning', (own, other) => {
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
    expect(p.confirm).toContain('WARNING! Changing the model will change the power levels and current demand, stress volatile components such as the battery, and can result in irreversible damage and/or harm. You are doing this at your own risk and are taking full responsibility for this action!');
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
});
