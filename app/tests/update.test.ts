import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, imageFromSettings, makeBuild, type Build, type MapFile, type Settings } from '../src/core/maps';
import { type LightRead } from '../src/core/light';
import { firmwareIndex, planUpdate, updateTarget, type FirmwareIndex } from '../src/core/update';
import { parseHex } from '../src/core/hex';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const official = maps.releases.filter((r) => !r.unreleased && !r.unofficial);
const newest = official[0];

const flasherLayout = (b: Build) => ({
  eepStart: b.base - 1, size: b.configSize,
  fields: b.fields.map((f) => ({ name: f.raw, offset: f.offset, type: (f.signed ? 'i' : 'u') + 8 * (f.esize || f.size), count: f.count })),
});
const light = (b: Build, s?: Settings, over: Partial<LightRead> = {}): LightRead => ({
  model: b.target.model, build: b.release.unofficial ? `0.${b.release.commit ?? 'abcdef1'}` : b.release.date,
  mcu: b.target.mcu, name: b.target.name, serial: null,
  eeprom: imageFromSettings(b, s ?? defaultSettings(b)), layout: flasherLayout(b), evidence: 'identical', catalogError: null, ...over,
});
// every official release has firmware for every light in it
const allFw: FirmwareIndex = { has: (ref) => official.some((r) => r.ref === ref) };
const only = (...refs: string[]): FirmwareIndex => ({ has: (ref) => refs.includes(ref) });

describe('one-click update: the target', () => {
  it('is the newest official release, never trunk or a fork', () => {
    const t = updateTarget(maps, '0135', allFw)!;
    expect(t.release.ref).toBe(newest.ref);
    expect(t.release.unreleased).toBeFalsy();
    expect(t.release.unofficial).toBeFalsy();
    // even when trunk and forks are claimed to have firmware
    expect(updateTarget(maps, '0135', { has: () => true })!.release.ref).toBe(newest.ref);
  });

  it('passes over a release whose firmware is not in the catalog yet', () => {
    const t = updateTarget(maps, '0135', only(official[1].ref, official[2].ref))!;
    expect(t.release.ref).toBe(official[1].ref);
    expect(updateTarget(maps, '0135', only())).toBeNull();
  });

  it('reads the catalog manifests', () => {
    const fw = firmwareIndex([{ tag: 'r2026-12-11', entries: [{ modelNumber: '0135', file: 'a.hex' }, { modelNumber: '0999' }] }]);
    expect(fw.has('r2026-12-11', '0135')).toBe(true);
    expect(fw.has('r2026-12-11', '0999')).toBe(false);   // no hex file
    expect(fw.has('r2026-10-26', '0135')).toBe(false);
  });
});

