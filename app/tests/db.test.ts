import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultSettings, findBuild, type Build, type MapFile } from '../src/core/maps';
import { auxColors, auxPatterns } from '../src/core/catalog';
import { DbError, dbFileName, dbText, isConfig, newConfigId, serialText, diffFromEntry, entryBuild, entryElsewhere, entryFor, entryHome, entryIn, findLight, isManual, lightLabel, manualLights, mergeLights, newDb, newManualId,
  nextManualName, parseDb, putLight, removeLight, renameLight, searchLights, unsavedLights, deletedLights } from '../src/core/db';

const maps: MapFile = JSON.parse(readFileSync('src/data/maps.json', 'utf8'));
const a = findBuild(maps, 'r2026-10-26', '0282')!;
const z = findBuild(maps, 'r2026-12-11', '0282')!;
const aux = (b: Build, color: string) =>
  (auxPatterns(b).find((x) => x.label === 'Low')!.value << 4) | auxColors(b).find((c) => c.label === color)!.value;
const mine = (b: Build) => {
  const s = defaultSettings(b);
  s.auxrgb_off_mode = aux(b, 'Green');
  (s.ramp_floors as number[])[0] = 7;
  s.voltage_correction = 23;
  return s;
};

describe('light database', () => {
  it('adds, finds, replaces and renames by serial, and survives a save and open', () => {
    let db = putLight(newDb(), entryFor(a, mine(a), 'S1', 'Lume copper'));
    db = putLight(db, entryFor(a, defaultSettings(a), 'S2'));
    expect(db.lights).toHaveLength(2);
    db = putLight(db, entryFor(z, mine(z), 'S1', 'Lume copper'));
    expect(db.lights).toHaveLength(2);
    expect(findLight(db, 'S1')!.release).toBe('r2026-12-11');
    db = renameLight(db, 'S2', '  Spare ');
    expect(findLight(db, 'S2')!.nickname).toBe('Spare');
    expect(findLight(renameLight(db, 'S2', ''), 'S2')!.nickname).toBeUndefined();
    const back = parseDb(dbText(db));
    expect(back).toEqual(db);
    expect(findLight(back, 'nope')).toBeNull();
    const less = removeLight(db, 'S1');
    expect(less.lights.map((l) => l.serial)).toEqual(['S2']);
    expect(db.lights).toHaveLength(2);    // the original is unchanged
  });

  it('refuses files that are not a database', () => {
    expect(() => parseDb('{"format":"anduril-eeprom-preset"}')).toThrow(DbError);
    expect(() => parseDb(':100000')).toThrow(DbError);
    expect(() => parseDb(JSON.stringify({ ...newDb(), lights: [{ serial: 1 }] }))).toThrow(/damaged/);
  });

  it('carries settings over by meaning to a newer release, calibration included', () => {
    const e = entryFor(a, mine(a), 'S1');
    const r = entryIn(maps, e, z)!;
    expect(r.converted).toBe(true);
    expect(r.settings.auxrgb_off_mode).toBe(aux(z, 'Green'));     // not shifted by Black
    expect((r.settings.ramp_floors as number[])[0]).toBe(7);
    expect(r.settings.voltage_correction).toBe(mine(z).voltage_correction);
    expect(r.fresh.auxrgb_off_mode?.kind).toBe('options');         // Black is a new choice
  });

  it('keeps settings as stored in their own release, and reports what differs', () => {
    const e = entryFor(z, mine(z), 'S1');
    expect(entryIn(maps, e, z)!.settings).toEqual(mine(z));
    expect(diffFromEntry(maps, e, z, mine(z))).toEqual([]);
    const s = mine(z); s.auxrgb_off_mode = aux(z, 'Red');
    expect(diffFromEntry(maps, e, z, s)).toEqual(['auxrgb_off_mode']);
    // an older entry compared in the new release: equal to itself carried over, and it keeps the
    // light's own aux-while-on value rather than r2026-12-11's new Hank default
    const old = entryFor(a, mine(a), 'S1');
    expect(diffFromEntry(maps, old, z, entryIn(maps, old, z)!.settings)).toEqual([]);
    expect(diffFromEntry(maps, old, z, mine(z))).toEqual(['aux_while_on']);
  });
});

