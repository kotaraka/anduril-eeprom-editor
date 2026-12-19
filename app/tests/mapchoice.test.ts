import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { configFromImage, decodeConfig, findBuild, type Build, type MapFile } from '../src/core/maps';
import { identify, mapChoices, type LightRead } from '../src/core/light';
import { planDefaultsUpdate, planUpdate } from '../src/core/update';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const flasherLayout = (b: Build) => ({
  eepStart: b.base - 1, size: b.configSize, defaults: b.target.defaults,
  fields: b.fields.map((f) => ({ name: f.raw, offset: f.offset, type: (f.signed ? 'i' : 'u') + 8 * (f.esize || f.size), count: f.count })),
});
// a real KR1AA (0162) on a development build 2025-07-07+3 (reported 2026-12-18): the firmware is the
// D3AA's of r2025-07-07 (its defaults are in the flash), 0162 itself first appears in r2026-08-11
const EE = 'a50102050a0a828282020705000001000000010000040104000000000000294332020832fb001802100400781e98ffffffffffffffffffffffffffffffffffff';
const d3aa = findBuild(maps, 'r2025-07-07', '0161')!;
const light = (over: Partial<LightRead> = {}): LightRead => {
  const eeprom = new Uint8Array(256).fill(0xff);
  eeprom.set(EE.match(/../g)!.map((h) => parseInt(h, 16)));
  return { model: '0162', build: '2025-07-07', mcu: 'avr32dd20', name: null, serial: '4222', eeprom,
           layout: flasherLayout(d3aa), evidence: 'defaults', catalogError: null, ...over };
};
const all = { has: () => true };

describe('a light whose model has no release at its build date', () => {
  it('is not identified', () => {
    expect(identify(maps, light()).release).toBeNull();
    expect(planUpdate(maps, light(), all).ok).toBe(false);
  });
  it('is offered the maps that fit, the one with its firmware\'s defaults first', () => {
    const c = mapChoices(maps, light());
    expect(c[0].build.release.ref).toBe('r2025-07-07');
    expect(c[0].build.target.model).toBe('0161');
    expect(c[0].defaultsMatch).toBe(true);
    // the 0162 map of r2026-08-11 has another layout: not offered
    expect(c.some((x) => x.build.target.model === '0162')).toBe(false);
  });
  it('updates with the chosen map, settings carried over to the newest 0162', () => {
    const p = planUpdate(maps, light(), all, undefined, { ref: 'r2025-07-07', model: '0161' });
    if (!p.ok) throw new Error(p.reason);
    expect(p.to.target.model).toBe('0162');
    expect(p.confirm[0]).toMatch(/read with the r2025-07-07 map of model 0161/);
    const own = decodeConfig(d3aa, configFromImage(d3aa, light().eeprom));
    expect(p.settings.ramp_floors).toEqual(own.ramp_floors);
    expect(p.settings.ramp_ceils).toEqual(own.ramp_ceils);
    expect(p.settings.therm_ceil).toBe(own.therm_ceil);
  });
  it('refuses a map that isn\'t offered', () => {
    const p = planUpdate(maps, light(), all, undefined, { ref: 'r2026-08-11', model: '0162' });
    expect(p.ok).toBe(false);
  });
  it('without the flasher\'s layout, finds the firmware\'s defaults in its flash', () => {
    const flash = new Uint8Array(32768).fill(0xff);
    flash.set(d3aa.target.defaults.match(/../g)!.map((h) => parseInt(h, 16)), 0x1234);
    const c = mapChoices(maps, light({ layout: null, backup: { sections: { flash: { data: flash } } } }));
    expect(c[0].build.target.model).toBe('0161');
    expect(c[0].defaultsMatch).toBe(true);
    expect(c.slice(1).every((x) => !x.defaultsMatch)).toBe(true);
  });
  it('without the flasher\'s layout, still offers the maps the saved settings fit', () => {
    const c = mapChoices(maps, light({ layout: null }));
    expect(c.length).toBeGreaterThan(0);
    expect(c[0].build.release.ref).toBe('r2025-07-07');
  });
  it('with settings that fit no map, offers the firmware alone with its defaults', () => {
    const bad = light({ layout: null, eeprom: new Uint8Array(256).fill(0xee).fill(0xa5, 0, 1) });
    expect(mapChoices(maps, bad)).toEqual([]);
    const d = planDefaultsUpdate(maps, bad, all);
    if (!d.ok) throw new Error(d.reason);
    expect(d.to.target.model).toBe('0162');
    expect(d.source.model).toBe('0162');
    // never when a map fits: then the settings are carried over
    expect(planDefaultsUpdate(maps, light(), all).ok).toBe(false);
  });
});

describe('a light on a build between releases: a one-way ticket out (2.2.3)', () => {
  const kr1aa = maps.releases.filter((r) => !r.unreleased && !r.unofficial && r.targets.some((t) => t.model === '0162'));
  it.each(kr1aa.map((r) => r.ref))('can go to %s, any release that has its model, never as a downgrade', (ref) => {
    const p = planUpdate(maps, light(), all, undefined, { ref: 'r2025-07-07', model: '0161' }, ref);
    if (!p.ok) throw new Error(p.reason);
    expect(p.to.release.ref).toBe(ref);
    expect(p.to.target.model).toBe('0162');
    expect(p.upToDate).toBe(false);
    expect(p.confirm.some((c) => /downgrade/.test(c))).toBe(false);
  });
});