describe('one-click update: the settings', () => {
  it('carries the light\'s settings and calibration over by meaning', () => {
    const b = findBuild(maps, 'r2025-07-07', '0135')!;
    const s = { ...defaultSettings(b), ramp_style: 1, voltage_correction: 8, therm_cal_offset: -3 };
    const p = planUpdate(maps, light(b, s), allFw);
    if (!p.ok) throw new Error(p.reason);
    expect(p.to.release.ref).toBe(newest.ref);
    expect(p.upToDate).toBe(false);
    expect(p.blank).toBe(false);
    expect(p.settings.ramp_style).toBe(1);
    expect(p.settings.voltage_correction).toBe(24);   // +0.04 V: 1 click of 0.04 → 4 clicks of 0.01
    expect(p.settings.therm_cal_offset).toBe(-3);
    expect(p.source).toEqual({ build: newest.date, model: '0135' });
    expect(p.confirm).toEqual([]);
    // the image for flash(): the marker and the settings block of the new release
    const img = parseHex(p.eeprom).bytes;
    expect(img[p.to.base - 1]).toBe(0xa5);
    expect(img.length).toBe(p.to.base + p.to.configSize);
  });

  it('sets settings the light\'s release did not have to the target\'s defaults, and flags them', () => {
    const b = findBuild(maps, 'r2023-05-30', '0135')!;
    // an r2023-05-30 light with nothing left at its default
    const s = { ...defaultSettings(b), ramp_style: 1, voltage_correction: 9, therm_ceil: 50 };
    const p = planUpdate(maps, light(b, s), allFw);
    if (!p.ok) throw new Error(p.reason);
    const def = defaultSettings(p.to);
    const fresh = Object.entries(p.fresh).filter(([, f]) => f.kind === 'new').map(([k]) => k);
    // r2023-05-30 had no blink channel, smooth steps or per-strobe channels
    for (const k of ['blink_channel', 'smooth_steps_style', 'strobe_channels']) {
      expect(fresh).toContain(k);
      expect(p.settings[k]).toEqual(def[k]);
    }
    // and what it did have is the light's, not the default
    expect(p.settings.ramp_style).toBe(1);
    expect(p.settings.therm_ceil).toBe(50);
  });

  it('gives every new setting the target default, for every older build', () => {
    const bad: string[] = [];
    for (const rel of official.slice(1)) for (const t of rel.targets) {
      if (!newest.targets.some((x) => x.model === t.model)) continue;
      const b = makeBuild(maps, rel, t);
      const p = planUpdate(maps, light(b), allFw);
      if (!p.ok) continue;
      const def = defaultSettings(p.to);
      for (const [k, f] of Object.entries(p.fresh))
        if (f.kind === 'new' && JSON.stringify(p.settings[k]) !== JSON.stringify(def[k])) bad.push(`${rel.ref} ${t.model} ${k}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it('knows a light already on the newest release', () => {
    const b = findBuild(maps, newest.ref, '0135')!;
    const p = planUpdate(maps, light(b), allFw);
    expect(p.ok && p.upToDate).toBe(true);
  });

  it('gives a light that never saved settings the defaults, or its database entry', () => {
    const b = findBuild(maps, 'r2025-07-07', '0135')!;
    const blank = light(b, undefined, { eeprom: new Uint8Array(b.target.eepromSize).fill(0xff) });
    const p = planUpdate(maps, blank, allFw);
    if (!p.ok) throw new Error(p.reason);
    expect(p.blank).toBe(true);
    expect(p.settings).toEqual(defaultSettings(p.to));
    const q = planUpdate(maps, blank, allFw, { build: b, settings: { ...defaultSettings(b), ramp_style: 1 } });
    expect(q.ok && q.fromFallback && q.settings.ramp_style).toBe(1);
  });

  it('never downgrades an official release', () => {
    const b = findBuild(maps, newest.ref, '0135')!;
    const p = planUpdate(maps, light(b), only(official[1].ref));
    expect(p.ok).toBe(false);
    expect(!p.ok && p.reason).toMatch(/already runs/);
  });

  it('asks before replacing a fork\'s firmware with ToyKeeper\'s', () => {
    // a Loneoceans light whose model ToyKeeper's newest release also has
    const fork = maps.releases.find((r) => r.unofficial && r.targets.some((t) => newest.targets.some((n) => n.model === t.model)));
    if (!fork) return;
    const t = fork.targets.find((x) => newest.targets.some((n) => n.model === x.model))!;
    const p = planUpdate(maps, light(makeBuild(maps, fork, t)), allFw);
    if (!p.ok) throw new Error(p.reason);
    expect(p.to.release.ref).toBe(newest.ref);
    expect(p.confirm.join(' ')).toMatch(/not ToyKeeper's/);
  });
});

describe('one-click update: trunk and forks', () => {
  it('asks before replacing a trunk build with the official release', () => {
    const trunk = maps.releases.find((r) => r.unreleased);
    if (!trunk) return;
    const b = makeBuild(maps, trunk, trunk.targets.find((t) => t.model === '0135')!);
    const p = planUpdate(maps, light(b, undefined, { build: trunk.date }), allFw);
    if (!p.ok) throw new Error(p.reason);
    expect(p.from.release.ref).toBe(trunk.ref);
    expect(p.to.release.ref).toBe(newest.ref);
    expect(p.confirm.join(' ')).toMatch(/development build/);
    // a trunk build that reports only a commit isn't recognised: refused, nothing flashed
    expect(planUpdate(maps, light(b, undefined, { build: `0.${trunk.commit ?? 'abcdef1'}` }), allFw).ok).toBe(false);
  });

  it('moves every Loneoceans build ToyKeeper also has to the official release, asking first', () => {
    const bad: string[] = [];
    let n = 0;
    for (const rel of maps.releases.filter((r) => r.unofficial)) for (const t of rel.targets) {
      if (!newest.targets.some((x) => x.model === t.model)) continue;
      n++;
      const p = planUpdate(maps, light(makeBuild(maps, rel, t)), allFw);
      if (!p.ok) bad.push(`${rel.ref} ${t.model}: ${p.reason}`);
      else if (!p.confirm.length || p.to.release.ref !== newest.ref) bad.push(`${rel.ref} ${t.model}: ${p.to.release.ref} ${p.confirm.length}`);
    }
    expect(n).toBeGreaterThan(10);
    expect(bad).toEqual([]);
  }, 60_000);
});

describe('one-click update: every light', () => {
  it('plans an update for every official build with saved settings', () => {
    const bad: string[] = [];
    let n = 0;
    for (const rel of official) for (const t of rel.targets) {
      if (!newest.targets.some((x) => x.model === t.model)) continue;
      const b = makeBuild(maps, rel, t);
      const p = planUpdate(maps, light(b), allFw);
      n++;
      if (!p.ok) bad.push(`${rel.ref} ${t.model}: ${p.reason}`);
      else if (p.to.release.ref !== newest.ref) bad.push(`${rel.ref} ${t.model}: target ${p.to.release.ref}`);
    }
    expect(n).toBeGreaterThan(500);
    expect(bad).toEqual([]);
  }, 120_000);   // each plan identifies the light against every map, as Read from light does
});
