import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, imageFromSettings, type Build, type MapFile, type Settings } from '../src/core/maps';
import { type LightRead } from '../src/core/light';
import { OLDEST_CHOICE, planUpdate, updateChoices, updateChoicesFor, updateTarget, type FirmwareIndex } from '../src/core/update';

// Reforge 2.2: Automatic Firmware Update can go to any official ToyKeeper release since 2025 whose firmware it has,
// downgrades included when the person chooses the release
const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const official = maps.releases.filter((r) => !r.unreleased && !r.unofficial);
const newest = official[0];
const flasherLayout = (b: Build) => ({
  eepStart: b.base - 1, size: b.configSize,
  fields: b.fields.map((f) => ({ name: f.raw, offset: f.offset, type: (f.signed ? 'i' : 'u') + 8 * (f.esize || f.size), count: f.count })),
});
const light = (b: Build, s?: Settings): LightRead => ({
  model: b.target.model, build: b.release.date, mcu: b.target.mcu, name: b.target.name, serial: null,
  eeprom: imageFromSettings(b, s ?? defaultSettings(b)), layout: flasherLayout(b), evidence: 'identical', catalogError: null,
});
const allFw: FirmwareIndex = { has: (ref) => official.some((r) => r.ref === ref) };
const older = official.find((r) => r.date >= OLDEST_CHOICE && r.ref !== newest.ref && r.targets.some((t) => t.model === '0135'))!;

describe('Automatic Firmware Update: choosing the release', () => {
  it('offers official releases since 2025 with firmware, newest first', () => {
    const rels = updateChoices(maps, allFw);
    expect(rels[0].ref).toBe(newest.ref);
    expect(rels.every((r) => r.date >= OLDEST_CHOICE && !r.unofficial && !r.unreleased)).toBe(true);
    expect(rels.map((r) => r.date)).toEqual([...rels.map((r) => r.date)].sort().reverse());
    expect(updateChoices(maps, { has: (ref) => ref === older.ref }).map((r) => r.ref)).toEqual([older.ref]);
  });

  it('never targets trunk or a fork, even when asked to', () => {
    const fork = maps.releases.find((r) => r.unofficial)!;
    expect(updateTarget(maps, fork.targets[0].model, { has: () => true }, fork.ref)?.release.unofficial).toBeFalsy();
    expect(updateTarget(maps, '0135', allFw, 'nonsense')!.release.ref).toBe(newest.ref);
  });

  it('downgrades when the release is chosen, and says so first', () => {
    const b = findBuild(maps, newest.ref, '0135')!;
    const p = planUpdate(maps, light(b, { ...defaultSettings(b), ramp_style: 1 }), allFw, undefined, undefined, older.ref);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.to.release.ref).toBe(older.ref);
    expect(p.upToDate).toBe(false);
    expect(p.confirm.some((c) => /downgrade/.test(c))).toBe(true);
    expect(p.settings.ramp_style).toBe(1);
    // without a choice it still never downgrades
    const q = planUpdate(maps, light(b), { has: (ref) => ref === older.ref });
    expect(q.ok).toBe(false);
  });

  it('upgrades to a chosen older release without a downgrade warning', () => {
    const from = official.find((r) => r.date < older.date && r.targets.some((t) => t.model === '0135'))!;
    const p = planUpdate(maps, light(findBuild(maps, from.ref, '0135')!), allFw, undefined, undefined, older.ref);
    expect(p.ok && p.to.release.ref).toBe(older.ref);
    expect(p.ok && p.confirm.some((c) => /downgrade/.test(c))).toBe(false);
  });

  it('is up to date on the chosen release', () => {
    const p = planUpdate(maps, light(findBuild(maps, older.ref, '0135')!), allFw, undefined, undefined, older.ref);
    expect(p.ok && p.upToDate).toBe(true);
  });

  it('goes to the newest release when the chosen one lacks the model', () => {
    const lack = official.find((r) => r.date >= OLDEST_CHOICE && newest.targets.some((t) => !r.targets.some((x) => x.model === t.model)));
    if (!lack) return;
    const t = newest.targets.find((x) => !lack.targets.some((y) => y.model === x.model))!;
    const prev = official.find((r) => r.ref !== newest.ref && r.targets.some((x) => x.model === t.model));
    if (!prev) return;
    const p = planUpdate(maps, light(findBuild(maps, prev.ref, t.model)!), allFw, undefined, undefined, lack.ref);
    expect(p.ok && p.to.release.ref).toBe(newest.ref);
    expect(p.ok && p.confirm.some((c) => c.includes(`${lack.ref} has no firmware`))).toBe(true);
  });
});

describe('Automatic Firmware Update: the release list for the light on the adapter (2.2.3)', () => {
  it('lists only the releases that have the model, with its firmware', () => {
    const fw: FirmwareIndex = { has: (ref) => official.some((r) => r.ref === ref) };
    const all = updateChoices(maps, fw);
    const kr1aa = updateChoicesFor(maps, fw, '0162');
    expect(kr1aa.length).toBeGreaterThan(0);
    expect(kr1aa.length).toBeLessThan(all.length);
    expect(kr1aa.every((r) => r.targets.some((t) => t.model === '0162'))).toBe(true);
    expect(all.filter((r) => r.targets.some((t) => t.model === '0162')).map((r) => r.ref)).toEqual(kr1aa.map((r) => r.ref));
    // a release whose firmware for the model is missing from the catalog is left out
    const noFw: FirmwareIndex = { has: (ref, model) => fw.has(ref, model) && !(ref === kr1aa[0].ref && model === '0162') };
    expect(updateChoicesFor(maps, noFw, '0162').map((r) => r.ref)).not.toContain(kr1aa[0].ref);
  });
});
