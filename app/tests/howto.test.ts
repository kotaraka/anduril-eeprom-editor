import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { findBuild, type MapFile } from '../src/core/maps';
import { FIELDS } from '../src/core/catalog';
import { howTo, rampHowTo } from '../src/core/howto';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const RAMP = ['ramp_floors', 'ramp_ceils', 'ramp_stepss'];   // shown per box, by rampHowTo

describe('how to set each setting on the light', () => {
  const b = findBuild(maps, 'r2026-12-11', '0281')!;
  it('has text for every setting Reforge shows', () => {
    const missing = FIELDS.map((f) => f.key).filter((k) => !RAMP.includes(k) && !howTo(k, b));
    expect(missing).toEqual([]);
    for (const i of [0, 1, 2]) for (const part of ['floor', 'ceiling', 'steps'] as const) expect(rampHowTo(i, part, b)).toMatch(/item/);
  });
  it('gives each release its own voltage correction clicks', () => {
    expect(howTo('voltage_correction', b)).toMatch(/20 = no correction; each click is 0\.01 V/);
    const old = findBuild(maps, 'r2023-12-03', '0211')!;
    expect(howTo('voltage_correction', old)).toMatch(/7 = no correction; each click is 0\.05 V/);
    const mid = findBuild(maps, 'r2025-07-07', '0211') ?? findBuild(maps, 'r2024-04-20', '0211');
    if (mid) expect(howTo('voltage_correction', mid)).toMatch(/7 = no correction; each click is 0\.04 V/);
  });
  it('numbers tactical strobes from the ramp size', () => {
    expect(howTo('tactical_levels', b)).toMatch(/151 = party strobe/);
  });
});
