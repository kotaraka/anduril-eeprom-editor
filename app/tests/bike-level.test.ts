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
    expect(p.losses).toContainEqual({ key: 'bike_flasher_brightness', message: `level 130 is above ${p.to.release.ref}'s highest, 120; set to 120`, kind: 'noted' });
  });

  it('keeps a level of 120 or less as it is', () => {
    const p = planUpdate(maps, light(old, { ...defaultSettings(old), bike_flasher_brightness: 90 }), allFw);
    expect(p.ok && p.settings.bike_flasher_brightness).toBe(90);
    expect(p.ok && p.losses.some((l) => l.key === 'bike_flasher_brightness')).toBe(false);
  });
});

describe('strobe speed out of range (2.2.5)', () => {
  const now = findBuild(maps, official[0].ref, '0115')!;
  it('counts as a stray value and is repaired before an update, not refused by the widget', () => {
    const s = defaultSettings(now);
    const sd = [...(s.strobe_delays as number[])];
    sd[0] = 3;
    expect(validate(now, { ...s, strobe_delays: sd }).map((p) => p.key)).toEqual(['strobe_delays']);
    const older = official.find((r) => r.ref !== official[0].ref && r.targets.some((t) => t.model === '0115'))!;
    const from = findBuild(maps, older.ref, '0115')!;
    const fs = defaultSettings(from), fsd = [...(fs.strobe_delays as number[])];
    fsd[0] = 3;
    const p = planUpdate(maps, light(from, { ...fs, strobe_delays: fsd, ramp_style: 1 }), allFw);
    if (!p.ok) throw new Error(p.reason);
    expect(p.repaired.map((x) => x.key)).toEqual(['strobe_delays']);
    expect((p.settings.strobe_delays as number[]).every((x) => x >= 8)).toBe(true);
    expect(p.settings.ramp_style).toBe(1);
  });
  it('255 is valid', () => {
    const s = defaultSettings(now);
    expect(validate(now, { ...s, strobe_delays: (s.strobe_delays as number[]).map(() => 255) })).toEqual([]);
  });
});
