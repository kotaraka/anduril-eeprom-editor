// SPDX-License-Identifier: GPL-3.0-or-later
// Light database: one entry per light, found by the MCU serial the flasher reads.
// Each entry keeps the settings with the release they were made for, so they can be
// carried over by meaning to whatever firmware the light runs later. Calibration
// (voltage, thermal) is part of the settings: an entry belongs to one physical driver.

import { defaultSettings, findBuild, type Build, type MapFile, type Settings } from './maps';
import { freshSettings, fromSemantic, meaningSignature, toSemantic, type Fresh } from './catalog';

export const DB_FORMAT = 'anduril-eeprom-reforge-db';
export const DB_EXT = '.ardb';

export interface DbLight {
  serial: string;
  nickname?: string;
  model: string;      // Anduril model number, e.g. 0282
  name: string;       // build target name, e.g. hank-lume-x1-32w
  release: string;    // release ref the settings belong to, e.g. r2026-10-26
  settings: Settings;
  updated: string;    // ISO date and time of the last Update DB
}

export interface LightDb { format: typeof DB_FORMAT; version: 1; lights: DbLight[] }

export class DbError extends Error {}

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

export const findLight = (db: LightDb | null | undefined, serial: string | null | undefined) =>
  (db && serial ? db.lights.find((l) => l.serial === serial) : undefined) ?? null;

/** A copy of `db` with `entry` added, or replacing the entry with the same serial. */
export function putLight(db: LightDb, entry: DbLight): LightDb {
  const i = db.lights.findIndex((l) => l.serial === entry.serial);
  const lights = [...db.lights];
  if (i < 0) lights.push(entry); else lights[i] = entry;
  return { ...db, lights };
}

/** A copy of `db` with a new nickname (empty: none) for the light `serial`. */
export function renameLight(db: LightDb, serial: string, nickname: string): LightDb {
  const e = findLight(db, serial);
  if (!e) return db;
  const nick = nickname.trim();
  const { nickname: _old, ...rest } = e;
  return putLight(db, nick ? { ...rest, nickname: nick } : rest);
}

/** A database entry for light `serial` holding settings `s` of build `b`. */
export function entryFor(b: Build, s: Settings, serial: string, nickname?: string): DbLight {
  const settings: Settings = {};
  for (const f of b.fields) settings[f.key] = s[f.key];
  const nick = nickname?.trim();
  return { serial, ...(nick ? { nickname: nick } : {}), model: b.target.model, name: b.target.name,
           release: b.release.ref, settings: JSON.parse(JSON.stringify(settings)), updated: new Date().toISOString() };
}

/** How a light is called: its nickname, or its model and serial. */
export const lightLabel = (e: DbLight) => e.nickname || `${e.model} ${e.name} · serial ${e.serial}`;

/** The build an entry's settings were made for, or null when the maps no longer have it. */
export const entryBuild = (maps: MapFile, e: DbLight): Build | null => findBuild(maps, e.release, e.model);

/**
 * An entry's settings in build `to`: as stored when it is the same release, otherwise carried
 * over by meaning, with the settings to review (new in `to`, or lost on the way) marked.
 */
export function entryIn(maps: MapFile, e: DbLight, to: Build): { settings: Settings; fresh: Record<string, Fresh>; converted: boolean } | null {
  const from = entryBuild(maps, e);
  if (!from) return null;
  const sameMeaning = from.target.layout === to.target.layout && from.base === to.base
    && meaningSignature(from) === meaningSignature(to);
  if (from.release.ref === to.release.ref || (sameMeaning && from.target.model === to.target.model)) {
    const def = defaultSettings(to);
    const settings: Settings = {};
    for (const f of to.fields) settings[f.key] = e.settings[f.key] ?? def[f.key];
    return { settings, fresh: {}, converted: from.release.ref !== to.release.ref };
  }
  const sem = toSemantic(from, { ...defaultSettings(from), ...e.settings });
  const res = fromSemantic(to, sem, defaultSettings(to));
  return { settings: res.settings, fresh: freshSettings(from, to, sem, res.losses), converted: true };
}

/** Settings of build `b` that differ from the entry's (carried over to `b`); empty when they match. */
export function diffFromEntry(maps: MapFile, e: DbLight, b: Build, s: Settings): string[] {
  const conv = entryIn(maps, e, b);
  if (!conv) return b.fields.map((f) => f.key);
  return b.fields.map((f) => f.key).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(conv.settings[k]));
}

/** A copy of `db` without the light `serial`. */
export const removeLight = (db: LightDb, serial: string): LightDb =>
  ({ ...db, lights: db.lights.filter((l) => l.serial !== serial) });
