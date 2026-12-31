// SPDX-License-Identifier: GPL-3.0-or-later
// One-click firmware update: from a light just read, the official release to flash and the light's
// settings carried over to it, ready for the widget's flash() (firmware and settings in one call).

import {
  configFromImage, decodeConfig, defaultSettings, imageFromSettings, makeBuild, relShort,
  type Build, type MapFile, type Release, type Settings,
} from './maps';
import { bikeMax, freshSettings, fromSemantic, toSemantic, validate, type Fresh, type Loss } from './catalog';
import type { PresetUse } from './auto-preset';
import { commitOf, identify, layoutAgrees, mapChoices, segmentHex, type BadValue, type LightRead, type MapChoice } from './light';

/** Which firmware the widget's catalog can flash: model numbers by release tag. */
export interface FirmwareIndex { has(ref: string, model: string): boolean }

/** A catalog's firmware, from its release manifests (`entries[].modelNumber`, each with a hex `file`). */
export function firmwareIndex(manifests: { tag: string; entries?: { modelNumber?: string; file?: string }[] }[]): FirmwareIndex {
  const by = new Map<string, Set<string>>();
  for (const m of manifests) {
    const s = by.get(m.tag) ?? new Set<string>();
    for (const e of m.entries ?? []) if (e.modelNumber && e.file) s.add(e.modelNumber);
    by.set(m.tag, s);
  }
  return { has: (ref, model) => by.get(ref)?.has(model) ?? false };
}

/**
 * The release a light of `model` is updated to: the newest OFFICIAL ToyKeeper release (never trunk,
 * never a fork) that has the light in the maps and its firmware in the catalog. Newer official
 * releases whose firmware hasn't reached the catalog yet are passed over.
 */
export function updateTarget(maps: MapFile, model: string, fw: FirmwareIndex, toRef?: string): Build | null {
  // maps.releases: official newest first, then unreleased (trunk), then forks
  const rel = (toRef ? maps.releases.find((r) => r.ref === toRef) : undefined)
    ?? maps.releases.find((r) => !r.unreleased && !r.unofficial && r.targets.some((t) => t.model === model) && fw.has(r.ref, model));
  if (!rel || rel.unreleased || rel.unofficial || !fw.has(rel.ref, model)) return null;
  const t = rel.targets.find((x) => x.model === model);
  return t ? makeBuild(maps, rel, t) : null;
}

/**
 * Models whose firmware Automatic Firmware Update may flash on each other's lights: the same driver, MCU and settings
 * layout, only the power levels differ (0261/0264: only the channel defaults and the police strobe's channels). The 40 W Lume X1 shipped as 0281, later as the 32 W 0282 for the battery's CDR;
 * the same for the X1-C, 0283 and 0284 (2.2.3). The Lume N1 comes in eight current ratings, 0200 to 0207 (2.2.12).
 * Write to light always writes the light's own model.
 */
export const MODEL_GROUPS: readonly (readonly string[])[] = [
  ['0281', '0282'],
  ['0283', '0284'],
  ['0261', '0264'],   // Noctigon K9.3, DM1.12: same power levels
  ['0206', '0205', '0204', '0203', '0202', '0207', '0201', '0200'],   // Lume N1 6A, 7.5A, 9A, 11A, 16A, 20A, 24A, 32A
];
/** Key: a light's model, value: the other models it may be flashed as (MODEL_GROUPS), in the group's order. */
export const PARTNER_MODELS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  MODEL_GROUPS.flatMap((g) => g.map((m) => [m, g.filter((x) => x !== m)])));
/** The driver's current rating (A), where a group has more than two: flashing a higher one gets an extra warning. */
export const CURRENT_RATING: Readonly<Record<string, number>> = {
  '0206': 6, '0205': 7.5, '0204': 9, '0203': 11, '0202': 16, '0207': 20, '0201': 24, '0200': 32,
};
/** The model change warning's last sentence, shown in bold. */
export const KEEP_MODEL_NOTE = 'Keep track of your original model number!';
export const MODEL_CHANGE_WARNING = 'WARNING! Changing the model will change the power levels and current demand, stress volatile components such as the battery, and can result in irreversible damage and/or harm. You are doing this at your own risk and are taking full responsibility for this action! ' + KEEP_MODEL_NOTE;
/** Instead of MODEL_CHANGE_WARNING for models with the same power levels (SAME_POWER). */
export const MODEL_CHANGE_CAUTION = 'Caution: You are changing the driver model. Keep track of the original model number.';
const SAME_POWER: ReadonlySet<string> = new Set(['0261', '0264']);
export const OVER_RATING_WARNING = 'WARNING! You are exceeding the current rating of the current driver! Proceed with extreme caution!';

