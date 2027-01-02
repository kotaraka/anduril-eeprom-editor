import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, type MapFile } from '../src/core/maps';
import { auxColors, auxPatterns } from '../src/core/catalog';
import { changedItems, makePreset, ownName, parsePreset, planPreset, presetFresh, presetItems, saveType } from '../src/core/preset';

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

describe('presets saved with "Apply defaults to unchanged settings (Template mode)"', () => {
  type B = NonNullable<ReturnType<typeof findBuild>>;
  const src = findBuild(maps, 'r2026-10-26', '0113')!;       // Emisar D4v2: one channel
  const s = defaultSettings(src);
  s.auxrgb_off_mode = aux(src, 'Low', 'Green');
  s.ramp_ceils = [120, ...(s.ramp_ceils as number[]).slice(1)];
  const mine = ['auxrgb_off_mode', 'ramp_ceils.0'];
  const noCal = (b: B) => new Set(presetItems(b).filter((i) => !i.calibration).map((i) => i.id));
  const save = (b: B, x: typeof s, ids: Set<string>, asDefault = true) => parsePreset(JSON.stringify(makePreset(b, x, ids, 'p', asDefault)));
  /** A light with every setting away from its default, calibration too. */
  const messy = (b: B) => {
    const x = defaultSettings(b);
    for (const f of b.fields) {
      const v = x[f.key];
      x[f.key] = Array.isArray(v) ? v.map((n) => (n > 1 ? n - 1 : n + 1)) : typeof v === 'number' ? (v > 1 ? v - 1 : v + 1) : v;
    }
    return x;
  };

  it('unchecked, the file is what it always was', () => {
    const p = save(src, s, noCal(src), false);
    expect(p.defaults).toBeUndefined();
    expect(p.items.some((x) => 'default' in x)).toBe(false);
    expect(makePreset(src, s, noCal(src), 'p')).toEqual(makePreset(src, s, noCal(src), 'p', false));
  });

  it('marks the unchanged ones, and keeps their value for older versions of Reforge', () => {
    const p = save(src, s, noCal(src));
    expect(p.defaults).toBe('all');
    expect(p.items.filter((x) => !x.default).map((x) => x.id).sort()).toEqual([...mine].sort());
    expect(p.items.find((x) => x.id === 'ramp_floors.2')).toMatchObject({ default: true, value: (s.ramp_floors as number[])[2] });
    expect(save(src, s, new Set([...mine, 'ramp_floors.2'])).defaults).toBe('ticked');
  });

  it('puts every light in every release on its own defaults, plus the changed settings, and never touches calibration', () => {
    const p = save(src, s, noCal(src));
    let n = 0;
    for (const rel of maps.releases) for (const t of rel.targets) {
      const b = findBuild(maps, rel.ref, t.model)!, before = messy(b), def = defaultSettings(b);
      const plan = planPreset(b, before, p), off = changedItems(b, plan.next);
      const cal = presetItems(b).filter((i) => i.calibration);
      for (const i of cal) expect(plan.next[i.key], `${rel.ref} ${t.model} ${i.id}`).toEqual(before[i.key]);
      for (const id of off) expect([...mine, ...cal.map((i) => i.id)], `${rel.ref} ${t.model}`).toContain(id);
      if (b.byKey.has('ramp_ceils')) expect((plan.next.ramp_ceils as number[])[0]).toBe(120);
      if (b.byKey.has('auxrgb_off_mode')) expect(plan.next.auxrgb_off_mode).toBe(aux(b, 'Low', 'Green'));
      // the light's settings, and nothing outside the list in the window, are what changed
      const listed = new Set(presetItems(b).map((i) => i.key));
      for (const f of b.fields) if (!listed.has(f.key)) expect(plan.next[f.key]).toEqual(before[f.key]);
      expect(def.ramp_floors).toEqual(plan.next.ramp_floors);
      expect(plan.changes).toBe(plan.rows.filter((r) => r.before !== r.after || !r.same).length);
      n++;
    }
    expect(n).toBeGreaterThan(1000);
  }, 60000);

  it('also resets what the light it was saved from does not have, and lists it apart', () => {
    const b = findBuild(maps, 'r2026-12-11', '0135')!;        // two channels
    const plan = planPreset(b, messy(b), save(src, s, noCal(src)));
    const extra = plan.rows.filter((r) => r.extra).map((r) => r.item.id);
    expect(extra).toContain('channel_mode_args');
    expect(plan.rows.filter((r) => r.extra).every((r) => r.def)).toBe(true);
    expect(plan.next.channel_mode_args).toEqual(defaultSettings(b).channel_mode_args);
    expect(presetFresh(maps, b, save(src, s, noCal(src)))).not.toHaveProperty('aux_while_on');
  });

  it('with some settings not ticked, leaves those and unknown ones alone', () => {
    const b = findBuild(maps, 'r2026-12-11', '0135')!, before = messy(b);
    const p = save(src, s, new Set(['auxrgb_off_mode', 'auxrgb_lockout_mode', 'ramp_floors.2']));
    const plan = planPreset(b, before, p), def = defaultSettings(b);
    expect(plan.rows.map((r) => r.item.id).sort()).toEqual(['auxrgb_lockout_mode', 'auxrgb_off_mode', 'ramp_floors.2']);
    expect(plan.next.auxrgb_lockout_mode).toBe(def.auxrgb_lockout_mode);
    expect((plan.next.ramp_floors as number[])[2]).toBe((def.ramp_floors as number[])[2]);
    expect((plan.next.ramp_floors as number[]).slice(0, 2)).toEqual((before.ramp_floors as number[]).slice(0, 2));
    for (const f of b.fields) if (!['auxrgb_off_mode', 'auxrgb_lockout_mode', 'ramp_floors'].includes(f.key)) expect(plan.next[f.key], f.key).toEqual(before[f.key]);
  });

  it('resets ticked calibration, and one half of the button LED setting without the other', () => {
    const cal = findBuild(maps, 'r2026-12-11', '0113')!, x = messy(cal);
    const p = planPreset(cal, x, save(cal, defaultSettings(cal), new Set(['voltage_correction'])));
    expect(p.next.voltage_correction).toBe(defaultSettings(cal).voltage_correction);
    expect(p.next.therm_cal_offset).toBe(x.therm_cal_offset);
    const k1 = maps.releases.find((r) => r.ref === 'r2026-12-11')!.targets.map((t) => findBuild(maps, 'r2026-12-11', t.model)!)
      .find((b) => presetItems(b).some((i) => i.id === 'aux1_mode.off'))!;
    const key = presetItems(k1).find((i) => i.id === 'aux1_mode.off')!.key;
    const before = { ...defaultSettings(k1), [key]: 0x00 };
    const q = planPreset(k1, before, save(k1, defaultSettings(k1), new Set(['aux1_mode.off'])));
    expect(changedItems(k1, q.next).has('aux1_mode.off')).toBe(false);
    expect((q.next[key] as number) & 0xf0).toBe(0);
  });

  it('a changed value the light cannot take ends up at the default, and says so', () => {
    const two = findBuild(maps, 'r2026-12-11', '0135')!, t = defaultSettings(two);
    t.channel_mode = 0;
    const b = findBuild(maps, 'loneoceans', '0200')!, x = messy(b);
    const plan = planPreset(b, x, save(two, t, noCal(two)));
    const row = plan.rows.find((r) => r.item.id === 'channel_mode')!;
    expect(row).toMatchObject({ status: 'not', def: true });
    expect(row.problem).toMatch(/^Not on this light, reset to default: preset has /);
    expect(plan.next.channel_mode).toBe(defaultSettings(b).channel_mode);
  });
});

