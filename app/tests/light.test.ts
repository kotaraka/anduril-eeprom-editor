import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, imageFromSettings, type Build, type MapFile } from '../src/core/maps';
import { buildText, commitOf, identify, layoutAgrees, lightDefaults, lightSerial, madeForDates, planLightWrite, reportUrl, segmentHex, type LightRead } from '../src/core/light';
import { CALIBRATION } from '../src/core/preset';
import { parseHex } from '../src/core/hex';
import { auxColors, auxPatterns } from '../src/core/catalog';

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

  it('asks for the release when the build date is not a release, starting with the next release', () => {
    const id = identify(maps, light(b, { build: '2026-11-30' }));
    expect(id.exact).toBe(false);
    expect(id.preset).toEqual({ model: '0135', ref: 'r2026-12-11', into: '', target: '' });
  });

  it('preselects the release after a between-releases build, not the newest one', () => {
    // 0282 built from trunk dated 2026-09-12: its colours are numbered as in r2026-10-26,
    // not r2026-12-11 (which added Black at colour 0 with the same layout)
    const b10 = findBuild(maps, 'r2026-10-26', '0282')!;
    const id = identify(maps, light(b10, { build: '2026-09-12' }));
    expect(id.release).toBeNull();
    expect(id.preset!.ref).toBe('r2026-10-26');
    expect(id.note).toMatch(/r2026-10-26|2026-10-26/);
    // after the newest release: the newest
    expect(identify(maps, light(b10, { build: '2027-01-05' })).preset!.ref).toBe('r2026-12-11');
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

describe('planLightWrite (writeEeprom)', () => {
  const b12 = findBuild(maps, 'r2026-12-11', '0135')!;
  const b24 = findBuild(maps, 'r2024-04-20', '0135')!;
  const withFloor = (b: Build, n: number) => { const s = defaultSettings(b); (s.ramp_floors as number[])[0] = n; return s; };

  it('makes the image for the light\'s own firmware, settings block only, enforce when the widget knows it', () => {
    const p = planLightWrite(maps, b12, withFloor(b12, 9), light(b12));
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.layoutMode).toBe('enforce');
    expect(p.madeFor).toEqual({ model: '0135', build: '2026-12-11' });
    expect(p.convertedFrom).toBe(null);
    expect(p.changes).toEqual([expect.objectContaining({ to: 'level 9' })]);
    const hex = parseHex(p.eeprom, b12.target.eepromSize);
    expect(hex.bytes[b12.base - 1]).toBe(0xa5);
    expect(p.eeprom.split('\n')[0].slice(3, 7)).toBe('0000');                 // starts at the marker
    expect(p.problems).toEqual([]);
  });

  it('converts by meaning when only the meanings changed (same bytes, r2026-12-11 added Black)', () => {
    const a = findBuild(maps, 'r2026-10-26', '0282')!, z = findBuild(maps, 'r2026-12-11', '0282')!;
    const set = (b: Build, color: string) => {
      const s = defaultSettings(b);
      s.auxrgb_off_mode = (auxPatterns(b).find((x) => x.label === 'Low')!.value << 4) | auxColors(b).find((c) => c.label === color)!.value;
      return s;
    };
    const p = planLightWrite(maps, a, set(a, 'Green'), light(z));
    expect(p.ok && p.convertedFrom?.release.ref).toBe('r2026-10-26');
    expect(p.ok && p.settings.auxrgb_off_mode).toBe(set(z, 'Green').auxrgb_off_mode);
  });

  it('keeps the light\'s own calibration when asked (settings from another light)', () => {
    const own = defaultSettings(b12); own.voltage_correction = 25;            // this light's calibration
    const theirs = withFloor(b12, 9); theirs.voltage_correction = 14;          // another light's
    const r = light(b12, { eeprom: imageFromSettings(b12, own) });
    const p = planLightWrite(maps, b12, theirs, r, { keep: CALIBRATION });
    expect(p.ok && p.settings.voltage_correction).toBe(25);
    expect(p.ok && p.kept).toEqual(['voltage_correction']);
    expect(p.ok && (p.settings.ramp_floors as number[])[0]).toBe(9);           // everything else is written
    const q = planLightWrite(maps, b12, theirs, r);
    expect(q.ok && q.settings.voltage_correction).toBe(14);
  });

  it('treats a missing or empty serial as none', () => {
    expect(lightSerial({ serial: ' 4214 9178 ' })).toBe('42149178');
    expect(lightSerial({ serial: 'ab12' })).toBe('AB12');
    for (const s of [null, '', '0000000000', 'FFFFffff']) expect(lightSerial({ serial: s })).toBeNull();
  });

  it('carries a file of an older release over to the release the light runs', () => {
    const p = planLightWrite(maps, b24, withFloor(b24, 9), light(b12));
    expect(p.ok && p.convertedFrom?.release.ref).toBe('r2024-04-20');
    expect(p.ok && p.build.release.ref).toBe('r2026-12-11');
    expect(p.ok && p.changes.some((c) => c.to === 'level 9')).toBe(true);
  });

  it('uses the editor\'s map in advise mode for firmware the widget does not know', () => {
    const p = planLightWrite(maps, b24, withFloor(b24, 9), light(b24, { layout: null, evidence: null as never }));
    expect(p.ok && p.layoutMode).toBe('advise');
    expect(p.ok && p.build.release.ref).toBe('r2024-04-20');
  });

  it('takes the file\'s build for an unknown version only when the light\'s EEPROM fits it exactly', () => {
    const r = light(b24, { build: '2024-05-17', layout: null, eeprom: imageFromSettings(b24, withFloor(b24, 3)) });
    expect(planLightWrite(maps, b24, withFloor(b24, 9), r).ok).toBe(true);
    const junk = new Uint8Array(b24.target.eepromSize).fill(0x77); junk[0] = 0xa5;
    const no = planLightWrite(maps, b24, withFloor(b24, 9), { ...r, eeprom: junk });
    expect(no.ok).toBe(false);
  });

  it('refuses another model and a light without a version', () => {
    const other = findBuild(maps, 'r2026-12-11', '0136')!;
    expect(planLightWrite(maps, b12, defaultSettings(b12), light(other))).toMatchObject({ ok: false, reason: expect.stringMatching(/model 0136/) });
    expect(planLightWrite(maps, b12, defaultSettings(b12), light(b12, { build: null }))).toMatchObject({ ok: false });
  });

  it('lists every setting against the defaults on a light that never saved', () => {
    const p = planLightWrite(maps, b12, withFloor(b12, 9), light(b12, { eeprom: new Uint8Array(b12.target.eepromSize).fill(0xff) }));
    expect(p.ok && p.changes.length).toBe(1);
    expect(p.ok && p.note).toMatch(/never saved/);
  });

  it('writes Intel HEX of only the given range', () => {
    const img = Uint8Array.from({ length: 64 }, (_, i) => i);
    const lines = segmentHex(img, 3, 40, 16).trim().split('\n');
    expect(lines[0].slice(0, 9)).toBe(':10000300');
    expect(lines.at(-2)!.slice(0, 9)).toBe(':05002300');
    expect(lines.at(-1)).toBe(':00000001FF');
  });
});

describe('a Loneoceans commit newer than the maps', () => {
  const lo = findBuild(maps, 'loneoceans', '0461')!;
  const blank = new Uint8Array(lo.target.eepromSize).fill(0xff);
  const unknown = (eeprom: Uint8Array) => light(lo, { build: '0.1a2b3c4', layout: null, evidence: null as never, eeprom, serial: 'SECRET1' });

  it('is only a best guess on read when the light never saved', () => {
    const id = identify(maps, unknown(blank));
    expect(id.release!.ref).toBe('loneoceans');
    expect(id.exact).toBe(false);
    expect(id.note).toMatch(/best guess/);
  });

  it('is refused on write when the light never saved, with a report link', () => {
    const p = planLightWrite(maps, lo, defaultSettings(lo), unknown(blank));
    expect(p.ok).toBe(false);
    if (p.ok) return;
    expect(p.reason).toMatch(/newer than the editor's maps/);
    expect(p.reason).not.toMatch(/workflow/i);
    expect(p.report).toMatch(/^https:\/\/github\.com\/kotaraka\/anduril-eeprom-editor\/issues\/new\?title=/);
    expect(decodeURIComponent(p.report!)).toMatch(/0461\.0\.1a2b3c4/);
  });

  it('is written in advise mode when the light\'s saved settings fit the map', () => {
    const p = planLightWrite(maps, lo, defaultSettings(lo), unknown(imageFromSettings(lo, defaultSettings(lo))));
    expect(p.ok && p.layoutMode).toBe('advise');
  });

  it('reports the version, not the serial number', () => {
    const u = decodeURIComponent(reportUrl(unknown(blank)));
    expect(u).toMatch(/Version string: 0461\.0\.1a2b3c4/);
    expect(u).not.toMatch(/SECRET1/);
  });
});

describe('custom length bytes', () => {
  const b = findBuild(maps, 'r2026-12-11', '0113')!;
  const end = b.base + b.configSize;
  it('are written as they are, past the map, and switch the flasher to advise', () => {
    const r = light(b);
    const bytes = r.eeprom.slice(); bytes[end] = 0x42; bytes[end + 1] = 0x43;
    const pl = planLightWrite(maps, b, defaultSettings(b), r, { custom: { bytes, from: end, to: end + 4 } });
    if (!pl.ok) throw new Error(pl.reason);
    expect(pl.custom).toEqual({ from: end, to: end + 4, changed: 2, dropped: false });
    expect(pl.layoutMode).toBe('advise');
    expect(parseHex(pl.eeprom).bytes[end]).toBe(0x42);
    const same = planLightWrite(maps, b, defaultSettings(b), r, { custom: { bytes: r.eeprom, from: end, to: end + 4 } });
    if (!same.ok) throw new Error(same.reason);
    expect(same.layoutMode).toBe('enforce');
    expect(same.custom?.changed).toBe(0);
  });
  it('are left out when the light runs another release', () => {
    const old = findBuild(maps, 'r2025-07-07', '0113')!;
    const r = light(old);
    const pl = planLightWrite(maps, b, defaultSettings(b), r, { custom: { bytes: r.eeprom, from: end, to: end + 4 } });
    if (!pl.ok) throw new Error(pl.reason);
    expect(pl.custom?.dropped).toBe(true);
    expect(pl.layoutMode).toBe('enforce');
  });
});