/** The first release Automatic Firmware Update offers as a choice (older ones are not offered). */
export const OLDEST_CHOICE = '2025-01-01';

/**
 * The official ToyKeeper releases Automatic Firmware Update can update to (newest first): those since
 * OLDEST_CHOICE whose firmware is in the catalog, for any model. A light whose model a chosen release
 * lacks is updated to the newest release instead (see planUpdate).
 */
export function updateChoices(maps: MapFile, fw: FirmwareIndex): Release[] {
  return maps.releases.filter((r) => !r.unreleased && !r.unofficial && r.date >= OLDEST_CHOICE
    && r.targets.some((t) => fw.has(r.ref, t.model)));
}

/** updateChoices for one model: only the releases that have it, with its firmware in the catalog (2.2.3). */
export function updateChoicesFor(maps: MapFile, fw: FirmwareIndex, model: string): Release[] {
  return updateChoices(maps, fw).filter((r) => r.targets.some((t) => t.model === model) && fw.has(r.ref, model));
}

export type UpdatePlan =
  | { ok: false; reason: string }
  | {
      ok: true;
      from: Build;                      // the map of the firmware the light runs now
      to: Build;                        // the official release it is updated to
      upToDate: boolean;                // already on `to`: no flash needed
      blank: boolean;                   // the light never saved settings (no marker): `to`'s defaults, or `fallback`
      fromFallback: boolean;            // the settings came from `fallback` (e.g. its database entry), not the light
      confirm: string[];                // what the user has to accept first (a fork or trunk light moving to an official release)
      settings: Settings;               // the settings to write, in `to`
      losses: Loss[];                   // what could not be carried over as it was
      fresh: Record<string, Fresh>;     // settings that are new in `to`, or changed meaning, for the summary
      source: { build: string; model: string } | { file: string; model: string };
      modelChange?: { from: string; to: string };   // flashed as its partner model (PARTNER_MODELS)   // flash()'s source: a catalog build, or a mirrored hex file (fetched before flashing)
      loneoceans?: LoFirmware;          // set when `to` is Loneoceans' published firmware
      repaired: BadValue[];             // the light's saved values that were out of range, reset to their defaults
      eeprom: string;                   // Intel HEX of the marker and the settings block, flash()'s eeprom.bytes
      layoutMode: 'enforce' | 'advise';
      preset?: PresetUse;               // Auto Preset put a preset on top: `settings` and `eeprom` have it (auto-preset.ts)
      presetErr?: string;               // ... or why it couldn't: the plan is without it, and the user decides
    };

/**
 * What a one-click update of light `r` does: the release to flash, and the light's settings carried over
 * to it by meaning (its calibration too: voltage correction keeps its volts, the thermal offset its degrees).
 * A light that never saved settings gets `fallback` when given (its database entry, carried to `to`),
 * else `to`'s defaults.
 */
/** The light's firmware, as far as an update needs it: its map, read exactly, or why not. */
export function lightBuild(maps: MapFile, r: LightRead, pick?: { ref: string; model: string })
  : { ok: true; from: Build; bad: BadValue[]; picked?: MapChoice } | { ok: false; reason: string } {
  // a map the user chose for a light whose firmware has no release for its model: only one mapChoices() offers
  if (pick) {
    const c = mapChoices(maps, r).find((x) => x.build.release.ref === pick.ref && x.build.target.model === pick.model);
    if (!c) return { ok: false, reason: `The ${pick.ref} map of model ${pick.model} doesn't fit this light's settings.` };
    return { ok: true, from: c.build, bad: [], picked: c };
  }
  const model = r.model;
  if (!model) return { ok: false, reason: 'The light reports no model number Reforge knows, so it cannot tell which firmware the light runs.' };
  const id = identify(maps, r);
  if (!id.release || !id.build) return { ok: false, reason: `${id.note} Reforge only updates lights whose firmware it knows.` };
  const from = id.build;
  // a light whose build is certain but holds a stray value out of range is updated with that value reset
  if (!id.exact && !id.bad) return { ok: false, reason: `${id.note} Reforge only updates a light whose settings it can read for certain; open it with Read from light instead.` };
  if (r.layout && !layoutAgrees(from, r.layout))
    return { ok: false, reason: `The flasher's settings layout for this light (${model} ${r.build}) differs from Reforge's ${relShort(from.release)} map.` };
  return { ok: true, from, bad: id.bad ?? [] };
}

