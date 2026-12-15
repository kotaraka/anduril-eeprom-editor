import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, type MapFile } from '../src/core/maps';
import { fromSemantic, toSemantic, voltCorr } from '../src/core/catalog';
import { entryFor, entryIn } from '../src/core/db';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const B = (ref: string, model = '0135') => findBuild(maps, ref, model)!;
function move(from: string, to: string, raw: number, model = '0135') {
  const a = B(from, model), b = B(to, model);
  const s = { ...defaultSettings(a), voltage_correction: raw };
  const r = fromSemantic(b, toSemantic(a, s), defaultSettings(b));
  return { raw: r.settings.voltage_correction, losses: r.losses.filter((l) => l.key === 'voltage_correction') };
}

describe('voltage correction across releases', () => {
  it('uses the click size each firmware really has', () => {
    expect(voltCorr(B('r2023-12-03'))).toMatchObject({ center: 7, step: 0.05 });
    for (const r of ['r2024-04-01', 'r2024-04-20', 'r2025-04-29', 'r2025-07-07', 'r2026-08-11', 'r2026-08-12'])
      expect(voltCorr(B(r))).toMatchObject({ center: 7, step: 0.04 });
    for (const r of ['r2026-09-12', 'r2026-10-26', 'r2026-12-11'])
      expect(voltCorr(B(r))).toMatchObject({ center: 20, step: 0.01 });
    expect(voltCorr(B('loneoceans-2025', '0461'))).toMatchObject({ step: 0.05 });
    expect(voltCorr(B('loneoceans', '0461'))).toMatchObject({ step: 0.04 });   // attiny1616
    const lo85 = maps.releases.find((r) => r.ref === 'loneoceans')!.targets.find((t) => t.mcu === 'attiny85');
    if (lo85) expect(voltCorr(B('loneoceans', lo85.model))).toMatchObject({ step: 0.05 });
  });

  it('carries the correction over to the 0.01 V scale', () => {
    expect(move('r2025-07-07', 'r2026-12-11', 8)).toEqual({ raw: 24, losses: [] });   // +0.04 V
    expect(move('r2025-07-07', 'r2026-12-11', 2)).toEqual({ raw: 0, losses: [] });    // −0.20 V
    expect(move('r2023-12-03', 'r2026-12-11', 9)).toEqual({ raw: 30, losses: [] });   // +0.10 V
    expect(move('r2025-07-07', 'r2026-12-11', 7)).toEqual({ raw: 20, losses: [] });
  });

  it('resets a correction the new release cannot hold', () => {
    const r = move('r2025-07-07', 'r2026-12-11', 13);                                // +0.24 V
    expect(r.raw).toBe(20);
    expect(r.losses[0].message).toMatch(/\+0\.24 V is outside.*reset to ±0\.00 V/);
    expect(move('r2023-12-03', 'r2026-12-11', 1).raw).toBe(20);                       // −0.30 V
  });

  it('rounds, and says so, going to a coarser scale', () => {
    const r = move('r2026-12-11', 'r2025-07-07', 23);                                 // +0.03 V
    expect(r.raw).toBe(8);                                                            // +0.04 V
    expect(r.losses[0].message).toMatch(/rounded to \+0\.04 V/);
  });
});

describe('database entries stored before the fix', () => {
  it('convert the correction with the real click size, not the stored meaning', () => {
    const a = B('r2025-07-07'), b = B('r2026-12-11');
    const e = entryFor(a, { ...defaultSettings(a), voltage_correction: 8 }, 'AB12');
    (e.meaning as Record<string, unknown>).voltage_correction = { volts: 0.05 };   // as 2.0.1 saved it
    expect(entryIn(maps, e, b)!.settings.voltage_correction).toBe(24);             // +0.04 V
  });
});
