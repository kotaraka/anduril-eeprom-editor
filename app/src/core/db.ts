// SPDX-License-Identifier: GPL-3.0-or-later
// Light database: one entry per light, found by the MCU serial the flasher reads.
// Each entry keeps the settings with the release they were made for, so they can be
// carried over by meaning to whatever firmware the light runs later. Calibration
// (voltage, thermal) is part of the settings: an entry belongs to one physical driver.

import { defaultSettings, findBuild, makeBuild, type Build, type MapFile, type Settings } from './maps';
import { freshSettings, fromSemantic, meaningSignature, toSemantic, type Fresh, type Semantic } from './catalog';

export const DB_FORMAT = 'anduril-eeprom-reforge-db';
export const DB_EXT = '.ardb';

export interface DbLight {
  serial: string;     // the MCU serial, or an ID made here for a light without one (ISP_PREFIX)
  nickname?: string;
  model: string;      // Anduril model number, e.g. 0282
  name: string;       // build target name, e.g. hank-lume-x1-32w
  release: string;    // release ref the settings belong to, e.g. r2026-10-26
  commit?: string;    // that release's commit: the fork's "latest" and trunk maps move on, official releases don't
  settings: Settings; // raw values in that map
  meaning?: Semantic; // the same settings by meaning, for when the map has moved on or is gone
  updated: string;    // ISO date and time of the last Update DB
}

export interface LightDb { format: typeof DB_FORMAT; version: 1; lights: DbLight[] }

export class DbError extends Error {}

