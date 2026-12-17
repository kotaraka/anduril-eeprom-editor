import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseHex, writeHex } from '../src/core/hex';
import {
  candidatesFor, compatGroups, configFromImage, decodeConfig, defaultSettings, describeReleases,
  findBuild, imageFromSettings, type Build, type MapFile,
} from '../src/core/maps';
import {
  auxColors, auxPatterns, countInvalid, freshSettings, fromSemantic, loadImage, meaningDiff, meaningSignature, toSemantic, validate,
} from '../src/core/catalog';

const maps: MapFile = JSON.parse(
  readFileSync(join(__dirname, '../src/data/maps.json'), 'utf8'));
const fx = (n: string) => readFileSync(join(__dirname, 'fixtures', n), 'utf8');

// dumps from the author's lights; release and model are known
const DUMPS: [string, string, string][] = [
  ['eeprom_d2-070725.hex', 'r2025-07-07', '0135'],
  ['eeprom_250707-kr4.hex', 'r2025-07-07', '0211'],
  ['eeprom_250707-kr4-nofet.hex', 'r2025-07-07', '0212'],
  ['eeprom_250707-dm11-boost.hex', 'r2025-07-07', '0273'],
  ['eeprom_D3AA.hex', 'r2025-07-07', '0161'],
  // flashed with an older release than the others: 69-byte 2ch layout
  ['eeprom_D4V2-2ch.hex', 'r2025-04-29', '0135'],
];

// Hank and FireFlies lights with loneoceans Lume drivers
const LUME = ['0200', '0201', '0202', '0203', '0204', '0205', '0206', '0281', '0282', '0283', '0284',
  '0443', '0444', '0451', '0452', '0453', '0461', '0462', '0463'];

describe('intel hex', () => {
  it('round-trips the dumps text-exact', () => {
    for (const [f] of DUMPS) {
      const text = fx(f);
      const img = parseHex(text, 256);
      expect(img.bytes.length).toBe(256);
      expect(img.recordLength).toBe(32);
      expect(writeHex(img.bytes, img.recordLength)).toBe(text.replace(/\r\n/g, '\n'));
    }
  });
  it('rejects a bad checksum', () => {
    expect(() => parseHex(':10000000A500020A0A0A9682820107050000000085\n:00000001FF')).toThrow();
  });
});

describe('maps', () => {
  it('every build has its settings inside its EEPROM', () => {
    const bad: string[] = [];
    for (const r of maps.releases) for (const t of r.targets) {
      const b = findBuild(maps, r.ref, t.model)!;
      if (b.base + b.configSize > t.eepromSize) bad.push(`${r.ref} ${t.model}: ${b.base}+${b.configSize} > ${t.eepromSize}`);
    }
    expect(bad).toEqual([]);
  });
  it('has all releases with targets', () => {
    const official = maps.releases.filter((r) => !r.unofficial);
    expect(official.length).toBeGreaterThanOrEqual(10);
    // in 2023 ToyKeeper moved lights to the multi-channel code a few at a time: r2023-05-30 built
    // only 11 of them (plus attiny1616 ones), r2023-10-31 most; every release since builds them all
    for (const r of official) expect(r.targets.length).toBeGreaterThan(r.date >= '2023-12-03' ? 60 : 10);
  });

  it('lists the Loneoceans fork last, with only the Lume lights', () => {
    const forks = maps.releases.slice(-2);
    expect(forks.map((r) => r.ref)).toEqual(['loneoceans', 'loneoceans-2025']);
    expect(forks.every((r) => r.unofficial)).toBe(true);
    expect(forks[0].label).toBe('Loneoceans (unofficial, latest)');
    expect(forks[0].targets.map((t) => t.model)).toEqual(LUME);
    // the layout before 30c0e77 (2026-02-15), for lights built from July 2024 to February 2026
    expect(forks[1].label).toBe('Loneoceans (unofficial, before Feb 2026)');
    expect(forks[1].targets.map((t) => t.model)).toEqual(['0281', '0282', '0443', '0444', '0451', '0452', '0461', '0462', '0463']);
    expect(maps.releases.filter((r) => r.unofficial)).toHaveLength(2);
  });

  it('factory defaults validate for every build', () => {
    const bad: string[] = [];
    for (const r of maps.releases)
      for (const t of r.targets) {
        const b = findBuild(maps, r.ref, t.model)!;
        const p = validate(b, defaultSettings(b));
        if (p.length) bad.push(`${r.ref} ${t.name}: ${p.map((x) => x.key + ' ' + x.message).join(', ')}`);
      }
    expect(bad).toEqual([]);
  });

  it('recognises each dump and saves it back byte-exact', () => {
    for (const [f, ref, model] of DUMPS) {
      const img = parseHex(fx(f), 256).bytes;
      const c = candidatesFor(maps, img, countInvalid);
      const top = c.filter((x) => x.exact && x.invalid === 0);
      expect(top.some((x) => x.release.ref === ref && x.target.model === model), f).toBe(true);
      const b = findBuild(maps, ref, model)!;
      const s = decodeConfig(b, configFromImage(b, img));
      expect(validate(b, s), f).toEqual([]);
      expect(Array.from(imageFromSettings(b, s, img))).toEqual(Array.from(img));
    }
  });

  it('new image from defaults has marker and FF padding', () => {
    const b = findBuild(maps, 'r2026-10-26', '0135')!;
    const img = imageFromSettings(b, defaultSettings(b));
    expect(img[0]).toBe(0xa5);
    expect(img.length).toBe(256);
    expect(img[1 + b.configSize]).toBe(0xff);
  });
});

