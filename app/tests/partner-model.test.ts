import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, imageFromSettings, type Build, type MapFile, type Settings } from '../src/core/maps';
import { type LightRead } from '../src/core/light';
import { PARTNER_MODELS, planUpdate, type FirmwareIndex } from '../src/core/update';

// 2.2.2: a 0281 can be flashed as 0282 and back (0283/0284 likewise), with a warning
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
    const w = p.confirm.find((c) => c.startsWith('Warning:'))!;
    expect(w).toBe(`Warning: changing the model can damage the light. This light (${own}, ${b.target.name}) will be flashed `
      + `as ${other} (${p.to.target.name}). You do this at your own risk; the author can't be held responsible for any damage.`);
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
});