/** A database file name from what the person typed: letters, digits, spaces and . _ - only, with the .ardb extension. */
export function dbFileName(typed: string): string {
  const base = typed.trim().replace(/\.ardb$/i, '').replace(/[^\p{L}\p{N} ._-]+/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return (base || 'lights') + DB_EXT;
}

export const newDb = (): LightDb => ({ format: DB_FORMAT, version: 1, lights: [] });

export function parseDb(text: string): LightDb {
  let j: unknown;
  try { j = JSON.parse(text); } catch { throw new DbError('not a light database (not JSON)'); }
  const d = j as Partial<LightDb>;
  if (d?.format !== DB_FORMAT) throw new DbError('not a light database');
  if (d.version !== 1) throw new DbError(`database version ${d.version} is newer than this app`);
  if (!Array.isArray(d.lights)) throw new DbError('the database has no list of lights');
  for (const l of d.lights)
    if (typeof l?.serial !== 'string' || typeof l.model !== 'string' || typeof l.release !== 'string' || typeof l.settings !== 'object' || !l.settings)
      throw new DbError('the database has a damaged entry');
  return d as LightDb;
}

export const dbText = (db: LightDb) => JSON.stringify(db, null, 1) + '\n';

const sameSerial = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

export const findLight = (db: LightDb | null | undefined, serial: string | null | undefined) =>
  (db && serial ? db.lights.find((l) => sameSerial(l.serial, serial)) : undefined) ?? null;

/** A copy of `db` with `entry` added, or replacing the entry with the same serial. */
export function putLight(db: LightDb, entry: DbLight): LightDb {
  const i = db.lights.findIndex((l) => sameSerial(l.serial, entry.serial));
  const lights = [...db.lights];
  if (i < 0) lights.push(entry); else lights[i] = entry;
  return { ...db, lights };
}

/** A copy of `db` with a new nickname (empty: none) for the light `serial`. */
export function renameLight(db: LightDb, serial: string, nickname: string): LightDb {
  const e = findLight(db, serial);
  if (!e) return db;
  const nick = nickname.trim();
  if (nick === (e.nickname ?? '')) return db;   // the name box opened and left as it was: no change
  const { nickname: _old, ...rest } = e;
  return putLight(db, nick ? { ...rest, nickname: nick } : rest);
}

const canon = (l: DbLight) => JSON.stringify(l, (_k, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v);

/** The serials of the lights in `db` added or changed since it was `saved` (undefined: never saved, so all of them). */
export function unsavedLights(db: LightDb, saved?: LightDb): Set<string> {
  const same = new Set(saved?.lights);   // entries are replaced, never edited, so an untouched one is the same object
  return new Set(db.lights.filter((l) => {
    if (same.has(l)) return false;
    const was = saved && findLight(saved, l.serial);
    return !was || canon(was) !== canon(l);
  }).map((l) => l.serial));
}

/** How many lights of the `saved` database are no longer in `db`. */
export const deletedLights = (db: LightDb, saved?: LightDb): number => saved ? saved.lights.filter((l) => !findLight(db, l.serial)).length : 0;

/** A database entry for light `serial` holding settings `s` of build `b`. */
export function entryFor(b: Build, s: Settings, serial: string, nickname?: string): DbLight {
  const settings: Settings = {};
  for (const f of b.fields) settings[f.key] = s[f.key];
  const nick = nickname?.trim();
  return { serial, ...(nick ? { nickname: nick } : {}), model: b.target.model, name: b.target.name,
           release: b.release.ref, ...(b.release.commit ? { commit: b.release.commit } : {}),
           settings: JSON.parse(JSON.stringify(settings)), meaning: JSON.parse(JSON.stringify(toSemantic(b, s))),
           updated: new Date().toISOString() };
}

/**
 * Lights read over ISP (ATtiny1634, ATtiny85 with a USBasp) have no serial number: they are kept under
 * an ID made here, and the person says which stored light it is when reading or writing one.
 */
export const ISP_PREFIX = 'ISP-';
export const isManual = (id: string | null | undefined) => !!id && id.toUpperCase().startsWith(ISP_PREFIX);
export function newManualId(): string {
  const b = new Uint8Array(6);
  globalThis.crypto.getRandomValues(b);
  return ISP_PREFIX + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}
/**
 * A configuration kept under a tag, not tied to any light (made with New from release, a file or a preset):
 * an ID made here with its own prefix, so it never matches a light read or written.
 */
export const CFG_PREFIX = 'CFG-';
export const isConfig = (id: string | null | undefined) => !!id && id.toUpperCase().startsWith(CFG_PREFIX);
export function newConfigId(): string {
  const b = new Uint8Array(6);
  globalThis.crypto.getRandomValues(b);
  return CFG_PREFIX + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** A default nickname for a light without a serial: "hank-emisar-d4v2 #2". */
export function nextManualName(db: LightDb | null, model: string, name: string): string {
  let n = (db?.lights ?? []).filter((l) => isManual(l.serial) && l.model === model).length + 1;
  while (db?.lights.some((l) => l.nickname === `${name} #${n}`)) n++;   // taken, after others were deleted
  return `${name} #${n}`;
}
/** A stored light without a serial that has exactly these settings on this build, or null. */
export const manualTwin = (maps: MapFile, db: LightDb | null, b: Build, s: Settings): DbLight | null =>
  (db?.lights ?? []).find((l) => isManual(l.serial) && !entryElsewhere(l, b) && !diffFromEntry(maps, l, b, s).length) ?? null;
/** Stored lights without a serial, the given model first: the choices for "this is…". */
export const manualLights = (db: LightDb | null, model: string | null) =>
  (db?.lights ?? []).filter((l) => isManual(l.serial))
    .sort((a, b) => Number(b.model === model) - Number(a.model === model));

/** How a light is shown where it has no nickname: model and build name, and its serial when it has one. */
export const serialText = (e: DbLight) =>
  isConfig(e.serial) ? 'configuration (no light)' : isManual(e.serial) ? 'no serial (ISP)' : `serial ${e.serial}`;

/** How a light is called: its nickname, or its model and serial. */
export const lightLabel = (e: DbLight) => e.nickname || `${e.model} ${e.name} · ${serialText(e)}`;

/** Lights matching a search: words in the nickname, model, build name, release or serial, any order. */
export function searchLights(lights: DbLight[], q: string): DbLight[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return lights;
  return lights.filter((l) => {
    const hay = [l.nickname ?? '', l.model, l.name, l.release, l.serial].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/**
 * The build an entry's raw settings were made for, or null when the maps no longer have it, or the
 * release has moved to another commit since (a fork's "latest" map): its raw values may mean other things now.
 */
export function entryBuild(maps: MapFile, e: DbLight): Build | null {
  const b = findBuild(maps, e.release, e.model);
  return b && (!e.commit || !b.release.commit || e.commit === b.release.commit) ? b : null;
}

/**
 * The build to open an entry in: its own; or, when that map has moved on, the same release now;
 * or the newest official release that has the light. Null when no release has this model.
 */
export function entryHome(maps: MapFile, e: DbLight): Build | null {
  const own = entryBuild(maps, e) ?? findBuild(maps, e.release, e.model);
  if (own) return own;
  const rel = maps.releases.find((r) => !r.unreleased && !r.unofficial && r.targets.some((t) => t.model === e.model))
    ?? maps.releases.find((r) => r.targets.some((t) => t.model === e.model));
  return rel ? makeBuild(maps, rel, rel.targets.find((t) => t.model === e.model)!) : null;
}

/**
 * An entry's settings in build `to`: as stored when it is the same release, otherwise carried
 * over by meaning, with the settings to review (new in `to`, or lost on the way) marked.
 */
export function entryIn(maps: MapFile, e: DbLight, to: Build): { settings: Settings; fresh: Record<string, Fresh>; converted: boolean } | null {
  const from = entryBuild(maps, e);
  if (from) {
    const sameMeaning = from.target.layout === to.target.layout && from.base === to.base
      && meaningSignature(from) === meaningSignature(to);
    if ((from.release.ref === to.release.ref && from.release.commit === to.release.commit)
        || (sameMeaning && from.target.model === to.target.model)) {
      const def = defaultSettings(to);
      const settings: Settings = {};
      for (const f of to.fields) settings[f.key] = e.settings[f.key] ?? def[f.key];
      return { settings, fresh: {}, converted: from.release.ref !== to.release.ref };
    }
  }
  // by meaning: across releases, or from a map that has moved on or is gone. Worked out again from the
  // entry's own map when there is one (so a corrected reading, like the voltage correction steps, applies to
  // entries stored before it); the stored meaning is for when that map is gone
  const sem = (from ? toSemantic(from, { ...defaultSettings(from), ...e.settings }) : null) ?? e.meaning ?? null;
  if (!sem) return null;
  const res = fromSemantic(to, sem, defaultSettings(to), from);
  const fresh = freshSettings(from, to, sem, res.losses);
  if (!from) for (const k of Object.keys(fresh))
    if (fresh[k].kind === 'new') fresh[k] = { kind: 'new', note: 'Not in the stored settings. Set to the default.' };
  return { settings: res.settings, fresh, converted: true };
}

/**
 * Whether the entry is stored for another release, model or map version than build `b`: then Update DB
 * has something to store even when every setting matches by meaning (after switching to the release
 * the light will be updated to, so Update EEPROM from DB later writes exactly these).
 */
export function entryElsewhere(e: DbLight, b: Build): boolean {
  return e.release !== b.release.ref || e.model !== b.target.model
    || (!!e.commit && !!b.release.commit && e.commit !== b.release.commit);
}

/** Settings of build `b` that differ from the entry's (carried over to `b`); empty when they match. */
export function diffFromEntry(maps: MapFile, e: DbLight, b: Build, s: Settings): string[] {
  const conv = entryIn(maps, e, b);
  if (!conv) return b.fields.map((f) => f.key);
  return b.fields.map((f) => f.key).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(conv.settings[k]));
}

/** A copy of `db` without the light `serial`. */
export const removeLight = (db: LightDb, serial: string): LightDb =>
  ({ ...db, lights: db.lights.filter((l) => !sameSerial(l.serial, serial)) });

/**
 * `into` with the lights of `from` that it doesn't have (by serial) added after its own: for lights
 * read before a database file was opened. Lights it already has keep the file's entry.
 */
export function mergeLights(into: LightDb, from: LightDb): { db: LightDb; added: number } {
  const add = from.lights.filter((l) => !findLight(into, l.serial));
  return { db: add.length ? { ...into, lights: [...into.lights, ...add] } : into, added: add.length };
}