describe('release conversion', () => {
  it('keeps aux colors when black is added in r2026-12-11', () => {
    const rel = findBuild(maps, 'r2026-10-26', '0135')!;
    const trunk = findBuild(maps, 'r2026-12-11', '0135')!;
    const s = defaultSettings(rel);
    s.auxrgb_off_mode = 0x14;   // low, blue on r2026-10-26
    const { settings, losses } = fromSemantic(trunk, toSemantic(rel, s), defaultSettings(trunk));
    expect(losses).toEqual([]);
    expect(settings.auxrgb_off_mode).toBe(0x15);
    expect(auxColors(trunk)[0].name).toBe('aux_rgb_black_e');
  });

  it('reports black when going back to a release', () => {
    const rel = findBuild(maps, 'r2026-10-26', '0135')!;
    const trunk = findBuild(maps, 'r2026-12-11', '0135')!;
    const s = defaultSettings(trunk);
    s.auxrgb_off_mode = 0x10;   // low, black
    const { losses } = fromSemantic(rel, toSemantic(trunk, s), defaultSettings(rel));
    expect(losses.map((l) => l.key)).toContain('auxrgb_off_mode');
  });

  it('moves a 2025 dump to the latest release', () => {
    const old = findBuild(maps, 'r2025-07-07', '0135')!;
    const cur = findBuild(maps, 'r2026-10-26', '0135')!;
    const img = parseHex(fx('eeprom_d2-070725.hex'), 256).bytes;
    const s = decodeConfig(old, configFromImage(old, img));
    const { settings, losses } = fromSemantic(cur, toSemantic(old, s), defaultSettings(cur));
    expect(validate(cur, settings)).toEqual([]);
    expect(settings.ramp_2c_style).toBe(2);
    expect(settings.simple_ui_active).toBe(0);
    // old voltage correction (center 7) maps onto new (center 20)
    expect(settings.voltage_correction).toBe(20);
    expect(losses.filter((l) => l.key !== 'aux_while_on')).toEqual([]);
  });

  it('lists breathing patterns on AW2016 lights', () => {
    const x1c = findBuild(maps, 'r2026-10-26', '0283')!;
    expect(auxPatterns(x1c).map((p) => p.label)).toContain('Breathing');
  });
});

describe('compatibility groups', () => {
  const groupsFor = (img: Uint8Array, model: string) => {
    const c = candidatesFor(maps, img, countInvalid);
    return compatGroups(maps, model, meaningSignature, (b) =>
      c.some((x) => x.exact && x.invalid === 0 && x.target.model === model && x.release.ref === b.release.ref));
  };

  it('groups the older 2ch releases that store settings identically', () => {
    const img = parseHex(fx('eeprom_D4V2-2ch.hex'), 256).bytes;
    const fit = groupsFor(img, '0135').filter((g) => g.fits);
    // same bytes throughout; r2023-12-03 stands apart only because its voltage correction clicks are 0.05 V, not 0.04 V
    expect(fit.map((g) => g.releases.map((r) => r.ref).sort()))
      .toEqual([['r2024-04-01', 'r2024-04-20', 'r2025-04-29'], ['r2023-12-03']]);
    expect(describeReleases(fit[0].releases, maps.releases)).toBe('r2024-04-01 → r2025-04-29 (3 releases)');
  });

  it('a 2025-07-07 dump is compatible with that release only', () => {
    const img = parseHex(fx('eeprom_d2-070725.hex'), 256).bytes;
    const fit = groupsFor(img, '0135').filter((g) => g.fits);
    expect(fit.map((g) => g.releases.map((r) => r.ref))).toEqual([['r2025-07-07']]);
  });

  it('flags r2026-12-11 vs r2026-10-26 as same layout, different aux colors', () => {
    const b = findBuild(maps, 'r2026-10-26', '0135')!;
    const img = imageFromSettings(b, defaultSettings(b));
    const fit = groupsFor(img, '0135').filter((g) => g.fits);
    const refs = fit.map((g) => g.releases.map((r) => r.ref));
    expect(refs.some((x) => x.includes('r2026-10-26'))).toBe(true);
    expect(refs.some((x) => x.includes('r2026-12-11'))).toBe(true);
    const trunk = findBuild(maps, 'r2026-12-11', '0135')!;
    expect(meaningDiff(b, trunk)).toEqual(['aux color numbering']);
  });
});