describe('entries on maps that move on', () => {
  it('reads back exactly by meaning, for every light of the newest release and the forks', () => {
    const bad: string[] = [];
    for (const ref of ['r2026-12-11', 'loneoceans', 'loneoceans-2025']) {
      const rel = maps.releases.find((r) => r.ref === ref)!;
      for (const t of rel.targets) {
        const b = findBuild(maps, ref, t.model)!;
        const s = defaultSettings(b);
        // a non-default value in every number setting that has room for one
        // (not the channel bitmask: no channel at all isn't a valid setting, and is put back to the main channel)
        for (const f of b.fields)
          if (typeof s[f.key] === 'number' && !f.signed && (s[f.key] as number) < 2 && f.key !== 'channel_modes_enabled') s[f.key] = (s[f.key] as number) ^ 1;
        const e = { ...entryFor(b, s, 'S'), commit: 'moved00' };      // the map has moved on since
        const r = entryIn(maps, e, b);
        if (!r) { bad.push(`${ref} ${t.model}: no result`); continue; }
        for (const f of b.fields)
          if (JSON.stringify(r.settings[f.key]) !== JSON.stringify(s[f.key])) bad.push(`${ref} ${t.model} ${f.key}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('opens an entry whose map moved on in that release, by meaning', () => {
    const lo = maps.releases.find((r) => r.ref === 'loneoceans')!;
    const b = findBuild(maps, 'loneoceans', lo.targets[0].model)!;
    const e = { ...entryFor(b, mine(b), 'S'), commit: 'moved00' };
    expect(entryBuild(maps, e)).toBeNull();
    expect(entryHome(maps, e)!.release.ref).toBe('loneoceans');
    const r = entryIn(maps, e, b)!;
    expect(r.converted).toBe(true);
    expect((r.settings.ramp_floors as number[])[0]).toBe(7);
  });

  it('merges lights read before a file was opened, keeping the file\'s own entries', () => {
    const file = putLight(newDb(), entryFor(a, mine(a), 'S1', 'file'));
    const temp = putLight(putLight(newDb(), entryFor(z, defaultSettings(z), 's1', 'temp')), entryFor(z, defaultSettings(z), 'S2'));
    const { db, added } = mergeLights(file, temp);
    expect(added).toBe(1);
    expect(db.lights.map((l) => l.nickname ?? l.serial)).toEqual(['file', 'S2']);
  });
});

describe('lights without a serial, and search', () => {
  it('keeps ISP lights under IDs made here, named and offered model first', () => {
    const id = newManualId();
    expect(isManual(id)).toBe(true);
    expect(isManual('42149178')).toBe(false);
    expect(newManualId()).not.toBe(id);
    const d4 = findBuild(maps, 'r2026-12-11', '0113')!;
    let db = putLight(newDb(), entryFor(d4, defaultSettings(d4), id));
    expect(lightLabel(findLight(db, id)!)).toMatch(/no serial/);
    expect(nextManualName(db, '0113', d4.target.name)).toBe(`${d4.target.name} #1`);   // that one has no default name
    db = putLight(db, entryFor(a, defaultSettings(a), newManualId(), 'other model'));
    db = putLight(db, entryFor(a, defaultSettings(a), 'S9'));                   // has a serial: not offered
    expect(manualLights(db, '0282').map((l) => l.model)).toEqual(['0282', '0113']);
  });

  it('lights without a serial: the default name continues from the highest one of the model', () => {
    const d4 = findBuild(maps, 'r2026-12-11', '0113')!, n = d4.target.name;
    const next = (db: ReturnType<typeof newDb>) => nextManualName(db, '0113', n);
    let db = newDb();
    for (const k of [1, 2, 3]) {
      expect(next(db)).toBe(`${n} #${k}`);
      db = putLight(db, entryFor(d4, defaultSettings(d4), `ISP-00000000000${k}`, next(db)));
    }
    expect(next(removeLight(db, 'ISP-000000000001'))).toBe(`${n} #4`);          // a deleted one leaves a gap
    expect(next(renameLight(db, 'ISP-000000000002', 'Copper'))).toBe(`${n} #4`);
    // lights with a name of their own, and other models, don't count
    const own = putLight(newDb(), entryFor(d4, defaultSettings(d4), newManualId(), 'Copper'));
    expect(next(putLight(own, entryFor(a, defaultSettings(a), newManualId(), `${a.target.name} #7`)))).toBe(`${n} #1`);
    // the model's name in another release counts too
    const old = { ...entryFor(d4, defaultSettings(d4), newManualId(), 'old-name #5'), name: 'old-name' };
    expect(next(putLight(newDb(), old))).toBe(`${n} #6`);
  });

  it('finds lights by any words of their nickname, model, name, release or serial', () => {
    let db = putLight(newDb(), entryFor(a, defaultSettings(a), 'S1', 'Lume copper'));
    db = putLight(db, entryFor(z, defaultSettings(z), 'ABC9', 'Spare'));
    expect(searchLights(db.lights, 'copper').map((l) => l.serial)).toEqual(['S1']);
    expect(searchLights(db.lights, 'lume 12-11').map((l) => l.serial)).toEqual(['ABC9']);   // build name + release
    expect(searchLights(db.lights, 'abc').map((l) => l.serial)).toEqual(['ABC9']);
    expect(searchLights(db.lights, '  ')).toHaveLength(2);
  });
});

describe('an entry and the release open in the editor', () => {
  it('is out of date when stored for another release, even if every setting matches by meaning', () => {
    const old = entryFor(a, mine(a), 'S1');                           // stored for r2026-10-26
    const conv = entryIn(maps, old, z)!.settings;                      // switched to r2026-12-11, nothing changed
    expect(diffFromEntry(maps, old, z, conv)).toEqual([]);
    expect(entryElsewhere(old, z)).toBe(true);                         // so Update DB stores it for r2026-12-11
    expect(entryElsewhere(old, a)).toBe(false);
    const now = entryFor(z, conv, 'S1');
    expect(entryElsewhere(now, z)).toBe(false);
    expect(now.release).toBe('r2026-12-11');
    expect(entryElsewhere({ ...now, commit: 'other00' }, z)).toBe(true);   // the fork's map moved on
  });
});

describe('database file names', () => {
  it('keeps letters, digits, spaces and . _ -, adds .ardb once, and falls back to lights', () => {
    expect(dbFileName('lights')).toBe('lights.ardb');
    expect(dbFileName('  My Hank lights 2026 ')).toBe('My Hank lights 2026.ardb');
    expect(dbFileName('workbench.ARDB')).toBe('workbench.ardb');
    expect(dbFileName('a/b\\c:d*e?"f<g>h|i')).toBe('abcdefghi.ardb');
    expect(dbFileName('Фонари')).toBe('Фонари.ardb');
    expect(dbFileName('  ')).toBe('lights.ardb');
    expect(dbFileName('x'.repeat(100))).toBe('x'.repeat(60) + '.ardb');
  });
});

describe('configurations kept under a tag', () => {
  it('get their own IDs, are listed as configurations and never offered as lights', () => {
    const id = newConfigId();
    expect(isConfig(id)).toBe(true);
    expect(isManual(id)).toBe(false);
    expect(isConfig('ISP-0123456789AB')).toBe(false);
    let db = putLight(newDb(), entryFor(a, defaultSettings(a), id, 'Summer EDC'));
    db = putLight(db, entryFor(a, defaultSettings(a), newManualId(), 'ISP one'));
    const e = findLight(db, id)!;
    expect(serialText(e)).toBe('configuration (no light)');
    expect(lightLabel(e)).toBe('Summer EDC');
    expect(manualLights(db, '0282').map((l) => l.nickname)).toEqual(['ISP one']);   // not in "this is…"
    expect(searchLights(db.lights, 'summer').map((l) => l.serial)).toEqual([id]);
  });
});

describe('lights added or changed since the last save', () => {
  const s = defaultSettings(z);
  const saved = putLight(putLight(newDb(), entryFor(z, s, 'AA01', 'One')), entryFor(z, s, 'AA02'));
  const ids = (db: typeof saved, was?: typeof saved) => [...unsavedLights(db, was)];

  it('marks nothing right after a save, also when read back from the file', () => {
    expect(ids(saved, saved)).toEqual([]);
    expect(ids(parseDb(dbText(saved)), saved)).toEqual([]);
  });
  it('marks an added, a renamed and an updated light, and only those', () => {
    expect(ids(putLight(saved, entryFor(z, s, 'AA03')), saved)).toEqual(['AA03']);
    expect(ids(renameLight(saved, 'AA02', 'Two'), saved)).toEqual(['AA02']);
    expect(ids(putLight(saved, entryFor(z, { ...s, ramp_style: s.ramp_style ? 0 : 1 }, 'AA01', 'One')), saved)).toEqual(['AA01']);
  });
  it('unmarks a light renamed back, and none for a deleted one', () => {
    expect(ids(renameLight(renameLight(saved, 'AA01', 'X'), 'AA01', 'One'), saved)).toEqual([]);
    expect(ids(removeLight(saved, 'AA01'), saved)).toEqual([]);
    expect(deletedLights(removeLight(saved, 'AA01'), saved)).toBe(1);
    expect(deletedLights(saved, saved)).toBe(0);
    // deleted and stored again: not deleted, but changed only if it differs
    expect(deletedLights(putLight(removeLight(saved, 'AA01'), entryFor(z, s, 'AA01', 'One')), saved)).toBe(0);
    expect(deletedLights(newDb())).toBe(0);
  });
  it('marks every light of a database never saved', () => {
    expect(ids(saved)).toEqual(['AA01', 'AA02']);
  });
  it('leaving the name as it was is no change', () => {
    expect(renameLight(saved, 'AA01', 'One ')).toBe(saved);
    expect(renameLight(saved, 'AA02', '')).toBe(saved);
  });
});
