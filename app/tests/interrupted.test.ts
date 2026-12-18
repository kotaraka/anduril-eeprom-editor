import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, imageFromSettings, type Build, type MapFile } from '../src/core/maps';
import { type LightRead } from '../src/core/light';
import { forgetInterrupted, interruptedFor, interruptedTarget, rememberInterrupted, runsOld, runsTarget, type Interrupted } from '../src/core/interrupted';
import { planUpdate } from '../src/core/update';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const flasherLayout = (b: Build) => ({
  eepStart: b.base - 1, size: b.configSize,
  fields: b.fields.map((f) => ({ name: f.raw, offset: f.offset, type: (f.signed ? 'i' : 'u') + 8 * (f.esize || f.size), count: f.count })),
});
const light = (b: Build, serial: string | null, blank = false): LightRead => {
  const eeprom = imageFromSettings(b, defaultSettings(b));
  if (blank) eeprom.fill(0xff);
  return { model: b.target.model, build: b.release.date, mcu: b.target.mcu, name: b.target.name, serial,
           eeprom, layout: flasherLayout(b), evidence: 'identical', catalogError: null };
};
const official = maps.releases.filter((r) => !r.unofficial && !r.unreleased && r.targets.some((t) => t.model === '0211'));
const newest = findBuild(maps, official[0].ref, '0211')!;
const older = findBuild(maps, official[official.length - 1].ref, '0211')!;
const S = 'AABBCCDDEEFF00112233';

describe('interrupted updates', () => {
  const p = planUpdate(maps, light(older, S), { has: () => true });
  if (!p.ok) throw new Error(p.reason);
  const x: Interrupted = { serial: S, model: '0211', mcu: older.target.mcu, name: 'x', from: older.release.ref, fromRef: older.release.ref, to: newest.release.ref,
    toRef: p.to.release.ref, settings: { ...p.settings, ramp_style: 1 }, at: '2026-12-17T00:00:00Z' };

  it('are found again for the same light only', () => {
    const list = rememberInterrupted([], x);
    expect(interruptedFor(list, light(newest, S))).toEqual(x);
    expect(interruptedFor(list, light(newest, 'FFEE'))).toBeNull();
    expect(forgetInterrupted(list, light(newest, S))).toEqual([]);
    // a newer failure of the same light replaces the older one
    expect(rememberInterrupted(list, { ...x, at: 'later' })).toHaveLength(1);
  });

  it('match a light without a serial by model and MCU', () => {
    const y = { ...x, serial: null };
    const list = rememberInterrupted([], y);
    expect(interruptedFor(list, light(newest, null))).toEqual(y);
    expect(interruptedFor(list, light(newest, S))).toBeNull();
  });

  it('are finished only when the light runs the new firmware', () => {
    expect(runsTarget(maps, light(newest, S, true), x)).toBe(true);    // flashed, settings erased
    expect(runsTarget(maps, light(newest, S), x)).toBe(true);
    expect(runsTarget(maps, light(older, S), x)).toBe(false);          // the flash never happened
    expect(interruptedTarget(maps, x)?.release.ref).toBe(newest.release.ref);
    // dropped only when the old firmware is still there; unknown firmware (a cut-off flash) keeps it
    expect(runsOld(maps, light(older, S), x)).toBe(true);
    expect(runsOld(maps, light(newest, S), x)).toBe(false);
    expect(runsOld(maps, { ...light(older, S), build: null, layout: null }, x)).toBe(false);
  });
});