describe('upgrade review marks', () => {
  const upgrade = (file: string, from: string, to: string, model: string) => {
    const a = findBuild(maps, from, model)!, b = findBuild(maps, to, model)!;
    const sem = toSemantic(a, decodeConfig(a, configFromImage(a, parseHex(fx(file), 256).bytes)));
    const r = fromSemantic(b, sem, defaultSettings(b));
    return freshSettings(a, b, sem, r.losses);
  };
  it('marks settings that did not exist in the old release', () => {
    const f = upgrade('eeprom_d2-070725.hex', 'r2025-07-07', 'r2026-10-26', '0135');
    expect(f.aux_while_on.kind).toBe('new');
    expect(f.auxrgb_off_mode.kind).toBe('options');
    expect(f.ramp_2c_style).toBeUndefined();
  });
  it('notes new channel modes and aux choices', () => {
    const f = upgrade('eeprom_D3AA.hex', 'r2025-07-07', 'r2026-10-26', '0161');
    expect(f.channel_modes_enabled.note).toContain('Aux, any color');
    const t = upgrade('eeprom_D4V2-2ch.hex', 'r2025-04-29', 'r2026-12-11', '0135');
    expect(t.auxrgb_off_mode.note).toContain('Black');
    expect(t.aux_low_ramp_level.kind).toBe('new');
  });
});

describe('files that fit no release', () => {
  const latest = findBuild(maps, 'r2026-12-11', '0135')!;
  it('fills fields past the end of a short file from the latest release defaults', () => {
    // 69-byte file opened with the 71-byte r2025-07-07 layout
    const b = findBuild(maps, 'r2025-07-07', '0135')!;
    const img = parseHex(fx('eeprom_D4V2-2ch.hex'), 256).bytes;
    const r = loadImage(b, img, false, latest, decodeConfig, defaultSettings);
    expect(r.fileBytes).toBe(69);
    expect(Object.keys(r.fresh).length).toBeGreaterThan(0);
    for (const k of Object.keys(r.fresh)) {
      const f = b.byKey.get(k)!;
      expect(f.offset + f.size).toBeGreaterThan(69);
    }
    expect(r.extra).toBeNull();
  });
  it('keeps and reports bytes past the end of the layout', () => {
    const b = findBuild(maps, 'r2025-07-07', '0135')!;
    const img = parseHex(fx('eeprom_d2-070725.hex'), 256).bytes.slice();
    img[72] = 5; img[73] = 7;              // two extra settings bytes from a custom build
    const r = loadImage(b, img, false, latest, decodeConfig, defaultSettings);
    expect(r.extra).toEqual({ from: 72, to: 73 });
    expect(r.fresh).toEqual({});
    const out = imageFromSettings(b, r.settings, img);
    expect([out[72], out[73]]).toEqual([5, 7]);
    expect(Array.from(out)).toEqual(Array.from(img));
  });
  it('changes nothing for a file that fits', () => {
    const b = findBuild(maps, 'r2025-07-07', '0135')!;
    const img = parseHex(fx('eeprom_d2-070725.hex'), 256).bytes;
    const r = loadImage(b, img, true, latest, decodeConfig, defaultSettings);
    expect(r.fresh).toEqual({});
    expect(r.extra).toBeNull();
  });
});

describe('loneoceans fork', () => {
  const fork = findBuild(maps, 'loneoceans', '0200')!;
  const tk = findBuild(maps, 'r2026-12-11', '0200')!;

  it('a fork Lume N1 file fits the fork, not the official N1 build', () => {
    const img = imageFromSettings(fork, defaultSettings(fork));
    const fits = candidatesFor(maps, img, (b, s) => countInvalid(b, s))
      .filter((c) => c.exact && c.invalid === 0 && c.target.model === '0200').map((c) => c.release.ref);
    expect(fits).toEqual(['loneoceans']);
  });

  it('keeps the fork in its own compatibility group', () => {
    const img = imageFromSettings(findBuild(maps, 'loneoceans', '0281')!, defaultSettings(findBuild(maps, 'loneoceans', '0281')!));
    const fits = (b: Build) => countInvalid(b, decodeConfig(b, configFromImage(b, img))) === 0;
    const groups = compatGroups(maps, '0281', meaningSignature, fits);
    const own = groups.filter((g) => g.releases.some((r) => r.unofficial));
    expect(own.map((g) => g.releases.map((r) => r.ref))).toEqual([['loneoceans'], ['loneoceans-2025']]);
  });

  it('moves fork settings to the official release by meaning', () => {
    const s = defaultSettings(fork);
    s.channel_mode = 5;                  // aux blue in the fork
    s.auxrgb_off_mode = 0x14;            // low, blue (no black in the fork)
    s.strobe_channels = [0, 5, 0, 0, 0, 0];
    s.autolock_time = 5;
    const { settings, losses } = fromSemantic(tk, toSemantic(fork, s), defaultSettings(tk));
    expect(losses).toEqual([]);
    expect(validate(tk, settings)).toEqual([]);
    expect(settings.channel_mode).toBe(6);         // HSV comes before the aux channels
    expect((settings.strobe_channels as number[])[1]).toBe(6);
    expect(settings.auxrgb_off_mode).toBe(0x15);   // black added at 0
    expect(settings.voltage_correction).toBe(20);  // 0.05 V scale -> 0.01 V scale
    expect(settings.autolock_time).toBe(5);
  });
});