/** The light's settings (or `fallback`, or the defaults) carried over to `to`, and the image to write. */
function carry(r: LightRead, from: Build, to: Build, fallback?: { build: Build; settings: Settings }, bad: BadValue[] = []) {
  const blank = r.eeprom[from.base - 1] !== 0xa5;
  const own = blank ? null : decodeConfig(from, configFromImage(from, r.eeprom));
  // stray values out of range start from the light's own defaults, then carry over like the rest
  if (own) { const d = defaultSettings(from); for (const x of bad) own[x.key] = d[x.key]; }
  const src = blank && fallback ? fallback : own ? { build: from, settings: own } : null;
  let settings = defaultSettings(to);
  let losses: Loss[] = [];
  let fresh: Record<string, Fresh> = {};
  if (src) {
    const sem = toSemantic(src.build, src.settings);
    const conv = fromSemantic(to, sem, defaultSettings(to), src.build);
    settings = conv.settings;
    losses = conv.losses;
    fresh = freshSettings(src.build, to, sem, losses);
  }
  // a bike flasher level above what the new release holds (a 2023 factory default of 130-150): its highest, 120
  const bike = settings.bike_flasher_brightness, bmax = bikeMax(to);
  if (typeof bike === 'number' && bike > bmax) {
    settings = { ...settings, bike_flasher_brightness: bmax };
    losses = [...losses, { key: 'bike_flasher_brightness', message: `level ${bike} is above ${relShort(to.release)}'s highest, ${bmax}; set to ${bmax}`, kind: 'noted' }];
  }
  const problems = validate(to, settings);
  if (problems.length)
    return { ok: false as const, reason: `The carried-over settings don't pass ${relShort(to.release)}'s checks: ${problems.map((p) => p.message).join('; ')}.` };
  const img = imageFromSettings(to, settings);
  return { ok: true as const, blank, fromFallback: blank && !!fallback, settings, losses, fresh,
           eeprom: segmentHex(img, to.base - 1, to.base + to.configSize) };
}

/**
 * What a one-click update of light `r` does: the release to flash, and the light's settings carried over
 * to it by meaning (its calibration too: voltage correction keeps its volts, the thermal offset its degrees).
 * A light that never saved settings gets `fallback` when given (its database entry, carried to `to`),
 * else `to`'s defaults.
 */
