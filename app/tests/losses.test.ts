import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultSettings, findBuild, type MapFile, type Settings } from '../src/core/maps';
import { channels, freshSettings, fromSemantic, toSemantic } from '../src/core/catalog';

const maps: MapFile = JSON.parse(readFileSync(join(__dirname, '../src/data/maps.json'), 'utf8'));
const REF = 'r2026-12-11';
const move = (a: string, b: string, change: Settings = {}) => {
  const from = findBuild(maps, REF, a)!, to = findBuild(maps, REF, b)!;
  const base = defaultSettings(to);
  return { from, to, base, ...fromSemantic(to, toSemantic(from, { ...defaultSettings(from), ...change }), base, from) };
};

describe('what could not be carried over', () => {
  it('2-channel light to a single-channel one: one line per setting, channels by name', () => {
    const { losses } = move('0135', '0212');
    expect(losses.filter((l) => l.key === 'strobe_channels')).toEqual([
      { key: 'strobe_channels', message: 'Channel 1 not on this light', kind: 'default' }]);
    expect(losses.find((l) => l.key === 'channel_mode')!.message).toBe('Tint blend not on this light');
    expect(losses.find((l) => l.key === 'tint_ramp_style')!.kind).toBe('gone');
  });
  it('a channel list that keeps some of its channels does not claim the default', () => {
    const from = findBuild(maps, REF, '0135')!;
    const all = channels(from).reduce((m, c) => m | (1 << c.value), 0);
    const { losses, settings, base, to } = move('0135', '0212', { channel_modes_enabled: all });
    const l = losses.find((x) => x.key === 'channel_modes_enabled')!;
    expect(l.kind).toBe('noted');
    expect(l.message).toMatch(/^Channel 1, .*; the rest are kept$/);
    expect(settings.channel_modes_enabled).not.toBe(base.channel_modes_enabled);
    const note = freshSettings(from, to, toSemantic(from, defaultSettings(from)), losses).channel_modes_enabled.note;
    expect(note).not.toContain('Default used');
  });
  it('says "default" only where the default is used, and "gone" only where there is no such setting', () => {
    const models = maps.releases.find((r) => r.ref === REF)!.targets.map((t) => t.model);
    const whole = ['channel_mode', 'manual_memory_channel_mode', 'blink_channel', 'channel_modes_enabled', 'strobe_type'];
    const wrong: string[] = [];
    for (const a of models) for (const b of models) {
      const { losses, settings, base, to } = move(a, b);
      const has = (k: string) => to.byKey.has(k) || (k === 'aux1_mode' && to.fields.some((f) => f.raw === 'indicator_led_mode'));
      if (new Set(losses.map((l) => l.key + l.message)).size !== losses.length) wrong.push(`${a}>${b}: repeated`);
      for (const l of losses) {
        if ((l.kind === 'gone') === has(l.key)) wrong.push(`${a}>${b} ${l.key}: ${l.kind}`);
        if (l.kind === 'default' && whole.includes(l.key) && settings[l.key] !== base[l.key]) wrong.push(`${a}>${b} ${l.key}: not the default`);
      }
    }
    expect(wrong).toEqual([]);
  }, 60000);
});
