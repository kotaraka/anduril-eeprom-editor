import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { decodeConfig, defaultSettings, findBuild, imageFromSettings, type Build, type MapFile, type Settings } from '../src/core/maps';
import { type LightRead } from '../src/core/light';
import { isLoneoceans, loBuild, planLoUpdate, planUpdate, type LoFirmware, type LoMirror } from '../src/core/update';
import { parseHex } from '../src/core/hex';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const flasherLayout = (b: Build) => ({
  eepStart: b.base - 1, size: b.configSize,
  fields: b.fields.map((f) => ({ name: f.raw, offset: f.offset, type: (f.signed ? 'i' : 'u') + 8 * (f.esize || f.size), count: f.count })),
});
const light = (b: Build, build: string, s?: Settings | null, over: Partial<LightRead> = {}): LightRead => {
  const eeprom = imageFromSettings(b, s ?? defaultSettings(b));
  if (s === null) eeprom.fill(0xff);   // never saved
  return { model: b.target.model, build, mcu: b.target.mcu, name: b.target.name, serial: null,
           eeprom, layout: flasherLayout(b), evidence: 'defaults', catalogError: null, ...over };
};

const lo = findBuild(maps, 'loneoceans', '0461')!;
const lo2025 = findBuild(maps, 'loneoceans-2025', '0461')!;
// his X1 40W file as the mirror records it (tools/loneoceans/mirror.py on his 2026-02-18 file)
const file: LoFirmware = { model: '0461', file: 'anduril.fireflies-lume-x1-40w-2026-02-18.hex', published: '2026-02-18',
  version: '0.7b19a51', versionDate: '2026-02-15', release: 'loneoceans', defaults: lo.target.defaults, sha256: 'x' };
const mirror: LoMirror = { commits: { '7b19a51': '2026-02-15', f9a8022: '2025-12-07', '30c0e77': '2026-02-15', '028c70c': '2026-10-22' },
  firmware: [file] };

describe('Loneoceans update: the plan', () => {
  it('moves an older Loneoceans light to his newest published file, settings carried over', () => {
    const s = { ...defaultSettings(lo2025), ramp_style: 1, voltage_correction: 9 };
    const p = planLoUpdate(maps, light(lo2025, '0.f9a8022', s), mirror);
    if (!p.ok) throw new Error(p.reason);
    expect(p.from.release.ref).toBe('loneoceans-2025');
    expect(p.to.release.ref).toBe('loneoceans');
    expect(p.upToDate).toBe(false);
    expect(p.loneoceans).toEqual(file);
    expect(p.source).toEqual({ file: file.file, model: '0461' });
    expect(p.confirm).toEqual([]);
    expect(p.settings.ramp_style).toBe(1);
    const img = parseHex(p.eeprom).bytes;
    expect(img[p.to.base - 1]).toBe(0xa5);
  });

  it('is up to date on the build the file was made from', () => {
    const p = planLoUpdate(maps, light(lo, '0.7b19a51'), mirror);
    if (!p.ok) throw new Error(p.reason);
    expect(p.upToDate).toBe(true);
  });

  it('never downgrades: a light built after the file was published is refused', () => {
    const p = planLoUpdate(maps, light(lo, '0.028c70c'), mirror);
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.reason).toMatch(/newer than Loneoceans' newest published firmware/);
  });

  it('refuses a build whose date Reforge does not know', () => {
    const p = planLoUpdate(maps, light(lo, '0.1234567'), { ...mirror, commits: {} });
    expect(p.ok).toBe(false);
  });

  it('is only for Loneoceans lights, and only for models he publishes', () => {
    const tk = findBuild(maps, maps.releases.find((r) => !r.unofficial && !r.unreleased && r.targets.some((t) => t.model === '0461'))!.ref, '0461')!;
    const p = planLoUpdate(maps, light(tk, tk.release.date), mirror);
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.reason).toMatch(/does not run Loneoceans/);
    const q = planLoUpdate(maps, light(lo2025, '0.f9a8022'), { ...mirror, firmware: [] });
    expect(q.ok).toBe(false);
    if (!q.ok) expect(q.reason).toMatch(/publishes no firmware for model 0461/);
    expect(isLoneoceans(lo)).toBe(true);
    expect(isLoneoceans(tk)).toBe(false);
  });

  it('uses the defaults found in his file, not the release tip\'s', () => {
    const d = Uint8Array.from(lo.defaults);
    const f = lo.byKey.get('ramp_style')!;
    d[f.offset] = d[f.offset] ? 0 : 1;   // his file was built with the other ramp style by default
    const mine: LoFirmware = { ...file, defaults: [...d].map((x) => x.toString(16).padStart(2, '0')).join('') };
    const b = loBuild(maps, mine)!;
    expect(defaultSettings(b).ramp_style).toBe(decodeConfig(lo, d).ramp_style);
    // a light that never saved settings starts on the file's defaults
    const p = planLoUpdate(maps, light(lo2025, '0.f9a8022', null), { ...mirror, firmware: [mine] });
    if (!p.ok) throw new Error(p.reason);
    expect(p.blank).toBe(true);
    expect(p.settings.ramp_style).toBe(decodeConfig(lo, d).ramp_style);
    // a file whose defaults don't fit the layout is not used
    expect(loBuild(maps, { ...file, defaults: 'a5a5' })).toBeNull();
  });

  it('works for every light and Loneoceans release in the maps', () => {
    let n = 0;
    for (const rel of maps.releases.filter((r) => r.unofficial && /loneoceans/.test(r.repo ?? ''))) {
      for (const t of rel.targets) {
        const target = findBuild(maps, 'loneoceans', t.model);
        if (!target) continue;
        const f: LoFirmware = { ...file, model: t.model, release: 'loneoceans', defaults: target.target.defaults };
        const from = findBuild(maps, rel.ref, t.model)!;
        const p = planLoUpdate(maps, light(from, `0.${rel.commit}`), { commits: { [rel.commit!]: '2020-01-01' }, firmware: [f] });
        if (!p.ok) throw new Error(`${rel.ref} ${t.model}: ${p.reason}`);
        n++;
      }
    }
    expect(n).toBeGreaterThan(20);
  });

  it('leaves the ToyKeeper plan for the same light as it was', () => {
    const p = planUpdate(maps, light(lo2025, '0.f9a8022'), { has: () => true });
    if (!p.ok) throw new Error(p.reason);
    expect(p.to.release.unofficial).toBeFalsy();
    expect(p.loneoceans).toBeUndefined();
    expect(p.confirm.length).toBe(1);
  });
});
