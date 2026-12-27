import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { defaultSettings, findBuild, type MapFile } from '../src/core/maps';
import { RampGroup } from '../src/fields';

const maps: MapFile = JSON.parse(readFileSync(join(__dirname, '../src/data/maps.json'), 'utf8'));
const marked = (model: string, idx: number, ceil?: number) => {
  const b = findBuild(maps, 'r2026-12-11', model)!, def = defaultSettings(b);
  const all = { ...def };
  if (ceil) all.ramp_ceils = (def.ramp_ceils as number[]).map((x, i) => (i === idx ? ceil : x));
  const html = renderToString(h(RampGroup, { build: b, idx, all, def, set: () => {} }));
  expect((html.match(/atturbo/g) ?? []).length).toBeLessThan(2);
  return /<input[^>]*atturbo[^>]*ceiling|<input[^>]*ceiling[^>]*atturbo/.test(html);
};

describe('ramp ceiling at turbo', () => {
  it('stands out when the light ships that way (0621), and not once lowered', () => {
    expect(marked('0621', 0)).toBe(true);
    expect(marked('0621', 0, 149)).toBe(false);
  });
  it('is shown as usual below turbo (0212), and stands out once raised to it', () => {
    expect(marked('0212', 0)).toBe(false);
    expect(marked('0212', 0, 150)).toBe(true);
  });
});
