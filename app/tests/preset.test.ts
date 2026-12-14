import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, type MapFile } from '../src/core/maps';
import { auxColors, auxPatterns } from '../src/core/catalog';
import { changedItems, makePreset, parsePreset, planPreset, presetFresh, presetItems } from '../src/core/preset';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const aux = (b: ReturnType<typeof findBuild>, pattern: string, color: string) =>
  (auxPatterns(b!).find((p) => p.label === pattern)!.value << 4) | auxColors(b!).find((c) => c.label === color)!.value;

describe('presets', () => {
  const src = findBuild(maps, 'r2026-12-11', '0135')!;
  const s = defaultSettings(src);
  s.auxrgb_off_mode = aux(src, 'Low', 'Green');
  s.auxrgb_lockout_mode = aux(src, 'Low', 'Red');
  s.ramp_stepss = [2, ...(s.ramp_stepss as number[]).slice(1)];
  const ids = new Set(['auxrgb_off_mode', 'auxrgb_lockout_mode', 'ramp_stepss.0']);
  const preset = parsePreset(JSON.stringify(makePreset(src, s, ids, 'my aux')));

  it('lists every setting once, with the ramps split up', () => {
    const items = presetItems(src);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(items.find((i) => i.id === 'ramp_stepss.0')!.label).toBe('Smooth ramp speed');
    expect(items.find((i) => i.id === 'ramp_floors.2')!.label).toBe('Simple UI ramp floor');
    expect(items.find((i) => i.id === 'voltage_correction')!.calibration).toBe(true);
  });

  it('marks what changed from default', () => {
    expect(changedItems(src, s)).toEqual(ids);
  });

  it('stores values by meaning', () => {
    expect(preset.items).toEqual([
      { id: 'ramp_stepss.0', label: 'Smooth ramp speed', value: 2, text: '1/2 speed' },
      { id: 'auxrgb_off_mode', label: 'Aux when off', value: { pattern: 'aux_low_e', color: 'aux_rgb_green_e' }, text: 'Low · Green' },
      { id: 'auxrgb_lockout_mode', label: 'Aux in lockout', value: { pattern: 'aux_low_e', color: 'aux_rgb_red_e' }, text: 'Low · Red' },
    ]);
  });

  it('applies to another light and an older release, leaving the rest alone', () => {
    const b = findBuild(maps, 'loneoceans', '0200')!;     // no black, different color numbers
    const base = defaultSettings(b);
    base.therm_ceil = 47;
    const plan = planPreset(b, base, preset);
    expect(plan.skipped).toEqual([]);
    expect(plan.changes).toBe(3);
    expect(plan.next.auxrgb_off_mode).toBe(aux(b, 'Low', 'Green'));
    expect(plan.next.auxrgb_lockout_mode).toBe(aux(b, 'Low', 'Red'));
    expect((plan.next.ramp_stepss as number[])[0]).toBe(2);
    expect((plan.next.ramp_stepss as number[]).slice(1)).toEqual((base.ramp_stepss as number[]).slice(1));
    expect(plan.next.therm_ceil).toBe(47);
    expect(plan.rows.find((r) => r.item.id === 'auxrgb_off_mode')!.after).toBe('Low · Green');
  });

  it('skips settings a light does not have', () => {
    const b = maps.releases.find((r) => r.ref === 'r2026-12-11')!.targets
      .map((t) => findBuild(maps, 'r2026-12-11', t.model)!).find((x) => !x.byKey.has('auxrgb_off_mode'))!;
    const plan = planPreset(b, defaultSettings(b), preset);
    expect(plan.skipped.map((x) => x.id)).toEqual(['auxrgb_off_mode', 'auxrgb_lockout_mode']);
    expect(plan.rows.map((r) => r.item.id)).toEqual(['ramp_stepss.0']);
  });

  it('says when a value is already set', () => {
    const plan = planPreset(src, s, preset);
    expect(plan.changes).toBe(0);
    expect(plan.rows.every((r) => r.same)).toBe(true);
  });

  it('says when a setting cannot be carried to this light', () => {
    const two = findBuild(maps, 'r2026-12-11', '0135')!;
    const t = defaultSettings(two);
    t.channel_mode = 0;   // Ch.1, which a single-channel light doesn't have
    const p = parsePreset(JSON.stringify(makePreset(two, t, new Set(['channel_mode']), 'ch')));
    const b = findBuild(maps, 'loneoceans', '0200')!;
    const row = planPreset(b, defaultSettings(b), p).rows[0];
    expect(row.status).toBe('not');
    expect(row.problem).toMatch(/^Not on this light: preset has /);
  });

  it('rejects other files', () => {
    expect(() => parsePreset('{"format":"anduril-eeprom-profile"}')).toThrow();
    expect(() => parsePreset(':100000')).toThrow();
  });
});

describe('review marks after applying a preset from an older release', () => {
  const all = (b: NonNullable<ReturnType<typeof findBuild>>) =>
    makePreset(b, defaultSettings(b), new Set(presetItems(b).map((x) => x.id)), 'all');
  const now = findBuild(maps, 'r2026-12-11', '0136')!;

  it('marks settings the source release lacked, and settings with new choices', () => {
    const f = presetFresh(maps, now, all(findBuild(maps, 'r2025-07-07', '0136')!));
    expect(f.aux_while_on.kind).toBe('new');
    expect(f.aux_while_on.note).toMatch(/r2025-07-07/);
    expect(f.auxrgb_off_mode).toMatchObject({ kind: 'options' });
    expect(f.auxrgb_off_mode.note).toMatch(/Black/);
  });

  it('marks nothing for a preset from the same release', () => {
    expect(presetFresh(maps, now, all(now))).toEqual({});
  });

  it('marks nothing when the source release is unknown to the maps', () => {
    const p = all(now);
    expect(presetFresh(maps, now, { ...p, source: { ...p.source, release: 'r1999-01-01' } })).toEqual({});
  });
});
