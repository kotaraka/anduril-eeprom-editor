import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { findBuild, type Build, type MapFile } from '../src/core/maps';
import { identify, type LightRead } from '../src/core/light';
import { planUpdate } from '../src/core/update';
import { parseHex } from '../src/core/hex';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const flasherLayout = (b: Build) => ({
  eepStart: b.base - 1, size: b.configSize,
  fields: b.fields.map((f) => ({ name: f.raw, offset: f.offset, type: (f.signed ? 'i' : 'u') + 8 * (f.esize || f.size), count: f.count })),
});
// a real KR4 on r2023-12-03 (reported 2026-12-17): its blink_channel holds 0x8A, everything else is in range
const KR4 = 'a500010b0b0b8282780107050000000000000100008a01040000000000002943320207410018090400781e9815ffffff';
const kr4 = findBuild(maps, 'r2023-12-03', '0211')!;
const light = (hex: string, over: Partial<LightRead> = {}): LightRead => {
  const eeprom = new Uint8Array(256).fill(0xff);
  eeprom.set(hex.match(/../g)!.map((h) => parseInt(h, 16)));
  return { model: '0211', build: '2023-12-03', mcu: 'attiny1634', name: kr4.target.name, serial: null,
           eeprom, layout: flasherLayout(kr4), evidence: 'defaults', catalogError: null, ...over };
};
const all = { has: () => true };

describe('a stray value out of range on a light whose build is certain', () => {
  it('is named, and the build is still r2023-12-03', () => {
    const id = identify(maps, light(KR4));
    expect(id.release?.ref).toBe('r2023-12-03');
    expect(id.exact).toBe(false);
    expect(id.bad?.map((x) => [x.key, x.value])).toEqual([['blink_channel', '138']]);
    expect(id.note).toMatch(/Channel for number blinks \(blink_channel\) holds 138, out of range 0–7/);
    expect(id.note).toMatch(/factory reset/);
  });

  it('is reset to its default by Automatic Firmware Update, the rest carried over', () => {
    const p = planUpdate(maps, light(KR4), all);
    if (!p.ok) throw new Error(p.reason);
    expect(p.repaired.map((x) => x.key)).toEqual(['blink_channel']);
    expect(p.settings.blink_channel).toBe(0);
    expect(p.settings.simple_ui_active).toBe(0);
    expect(p.settings.therm_ceil).toBe(65);
    expect(p.upToDate).toBe(false);
    const img = parseHex(p.eeprom).bytes;
    expect(img[0]).toBe(0xa5);
  });

  it('is not "up to date" even on the newest release, since writing fixes it', () => {
    const newest = maps.releases.find((r) => !r.unofficial && !r.unreleased && r.targets.some((t) => t.model === '0211'))!;
    const b = findBuild(maps, newest.ref, '0211')!;
    const eeprom = new Uint8Array(256).fill(0xff);
    eeprom[0] = 0xa5; eeprom.set(b.defaults, 1);
    eeprom[1 + b.byKey.get('blink_channel')!.offset] = 0x8a;
    const p = planUpdate(maps, { ...light(KR4), build: newest.date, eeprom, layout: flasherLayout(b) }, all);
    if (!p.ok) throw new Error(p.reason);
    expect(p.upToDate).toBe(false);
    expect(p.repaired.length).toBe(1);
  });

  it('needs the flasher\'s layout to agree, and few bad values', () => {
    expect(identify(maps, light(KR4, { layout: null })).bad).toBeUndefined();
    expect(planUpdate(maps, light(KR4, { layout: null }), all).ok).toBe(false);
    // three settings out of range is not a stray byte: the map may be wrong
    const b = Array.from(KR4.match(/../g)!);
    b[1 + kr4.byKey.get('ramp_style')!.offset] = '07';
    b[1 + kr4.byKey.get('strobe_type')!.offset] = '33';
    const id = identify(maps, light(b.join('')));
    expect(id.bad).toBeUndefined();
    expect(id.note).toMatch(/doesn't fit the r2023-12-03 map cleanly/);
    expect(planUpdate(maps, light(b.join('')), all).ok).toBe(false);
  });
});