export function planUpdate(maps: MapFile, r: LightRead, fw: FirmwareIndex,
                           fallback?: { build: Build; settings: Settings }, pick?: { ref: string; model: string },
                           toRef?: string, asModel?: string): UpdatePlan {
  const lb = lightBuild(maps, r, pick);
  if (!lb.ok) return lb;
  const { from, bad } = lb;
  const own = r.model!;
  // the firmware's model: the light's own, or its partner (PARTNER_MODELS) when asked for
  const model = asModel ?? own;
  if (model !== own && !(PARTNER_MODELS[own] ?? []).includes(model))
    return { ok: false, reason: `Reforge doesn't flash model ${model} firmware on a model ${own} light.` };
  // the chosen release, else (none chosen, or it has no firmware for this model) the newest
  const chosen = toRef ? updateTarget(maps, model, fw, toRef) : null;
  // the partner model goes only to the chosen release, never to another one (e.g. 0282 and 0284 exist from r2026-10-26)
  if (model !== own && toRef && !chosen)
    return { ok: false, reason: `${toRef} has no firmware for model ${model}, so this light can't be flashed as ${model} there. Choose another release, or flash it as its own model.` };
  const to = chosen ?? updateTarget(maps, model, fw);
  if (!to) return { ok: false, reason: `No official ToyKeeper release in Reforge's catalog has firmware for model ${model}.` };
  if (model !== own) {
    // only where the two really are interchangeable in that release: same MCU, same settings layout
    const mine = to.release.targets.find((t) => t.model === own);
    if (!mine || mine.mcu !== to.target.mcu || mine.layout !== to.target.layout || r.mcu !== to.target.mcu)
      return { ok: false, reason: `In ${relShort(to.release)}, model ${model} (${to.target.name}) doesn't share its MCU and settings layout with model ${own}, so Reforge won't flash it on this light.` };
  }

  const official = !from.release.unofficial && !from.release.unreleased;
  // a light read with a chosen map (a build between releases, e.g. a KR1AA shipped on 2025-07-07 plus 3 commits) runs
  // its own build, not the map's release: compare by its build date, and it is never "up to date" (2.2.3)
  const runs = lb.picked && /^\d{4}-\d\d-\d\d$/.test(r.build ?? '') ? r.build! : from.release.date;
  const runsText = lb.picked ? `a ${runs} build` : relShort(from.release);
  const confirm: string[] = [];
  if (toRef && !chosen)
    confirm.push(`${toRef} has no firmware for model ${model}, so this light is updated to the newest release, ${relShort(to.release)}.`);
  // a downgrade only when the user chose the release; never by default (the catalog's firmware can lag behind the maps)
  if (official && runs > to.release.date) {
    if (!chosen) return { ok: false, reason: `The light already runs ${runsText}, newer than ${relShort(to.release)}, the newest official firmware in Reforge's catalog.` };
    confirm.push(`This is a downgrade: the light runs ${runsText}, newer than ${relShort(to.release)}. `
      + `Its settings are carried back; any that ${relShort(to.release)} doesn't have are dropped.`);
  }
  if (model !== own) {
    confirm.push(SAME_POWER.has(own) ? MODEL_CHANGE_CAUTION : MODEL_CHANGE_WARNING);
    if (CURRENT_RATING[model] > CURRENT_RATING[own]) confirm.push(OVER_RATING_WARNING);
  }
  const unsaved = r.eeprom[from.base - 1] !== 0xa5;
  if (lb.picked && unsaved)
    confirm.push(`Reforge has no ${r.build ?? ''} release for model ${model}, and the light has no saved settings `
      + `where the ${relShort(from.release)} map of model ${from.target.model} (${from.target.name}) looks for them. `
      + (fallback ? 'It gets the settings of its database entry.' : `It will start on ${relShort(to.release)}'s default settings.`)
      + ' Choose another map below if you know better.');
  else if (lb.picked)
    confirm.push(`Reforge has no ${r.build ?? ''} release for model ${model}, so this light's settings are read with the `
      + `${relShort(from.release)} map of model ${from.target.model} (${from.target.name})`
      + (lb.picked.defaultsMatch ? ', whose default settings are the ones in this light\'s firmware.' : ', which fits the light\'s saved settings.')
      + ' Choose another map below if you know better.');
  if (from.release.unofficial)
    confirm.push(`This light runs ${relShort(from.release)} firmware, not ToyKeeper's. The update replaces it with ToyKeeper's ${relShort(to.release)}: `
      + `its settings are carried over, but features only that firmware has go away.`);
  if (from.release.unreleased)
    confirm.push(`This light runs a ToyKeeper development build (${relShort(from.release)}), which can be newer than ${relShort(to.release)}. `
      + `The update replaces it with that official release.`);

  const c = carry(r, from, to, fallback, bad);
  if (!c.ok) return c;
  return {
    ok: true, from, to,
    // a stray value is fixed by writing, so such a light is never "up to date"
    upToDate: !lb.picked && from.release.ref === to.release.ref && model === own && !bad.length, repaired: bad,
    blank: c.blank, fromFallback: c.fromFallback, confirm, settings: c.settings, losses: c.losses, fresh: c.fresh,
    source: { build: to.release.date, model },
    ...(model !== own ? { modelChange: { from: own, to: model } } : {}),
    eeprom: c.eeprom,
    layoutMode: 'enforce',
  };
}

// ---------- Loneoceans' published firmware (mirrored by Reforge) ----------

/** One mirrored file (app/public/loneoceans/index.json, written by tools/loneoceans/mirror.py). */
export interface LoFirmware {
  model: string;
  file: string;          // file name, next to index.json
  published: string;     // YYYY-MM-DD, from his file name
  version: string;       // the version string's build, e.g. "0.584d524"
  versionDate: string;   // that commit's date ('' when unknown)
  release: string;       // the Loneoceans release in the maps whose layout the file has
  defaults: string;      // the default settings found in the file (hex)
  sha256: string;
}
export interface LoMirror { commits: Record<string, string>; firmware: LoFirmware[] }

