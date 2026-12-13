import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, imageFromSettings, type Build, type MapFile } from '../src/core/maps';
import { buildText, commitOf, identify, layoutAgrees, lightDefaults, madeForDates, type LightRead } from '../src/core/light';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));

// the flasher's layout format, made from one of our builds
const flasherLayout = (b: Build) => ({
  eepStart: b.base - 1, size: b.configSize,
  fields: b.fields.map((f) => ({ name: f.raw, offset: f.offset, type: (f.signed ? 'i' : 'u') + 8 * (f.esize || f.size), count: f.count })),
});

const light = (b: Build, over: Partial<LightRead> = {}): LightRead => ({
  model: b.target.model, build: b.release.date, mcu: b.target.mcu, name: b.target.name, serial: null,
  eeprom: imageFromSettings(b, defaultSettings(b)), layout: flasherLayout(b), evidence: 'identical', catalogError: null, ...over,
});

describe('read from light', () => {
  const b = findBuild(maps, 'r2026-12-11', '0135')!;

  it('agrees with a layout made the flasher\'s way', () => {
    expect(layoutAgrees(b, flasherLayout(b))).toBe(true);
    const moved = flasherLayout(b);
    moved.fields[3] = { ...moved.fields[3], offset: moved.fields[3].offset + 1 };
    expect(layoutAgrees(b, moved)).toBe(false);
  });

  it('opens straight in the release the build date names', () => {
    const id = identify(maps, light(b));
    expect(id.exact).toBe(true);
    expect(id.release!.ref).toBe('r2026-12-11');
    expect(id.preset).toEqual({ model: '0135', ref: 'r2026-12-11', into: 'r2026-12-11', target: '' });
  });

  it('treats a light that never saved its settings as a fit', () => {
    const id = identify(maps, light(b, { eeprom: new Uint8Array(b.target.eepromSize).fill(0xff) }));
    expect(id.exact).toBe(true);
    expect(id.note).toMatch(/never saved/);
  });

  it('asks for the release when the build date is not a release', () => {
    const id = identify(maps, light(b, { build: '2026-11-30' }));
    expect(id.exact).toBe(false);
    expect(id.preset).toEqual({ model: '0135', ref: '', into: '', target: '' });
  });

  it('asks when the flasher\'s layout disagrees with the map', () => {
    const lay = flasherLayout(b);
    lay.size += 1;
    const id = identify(maps, light(b, { layout: lay }));
    expect(id.exact).toBe(false);
    expect(id.layoutAgrees).toBe(false);
  });

  it('works without a layout from the flasher (build not in its catalog)', () => {
    const old = findBuild(maps, 'r2023-12-03', '0135')!;
    const id = identify(maps, light(old, { layout: null, evidence: null }));
    expect(id.exact).toBe(true);
    expect(id.layoutAgrees).toBe(null);
  });

  it('reports an unknown model', () => {
    const id = identify(maps, light(b, { model: '9999' }));
    expect(id.preset).toBeUndefined();
    expect(id.note).toMatch(/9999/);
  });
});

describe('write to light', () => {
  it('names the build itself first, then identical releases', () => {
    const b = findBuild(maps, 'r2024-04-20', '0135')!;
    const dates = madeForDates(maps, b);
    expect(dates[0]).toBe('2024-04-20');
    for (const d of dates.slice(1)) {
      const r = maps.releases.find((x) => x.date === d)!;
      expect(r.unofficial).toBeFalsy();
    }
  });

  it('offers nothing else for a fork build that matches no release', () => {
    expect(madeForDates(maps, findBuild(maps, 'loneoceans', '0200')!)).toEqual(['2026-10-22']);
  });
});

describe('fork build without release tags (MODEL.0.<hash>)', () => {
  const lone = maps.releases.find((r) => r.unofficial)!;
  const b = findBuild(maps, lone.ref, '0461')!;
  // EEPROM of a FireFlies Lume X1 on Loneoceans commit 7b19a51, as the flasher read it
  const eeprom = new Uint8Array(256).fill(0xff);
  eeprom.set(Uint8Array.from(Buffer.from(
    'a500020808107d7d7102060500000100000001000004010400000000000029433202073200001802100300781e98', 'hex')), 0);

  it('reads the commit of the build', () => {
    expect(commitOf('0.7b19a51')).toBe('7b19a51');
    expect(commitOf('2026-10-22')).toBe(null);
    expect(buildText('0.7b19a51')).toBe('commit 7b19a51');
  });

  it('opens a build dated by ToyKeeper\'s nearest tag (2023-12-03+36) in the Loneoceans release', () => {
    const id = identify(maps, light(b, { build: '2023-12-03', eeprom, evidence: 'defaults' }));
    expect(id.release!.ref).toBe(lone.ref);
    expect(id.exact).toBe(true);
  });

  it('does not take the fork release when the EEPROM does not fit it', () => {
    const bad = eeprom.slice(); bad[1] = 0xee; bad[2] = 0xee;
    const id = identify(maps, light(b, { build: '2023-12-03', eeprom: bad, evidence: 'defaults' }));
    expect(id.release).toBe(null);
  });

  it('opens straight in the Loneoceans release', () => {
    const id = identify(maps, light(b, { build: '0.7b19a51', eeprom, evidence: 'defaults' }));
    expect(id.release!.ref).toBe(lone.ref);
    expect(id.exact).toBe(true);
  });
});

describe('Loneoceans builds of both layouts', () => {
  const hist = JSON.parse(readFileSync('../tools/extract/forks-history.json', 'utf8'));

  it('opens a build with the older layout in the pre-2026 release', () => {
    const old = findBuild(maps, 'loneoceans-2025', '0461')!;
    const id = identify(maps, light(old, { build: '0.f9a8022', evidence: 'defaults' }));
    expect(id.release!.ref).toBe('loneoceans-2025');
    expect(id.exact).toBe(true);
  });

  it('opens a build with the current layout in the current release', () => {
    const cur = findBuild(maps, 'loneoceans', '0461')!;
    expect(identify(maps, light(cur, { build: '0.7b19a51', evidence: 'defaults' })).release!.ref).toBe('loneoceans');
  });

  it('shows a never-saved light the defaults found in its flash', () => {
    const cur = findBuild(maps, 'loneoceans', '0461')!;
    const v = hist.loneoceans.find((x: { model: string }) => x.model === '0461');  // 30c0e77: post-off voltage 4 s
    const r = light(cur, { build: '0.30c0e77', evidence: 'defaults', layout: { ...flasherLayout(cur), defaults: v.defaults } });
    const s = lightDefaults(cur, r), d = defaultSettings(cur);
    const differ = Object.keys(d).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(d[k]));
    expect(differ).toHaveLength(1);
    expect(lightDefaults(cur, light(cur))).toEqual(d);
  });
});
