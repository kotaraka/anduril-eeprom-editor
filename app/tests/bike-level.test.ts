import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, imageFromSettings, type Build, type MapFile, type Settings } from '../src/core/maps';
import { bikeMax, validate } from '../src/core/catalog';
import { type LightRead } from '../src/core/light';
import { planUpdate, type FirmwareIndex } from '../src/core/update';

// 2.2.4: a 2023 light on a linear driver whose factory bike flasher level (MAX_1x7135, 130-150) is above Anduril's 120
const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const official = maps.releases.filter((r) => !r.unreleased && !r.unofficial);
const flasherLayout = (b: Build) => ({
  eepStart: b.base - 1, size: b.configSize,
  fields: b.fields.map((f) => ({ name: f.raw, offset: f.offset, type: (f.signed ? 'i' : 'u') + 8 * (f.esize || f.size), count: f.count })),
});
const light = (b: Build, s: Settings): LightRead => ({
  model: b.target.model, build: b.release.date, mcu: b.target.mcu, name: b.target.name, serial: 'D4',
  eeprom: imageFromSettings(b, s), layout: flasherLayout(b), evidence: 'defaults', catalogError: null,
});
const allFw: FirmwareIndex = { has: (ref) => official.some((r) => r.ref === ref) };
const old = findBuild(maps, 'r2023-10-31', '0115')!;       // emisar-d4v2-nofet, factory default 150

describe('bike flasher level above 120', () => {
  it("is valid for the 2023 build that ships it, and the editor's limit follows that build", () => {
    expect(defaultSettings(old).bike_flasher_brightness).toBe(150);
    expect(bikeMax(old)).toBe(150);
    expect(validate(old, { ...defaultSettings(old), bike_flasher_brightness: 130 })).toEqual([]);
    expect(validate(old, { ...defaultSettings(old), bike_flasher_brightness: 1 }).map((p) => p.key)).toContain('bike_flasher_brightness');
  });

  it('is lowered to 120 when updating to a release that ships 50, and the review says so', () => {
    const p = planUpdate(maps, light(old, { ...defaultSettings(old), bike_flasher_brightness: 130, ramp_style: 1 }), allFw);
    if (!p.ok) throw new Error(p.reason);
    expect(bikeMax(p.to)).toBe(120);
    expect(p.settings.bike_flasher_brightness).toBe(120);
    expect(p.settings.ramp_style).toBe(1);
    expect(p.losses).toContainEqual({ key: 'bike_flasher_brightness', message: `level 130 is above ${p.to.release.ref}'s highest, 120; set to 120` });
  });

  it('keeps a level of 120 or less as it is', () => {
    const p = planUpdate(maps, light(old, { ...defaultSettings(old), bike_flasher_brightness: 90 }), allFw);
    expect(p.ok && p.settings.bike_flasher_brightness).toBe(90);
    expect(p.ok && p.losses.some((l) => l.key === 'bike_flasher_brightness')).toBe(false);
  });
});