export const isLoneoceans = (b: Build) => !!b.release.unofficial && /loneoceans/.test(b.release.repo ?? b.release.ref);

/** The map of a mirrored file: its release's layout, with the defaults found in the file. */
export function loBuild(maps: MapFile, f: LoFirmware): Build | null {
  const rel = maps.releases.find((x) => x.ref === f.release);
  const t = rel?.targets.find((x) => x.model === f.model);
  if (!rel || !t) return null;
  const b = makeBuild(maps, rel, { ...t, defaults: f.defaults });
  return b.defaults.length === makeBuild(maps, rel, t).defaults.length ? b : null;
}

/**
 * Updating a Loneoceans light to Loneoceans' newest published firmware for it (mirrored by Reforge),
 * its settings carried over like a ToyKeeper update. Only for lights that run Loneoceans firmware.
 * Up to date when the light runs that file's build; refused when the light's build is newer.
 */
export function planLoUpdate(maps: MapFile, r: LightRead, mirror: LoMirror,
                             fallback?: { build: Build; settings: Settings }): UpdatePlan {
  const lb = lightBuild(maps, r);
  if (!lb.ok) return lb;
  const { from, bad } = lb;
  if (!isLoneoceans(from)) return { ok: false, reason: 'The light does not run Loneoceans firmware.' };
  const f = mirror.firmware.find((x) => x.model === r.model);
  if (!f) return { ok: false, reason: `Loneoceans publishes no firmware for model ${r.model}.` };
  const to = loBuild(maps, f);
  if (!to) return { ok: false, reason: `Reforge's maps have no ${f.release} layout for model ${f.model}.` };
  const mine = commitOf(r.build);
  const theirs = commitOf(f.version);
  const upToDate = !!mine && !!theirs && (mine.startsWith(theirs) || theirs.startsWith(mine)) && !bad.length;
  if (!upToDate) {
    // never downgrade: a light built after the file was published runs something newer
    const date = mine ? mirror.commits[mine.slice(0, 7)] : undefined;
    if (!date)
      return { ok: false, reason: `The light's build (${r.build ?? 'none'}) is not a Loneoceans commit Reforge knows the date of, so it can't tell whether his published firmware is newer.` };
    if (date > f.published)
      return { ok: false, reason: `The light's build (${mine}, ${date}) is newer than Loneoceans' newest published firmware for it (${f.published}).` };
  }
  const c = carry(r, from, to, fallback, bad);
  if (!c.ok) return c;
  return {
    ok: true, from, to, upToDate, repaired: bad,
    blank: c.blank, fromFallback: c.fromFallback, confirm: [], settings: c.settings, losses: c.losses, fresh: c.fresh,
    source: { file: f.file, model: f.model },
    eeprom: c.eeprom,
    layoutMode: 'enforce',
    loneoceans: f,
  };
}

/**
 * Updating a light whose saved settings fit none of Reforge's maps (mapChoices() is empty): firmware only.
 * The flash's chip erase clears the EEPROM, so the light starts on the new firmware's defaults; its own
 * settings are not carried over (they stay in the backup ZIP). Only offered when the user confirms.
 */
export function planDefaultsUpdate(maps: MapFile, r: LightRead, fw: FirmwareIndex, toRef?: string)
  : { ok: true; to: Build; source: { build: string; model: string }; downgrade?: string } | { ok: false; reason: string } {
  const model = r.model;
  if (!model) return { ok: false, reason: 'The light reports no model number.' };
  if (mapChoices(maps, r).length) return { ok: false, reason: 'A map fits this light\'s settings: they can be carried over.' };
  const to = (toRef ? updateTarget(maps, model, fw, toRef) : null) ?? updateTarget(maps, model, fw);
  if (!to) return { ok: false, reason: `No official ToyKeeper release in Reforge's catalog has firmware for model ${model}.` };
  // a development build newer than the release (the newest one, or an older one the user chose): said before the update
  const newer = /^\d{4}-\d\d-\d\d$/.test(r.build ?? '') && r.build! > to.release.date;
  return { ok: true, to, source: { build: to.release.date, model },
    ...(newer ? { downgrade: `This is a downgrade: the light runs a ${r.build} build, newer than ${relShort(to.release)}.` } : {}) };
}