describe('file names on Android', () => {
  // Android's FileUtils.splitFileName(): what a file is called after saving `name` as `type`
  const ext: Record<string, string> = { 'application/json': 'json', 'text/plain': 'txt' };
  const android = (type: string, name: string) => {
    const e = name.slice(name.lastIndexOf('.') + 1);
    const ofName = Object.keys(ext).find((t) => ext[t] === e) ?? 'application/octet-stream';
    const ofType = type === 'application/octet-stream' ? null : ext[type];
    return type === ofName || e === ofType || !ofType ? name : `${name}.${ofType}`;
  };
  it('the rule that added .json', () => expect(android('application/json', 'mine.prst')).toBe('mine.prst.json'));
  it('every file keeps its name', () => {
    for (const n of ['mine.prst', 'lights.ardb', '0132-hank-emisar-d4s-219-r2026-12-11.eep.hex', 'x.eep', 'x.bin', 'profile.json'])
      expect(android(saveType(n), n)).toBe(n);
  });
  it('a file already saved with the extra .json gets its own name back', () => {
    expect(ownName('mine.prst.json')).toBe('mine.prst');
    expect(ownName('mine.prst (1).json')).toBe('mine (1).prst');
    expect(ownName('lights.ardb.json')).toBe('lights.ardb');
    for (const n of ['mine.prst', 'mine (1).prst', 'profile.json', 'x.eep.hex']) expect(ownName(n)).toBe(n);
  });
});
