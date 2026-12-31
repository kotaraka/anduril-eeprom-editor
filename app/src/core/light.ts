// SPDX-License-Identifier: GPL-3.0-or-later
// Reading a light with zeroflow's <anduril-light> widget, and finding the
// map for what it returned.

import {
  ALIASES, candidatesFor, configFromImage, decodeConfig, defaultSettings, imageFromSettings, makeBuild, relShort,
  type Build, type MapFile, type Release, type Settings,
} from './maps';
import { countInvalid, fromSemantic, meaningSignature, metaFor, toSemantic, validate } from './catalog';
import { describeItem, presetItems } from './preset';

/** The site that serves the catalog for the portable file (which has no site of its own). */
// the site's own domain: the github.io address redirects here, and a page opened from a file can't follow that
// redirect when it fetches the catalog
export const SITE_URL = 'https://reforge.kotarak.net/';

/**
 * Where the widget's catalog is: next to the page when it is served over http(s), otherwise on the
 * site. The portable file can be opened as file:, or as blob:/about: in an app's file preview,
 * where a relative address can't be resolved at all.
 */
export function catalogBase(): string {
  // test builds only (VITE_TEST_CATALOG): a catalog not on the live site yet
  const test = import.meta.env.VITE_TEST_CATALOG as string | undefined;
  if (test) return test;
  return /^https?:$/.test(location.protocol) ? new URL('catalog/', location.href).href : SITE_URL + 'catalog/';
}

/** The parts of read()'s result we use (docs/widget.md in anduril-webflasher). */
export interface LightRead {
  model: string | null;
  build: string | null;          // YYYY-MM-DD from the version string, or 0.<hash> for a fork build without release tags
  mcu: string;
  name: string | null;
  serial: string | null;
  eeprom: Uint8Array;
  layout: { eepStart: number; size: number; fields: { name: string; offset: number; type: string; count: number }[];
            defaults?: string } | null;  // defaults: the build's default settings as the widget found them in flash
  evidence: 'identical' | 'defaults' | null;
  catalogError: string | null;
  backup?: { sections?: { flash?: { data?: Uint8Array } } };   // the widget's backup of the read (its flash, for mapChoices)
}

/** Whether `needle` appears exactly once in `hay`. */
function onceIn(hay: Uint8Array, needle: Uint8Array): boolean {
  let n = 0;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    if (++n > 1) return false;
  }
  return n === 1;
}

export interface Identified {
  release: Release | null;
  build: Build | null;
  exact: boolean;               // the EEPROM fits this map with nothing out of range
  neverSaved?: boolean;         // no 0xA5 marker: the light runs on the build's defaults
  layoutAgrees: boolean | null; // the flasher's layout for this build matches ours (null: it had none)
  note: string;                 // one line for the user
  preset?: { model: string; ref: string; into: string; target: string };
  /** Saved values out of range on a light whose build is otherwise certain (its version string names the
   *  release, the flasher's layout agrees, the EEPROM fits the map): a stray byte, not a wrong map. */
  bad?: BadValue[];
}

export interface BadValue { key: string; label: string; value: string; problem: string }

/** At most this many settings may be out of range for the build to still count as certain. */
export const MAX_BAD_VALUES = 2;

/** The saved settings of `b` in this EEPROM that fail the build's checks. */
export function badValues(b: Build, eeprom: Uint8Array): BadValue[] {
  const s = decodeConfig(b, configFromImage(b, eeprom));
  const seen = new Set<string>();
  return validate(b, s).filter((p) => !seen.has(p.key) && !!seen.add(p.key)).map((p) => ({
    key: p.key, label: metaFor(p.key).label, value: JSON.stringify(s[p.key]), problem: p.message,
  }));
}

/** "Channel for number blinks (blink_channel) holds 138, out of range 0–7" for each value. */
export const badText = (bad: BadValue[]) =>
  bad.map((x) => `${x.label} (${x.key}) holds ${x.value}, ${x.problem}`).join('; ');

const TYPE_SIZE: Record<string, number> = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4 };

/** Does the flasher's layout put every field where ours does? */
export function layoutAgrees(b: Build, layout: NonNullable<LightRead['layout']>): boolean {
  if (layout.eepStart + 1 !== b.base || layout.size !== b.configSize) return false;
  return layout.fields.every((f) => {
    const ours = b.byKey.get(ALIASES[f.name] ?? f.name);
    const size = (TYPE_SIZE[f.type] ?? 0) * f.count;
    return !!ours && ours.offset === f.offset && (!size || ours.size === size);
  });
}

/** Pick the release and light the editor should open a read EEPROM with. */
/** The commit of a build without release tags (`0.7b19a51` -> `7b19a51`), else null. */
export const commitOf = (build: string | null): string | null => build?.match(/^0\.([0-9a-f]{7,40})$/)?.[1] ?? null;

/**
 * The light's serial number, or null when it has none: ISP lights (ATtiny85, ATtiny1634 over a
 * USBasp) report none, and a serial of only zeros or only Fs is an empty signature row, not an identity.
 */
export function lightSerial(r: Pick<LightRead, 'serial'> | null | undefined): string | null {
  const s = r?.serial?.replace(/\s+/g, '').toUpperCase();
  return s && !/^(0+|F+)$/.test(s) ? s : null;
}

/** A light's build as people read it: the date, or "commit 7b19a51". */
export const buildText = (build: string | null): string => {
  const c = commitOf(build);
  return c ? `commit ${c}` : build ?? 'unknown';
};

/** Whether release `rel`'s map for `model` agrees with the layout the widget matched (null: no layout or model). */
function layoutOf(maps: MapFile, rel: Release, model: string, r: LightRead): boolean | null {
  const t = rel.targets.find((x) => x.model === model);
  return t && r.layout ? layoutAgrees(makeBuild(maps, rel, t), r.layout) : null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Where firmware of the light's build date keeps its 0xA5 marker on this chip: as in the official releases just
 * before and just after that date. r2023-12-03 moved it to address 0; until then it was further up in the EEPROM.
 * Empty for a build without a date.
 */
function markerPlaces(maps: MapFile, r: LightRead): Set<number> {
  const d = r.build;
  if (!d || !DATE.test(d)) return new Set();
  // newest first; every light with one chip keeps it at the same place in a release
  const at = maps.releases.filter((x) => !x.unofficial && !x.unreleased)
    .map((x) => ({ date: x.date, place: x.targets.find((t) => t.mcu === r.mcu)?.eepStart })).filter((x) => x.place !== undefined);
  const before = at.find((x) => x.date <= d), after = at.filter((x) => x.date >= d).pop();
  return new Set([before, after].flatMap((x) => x ? [x.place!] : []));
}

/**
 * The light has saved settings, but not where build `b` looks for them: read with `b`, it would seem never to have
 * saved any, and its settings would be replaced with defaults without a word. Defaults found in the light's firmware
 * don't settle the place: r2023-10-31 and r2023-12-03 have the same ones for some lights.
 */
function savedElsewhere(maps: MapFile, r: LightRead, b: Build): boolean {
  return r.eeprom[b.base - 1] !== 0xa5 && [...markerPlaces(maps, r)].some((a) => r.eeprom[a] === 0xa5);
}

/** The light holds saved settings, wherever firmware of its model and build date keeps them. */
export function hasSavedSettings(maps: MapFile, r: LightRead): boolean {
  const own = maps.releases.flatMap((x) => x.targets).find((t) => t.model === r.model)?.eepStart ?? 0;
  return [own, ...markerPlaces(maps, r)].some((a) => r.eeprom[a] === 0xa5);
}

/** The light's firmware is older than Reforge's oldest release, whose settings were laid out differently: no map can read them. */
export function olderThanMaps(maps: MapFile, r: LightRead): boolean {
  return !!r.build && DATE.test(r.build) && maps.releases.every((x) => x.unofficial || x.unreleased || x.date > r.build!);
}

/** The light's model in fork release `rel` agrees with the widget's layout and holds its EEPROM exactly. */
function forkFits(maps: MapFile, rel: Release, model: string, r: LightRead): boolean {
  const t = rel.targets.find((x) => x.model === model);
  if (!t || !r.layout || !layoutAgrees(makeBuild(maps, rel, t), r.layout)) return false;
  if (r.eeprom[makeBuild(maps, rel, t).base - 1] !== 0xa5) return true;
  const c = candidatesFor(maps, r.eeprom, countInvalid).find((x) => x.release.ref === rel.ref && x.target.model === model);
  return !!c && c.exact && c.invalid === 0;
}

/** A fork's name without the year of an older layout ("Loneoceans 2025" -> "Loneoceans"). */
const forkName = (rel: Release) => relShort(rel).replace(/ \d{4}$/, '');

/**
 * For a dated build between releases (built from trunk a few commits after a tag), the
 * official release its settings most likely mean: the first one released on or after the
 * build date, since later releases may renumber choices (r2026-12-11 added Black at colour 0);
 * past the newest release, the newest one. Only releases whose map holds the EEPROM cleanly count.
 */
export function nearestRelease(maps: MapFile, model: string, r: LightRead): Release | null {
  const d = r.build;
  if (!d || !DATE.test(d) || olderThanMaps(maps, r)) return null;
  const neverSaved = (rel: Release) => {
    const t = rel.targets.find((x) => x.model === model);
    if (!t) return false;
    const b = makeBuild(maps, rel, t);
    return r.eeprom[b.base - 1] !== 0xa5 && !savedElsewhere(maps, r, b);
  };
  const fit = new Set(candidatesFor(maps, r.eeprom, countInvalid)
    .filter((c) => c.target.model === model && c.exact && c.invalid === 0).map((c) => c.release.ref));
  const rels = maps.releases
    .filter((x) => !x.unofficial && !x.unreleased && x.targets.some((t) => t.model === model))
    .filter((x) => fit.has(x.ref) || neverSaved(x))
    .filter((x) => !r.layout || layoutOf(maps, x, model, r) !== false)
    .sort((a, b) => a.date.localeCompare(b.date));
  return rels.find((x) => x.date >= d) ?? rels[rels.length - 1] ?? null;
}

/** A map a light's settings could be read with, when no release has its model at its build date. */
export interface MapChoice {
  build: Build;
  defaultsMatch: boolean;   // its default settings are the ones the flasher found in the light's firmware
  label: string;
}

/**
 * Maps to read a light's settings with when Reforge has no release for its model at its build date
 * (a development build, or a model added to the firmware before a release had it): official and
 * development releases for the same chip whose layout the flasher's agrees with and whose layout the
 * light's saved EEPROM fits exactly. Best first: the one whose defaults are in the light's firmware,
 * then the light's own model from its build date on, then the build date's release, then by distance.
 */
export function mapChoices(maps: MapFile, r: LightRead): MapChoice[] {
  const model = r.model;
  if (!model || olderThanMaps(maps, r)) return [];
  const date = /^\d{4}-\d{2}-\d{2}$/.test(r.build ?? '') ? r.build! : null;
  const fit = new Set(candidatesFor(maps, r.eeprom, countInvalid)
    .filter((c) => c.exact && c.invalid === 0).map((c) => `${c.release.ref} ${c.target.model}`));
  const want = r.layout?.defaults?.toLowerCase();
  // the firmware's own defaults: as the flasher found them, else searched for in the flash it read
  const flash = r.backup?.sections?.flash?.data;
  const inFlash = (hex: string) => hex.length >= 16 && !!flash && onceIn(flash, new Uint8Array(hex.match(/../g)!.map((x) => parseInt(x, 16))));
  const out: (MapChoice & { rank: number[] })[] = [];
  for (const rel of maps.releases) {
    if (rel.unofficial) continue;
    for (const t of rel.targets) {
      if (t.mcu !== r.mcu) continue;
      const b = makeBuild(maps, rel, t);
      if (r.layout && !layoutAgrees(b, r.layout)) continue;
      const neverSaved = r.eeprom[b.base - 1] !== 0xa5;
      const defaultsMatch = want ? t.defaults.toLowerCase() === want : inFlash(t.defaults);
      // a light that never saved settings proves no layout: only its own model, or the firmware's own defaults
      if (neverSaved ? !(t.model === model || defaultsMatch) : !fit.has(`${rel.ref} ${t.model}`)) continue;
      // nor does a map that doesn't find the settings the light did save
      if (savedElsewhere(maps, r, b)) continue;
      const own = t.model === model;
      const dist = date ? Math.abs(Date.parse(rel.date) - Date.parse(date)) / 864e5 : 0;
      out.push({ build: b, defaultsMatch,
        label: `${relShort(rel)} · ${t.model} ${t.name}${defaultsMatch ? ' (the defaults in this light\'s firmware)' : own ? '' : ' (same layout)'}`,
        rank: [defaultsMatch ? 0 : 1, own && date && rel.date >= date ? 0 : 1, rel.date === date ? 0 : 1, own ? 0 : 1, dist] });
    }
  }
  out.sort((a, b) => { for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i]; return 0; });
  return out.map(({ rank: _rank, ...c }) => c);
}

export function identify(maps: MapFile, r: LightRead): Identified {
  const model = r.model;
  if (!model || !maps.releases.some((x) => x.targets.some((t) => t.model === model))) {
    return { release: null, build: null, exact: false, layoutAgrees: null,
             note: model ? `Model ${model} is not in the editor's maps.` : 'The light did not report a model number Reforge knows.' };
  }
  // official releases first, then unreleased, then forks (maps.releases is already in that order).
  // A fork build without release tags reports 0.<commit> in place of a date: it is that fork's.
  const commit = commitOf(r.build);
  const rel = (commit
    // the fork release whose layout is the one the widget matched (forks keep older layouts too)
    ? maps.releases.find((x) => x.unofficial && layoutOf(maps, x, model, r) === true)
      ?? maps.releases.find((x) => x.unofficial && x.targets.some((t) => t.model === model))
    : maps.releases.find((x) => x.date === r.build && x.targets.some((t) => t.model === model))
      // A fork built in a checkout with ToyKeeper's tags reports the nearest tag's date
      // (Loneoceans: 2023-12-03+N), which no release with its model has: a fork release
      // whose layout and EEPROM fit the light exactly is the one.
      ?? maps.releases.find((x) => x.unofficial && forkFits(maps, x, model, r))) ?? null;
  if (!rel) {
    const near = commit ? null : nearestRelease(maps, model, r);
    return { release: null, build: null, exact: false, layoutAgrees: null,
             note: commit ? `No unofficial release with model ${model} for build commit ${commit}; choose the release in the next step.`
               : near ? `No release from ${r.build} for model ${model}; the build is closest to ${relShort(near)}, which is preselected in the next step.`
               : olderThanMaps(maps, r) ? `This light's firmware (${r.build}) is older than the oldest release Reforge knows, and keeps its settings in another layout.`
               : `No release from ${r.build ?? 'an unknown date'} for model ${model}; choose the release in the next step.`,
             preset: { model, ref: near?.ref ?? '', into: '', target: '' } };
  }
  const b = makeBuild(maps, rel, rel.targets.find((t) => t.model === model)!);
  const agrees = r.layout ? layoutAgrees(b, r.layout) : null;
  const neverSaved = r.eeprom[b.base - 1] !== 0xa5;
  const c = candidatesFor(maps, r.eeprom, countInvalid)
    .find((x) => x.release.ref === rel.ref && x.target.model === model);
  const fits = neverSaved || (!!c && c.exact && c.invalid === 0);
  // the build is named by the light itself and the flasher's layout agrees: values out of range are stray bytes
  const bad = !fits && !neverSaved && !!c && c.exact && agrees === true ? badValues(b, r.eeprom) : [];
  const stray = bad.length > 0 && bad.length <= MAX_BAD_VALUES;
  // a fork commit the widget doesn't recognize is newer than the maps: its layout is a guess,
  // which only a saved EEPROM that fits the map can confirm
  const guess = !!commit && !r.layout && neverSaved;
  const exact = fits && agrees !== false && !guess;
  const preset = { model, ref: rel.ref, into: rel.ref, target: '' };
  const note = guess
    ? `The flasher doesn't recognize this ${forkName(rel)} build (commit ${commit}), which is likely newer than the editor's maps, and the light has never saved settings that could confirm the layout. The ${relShort(rel)} map is a best guess; check the release in the next step.`
    : agrees === false
    ? `The flasher's layout for this build differs from the ${relShort(rel)} map; check the release in the next step.`
    : stray ? `Matches the ${relShort(rel)} map for model ${model}, but a saved value is out of range: ${badText(bad)}. `
      + `The flasher won't write settings to this light while it is: a factory reset of the light clears it, `
      + `or Automatic Firmware Update resets it to its default.`
    : !fits ? `The EEPROM doesn't fit the ${relShort(rel)} map cleanly; check the release in the next step.`
    : neverSaved ? `The light has never saved its settings, so it runs on the ${relShort(rel)} defaults.`
    : `Matches the ${relShort(rel)} map for model ${model}.`;
  return { release: rel, build: b, exact, neverSaved, layoutAgrees: agrees, note, preset, ...(stray ? { bad } : {}) };
}

/**
 * Build dates to pass as write()'s madeFor, best first. The widget only knows
 * the releases in its own catalog, but it accepts an image made for another
 * release with the same layout and meanings, so after the build's own date
 * come the dates of releases whose build for this light is identical.
 */
export function madeForDates(maps: MapFile, b: Build): string[] {
  const sig = meaningSignature(b);
  const out = [b.release.date];
  for (const r of maps.releases) {
    if (r.unreleased || r.unofficial || out.includes(r.date)) continue;
    const t = r.targets.find((x) => x.model === b.target.model);
    if (t && meaningSignature(makeBuild(maps, r, t)) === sig) out.push(r.date);
  }
  return out;
}

/** The parts of write()'s result we show. */
export interface WriteResult {
  changes: { label: string; from: string; to: string }[];
}

/** The parts of writeEeprom()'s result we show. */
export interface EepromWriteResult extends WriteResult {
  bytes: { offset: number; old: number; new: number }[];  // the bytes written
  layoutChecked: boolean;      // the flasher checked the image against its own layout (changes by meaning)
  versionCheck: 'match' | 'differs' | 'missing';
  layoutWarnings: string[];    // advise mode: what the flasher could not check
}

let loading: Promise<void> | null = null;

/** Load the bundled widget once, on first use (src/vendor/anduril-light, built from the fork). */
export function loadWidget(): Promise<void> {
  loading ??= import('@anduril-light')
    .then(() => customElements.whenDefined('anduril-light'))
    .then(() => undefined)
    .catch((e) => { loading = null; throw e; });
  return loading;
}

/**
 * The settings a light that never saved runs on: the defaults the widget found in its flash when
 * they fit build `b` (an older build of a fork can differ from the map's), else the map's.
 */
export function lightDefaults(b: Build, r: LightRead): Settings {
  const hex = r.layout?.defaults;
  if (!hex || hex.length !== 2 * b.configSize || !layoutAgrees(b, r.layout!)) return defaultSettings(b);
  const cfg = new Uint8Array(hex.match(/../g)!.map((x) => parseInt(x, 16)));
  return decodeConfig(b, cfg);
}

/** One setting the write changes on the light, as people read it. */
export interface PlannedChange { label: string; from: string; to: string }

/** What Write To Light sends to the widget's writeEeprom(), or why the editor won't. */
/** custom-length bytes past the map: [from, to), how many differ from the light, or dropped after a conversion */
export interface LightCustom { from: number; to: number; changed: number; dropped: boolean }

export type LightWritePlan =
  | { ok: false; reason: string; report?: string }   // report: a link to tell the editor's author
  | {
      ok: true;
      build: Build;                     // the map of the firmware the light runs
      settings: Settings;               // the settings to write, in that map
      convertedFrom: Build | null;      // the file's build, when its settings were carried over
      lost: string[];                   // settings that could not be carried over (kept as on the light)
      kept: string[];                   // keys kept as the light has them on request (opts.keep), where they differed
      custom: LightCustom | null;       // custom-length bytes past the map (opts.custom)
      layoutMode: 'enforce' | 'advise'; // enforce: the widget knows this firmware's settings
      madeFor: { model: string; build: string };
      eeprom: string;                   // Intel HEX of the marker and the settings block only
      changes: PlannedChange[];         // against the light's current settings
      note: string;                     // the changes as text for the widget's confirmation
      problems: string[];               // the editor's own checks of the image, empty when it passes
    };

/** Intel HEX of bytes [from, to) of an image: the widget leaves every other byte as it is on the light. */
export function segmentHex(img: Uint8Array, from: number, to: number, rec = 32): string {
  const h = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
  const out: string[] = [];
  for (let a = from; a < to; a += rec) {
    const chunk = img.subarray(a, Math.min(a + rec, to));
    const bytes = [chunk.length, (a >> 8) & 0xff, a & 0xff, 0, ...chunk];
    const sum = bytes.reduce((x, y) => (x + y) & 0xff, 0);
    out.push(':' + bytes.map(h).join('') + h((-sum) & 0xff));
  }
  return out.concat(':00000001FF').join('\n') + '\n';
}

/** The settings a light holds now in build `b` (its defaults when it never saved). */
function lightSettings(b: Build, r: LightRead): Settings {
  return r.eeprom[b.base - 1] === 0xa5 ? decodeConfig(b, configFromImage(b, r.eeprom)) : lightDefaults(b, r);
}

/** A new issue on the editor's repo about a build it doesn't know, with the light's version filled in. */
export function reportUrl(r: LightRead): string {
  const version = `${r.model}.${r.build}`;
  const body = `The flasher widget didn't recognize this build, and the editor has no map it can confirm.\n\n`
    + `- Model: ${r.model}${r.name ? ` (${r.name})` : ''}\n- Version string: ${version}\n- MCU: ${r.mcu}\n\n(Reported from Write To Light.)`;
  return 'https://github.com/kotaraka/anduril-eeprom-editor/issues/new?title='
    + encodeURIComponent(`Unknown build: ${r.model} ${buildText(r.build)}`) + '&body=' + encodeURIComponent(body);
}

/** Which map describes the firmware the light runs, for a file made with build `b`. */
function lightBuild(maps: MapFile, b: Build, r: LightRead): Build | { reason: string; report?: string } {
  const model = r.model!;
  const of = (rel: Release) => makeBuild(maps, rel, rel.targets.find((t) => t.model === model)!);
  if (r.layout) {
    // the widget knows the light's settings: a map has to agree with them field by field.
    // The light's own release comes first: another release with the same bytes can mean other
    // things by them (r2026-12-11 renumbered the aux colours without moving anything).
    const id = identify(maps, r);
    if (id.release && layoutAgrees(of(id.release), r.layout)) return of(id.release);
    if (layoutAgrees(b, r.layout)) return b;
    const any = maps.releases.find((rel) => rel.targets.some((t) => t.model === model) && layoutAgrees(of(rel), r.layout!));
    return any ? of(any) : { reason: `The flasher's settings layout for this light's firmware (${model} ${buildText(r.build)}) differs from every map in the editor.`, report: reportUrl(r) };
  }
  // the widget doesn't know this firmware: the editor's map for it has to come from its version
  const id = identify(maps, r);
  const commit = commitOf(r.build);
  if (id.release && commit && !id.exact) {
    // a fork commit newer than the maps: only a saved EEPROM that fits the map confirms its layout
    return { reason: `The flasher doesn't recognize this ${forkName(id.release)} build (${model} commit ${commit}), which is newer than the editor's maps, `
      + `and the light's memory can't confirm which settings layout it uses. The maps are updated daily, so try again in a day or two, `
      + `or save the file and write it with avrdude.`, report: reportUrl(r) };
  }
  if (id.release) return of(id.release);
  // or the file's own build, when the light's EEPROM is laid out exactly like it
  const c = candidatesFor(maps, r.eeprom, countInvalid).find((x) => x.release.ref === b.release.ref && x.target.model === model);
  if (r.eeprom[b.base - 1] === 0xa5 && c && c.exact && c.invalid === 0) return b;
  if (olderThanMaps(maps, r))
    return { reason: `This light's firmware (${model} ${buildText(r.build)}) is older than the oldest release Reforge knows, and keeps its settings in another layout, so they can't be written. `
      + `Automatic Firmware Update can bring the light to the newest firmware first, with that firmware's default settings.` };
  return { reason: `Neither the flasher nor the editor knows the settings of this light's firmware (${model} ${buildText(r.build)}). Save the file and write it with avrdude instead.`, report: reportUrl(r) };
}

/**
 * Plan a write of settings `s` (made with build `b`) to the light `r` that read() returned. The image is made
 * for the firmware the light runs: same model, its own version string (writeEeprom's strict version check),
 * and the editor's map of that firmware. Settings from a file of another release are carried over by meaning.
 */
export function planLightWrite(maps: MapFile, b: Build, s: Settings, r: LightRead,
                               opts: { keep?: Iterable<string>; custom?: { bytes: Uint8Array; from: number; to: number } | null } = {}): LightWritePlan {
  if (!r.model) return { ok: false, reason: 'The light reports no model number, so the editor cannot tell which firmware it runs.' };
  if (r.model !== b.target.model) {
    return { ok: false, reason: `The light is model ${r.model}; these settings are for ${b.target.model} ${b.target.name}.` };
  }
  if (!r.build) return { ok: false, reason: 'The light reports no firmware version, so the image cannot be made for it.' };
  const t = lightBuild(maps, b, r);
  if ('reason' in t) return { ok: false, ...t };

  const now = lightSettings(t, r);
  let settings = s, convertedFrom: Build | null = null, lost: string[] = [];
  if (t.target.layout !== b.target.layout || t.base !== b.base || meaningSignature(t) !== meaningSignature(b)) {
    // another layout, or the same bytes meaning other things (r2026-12-11 renumbered the aux colours):
    // carry the settings over by meaning; what doesn't fit stays as the light has it
    const res = fromSemantic(t, toSemantic(b, s), now, b);
    settings = res.settings;
    convertedFrom = b;
    // what stays as the light has it (opts.keep, e.g. its calibration) isn't lost on the way
    const keep = new Set(opts.keep ?? []);
    lost = res.losses.filter((x) => !keep.has(x.key)).map((x) => `${metaFor(x.key).label}: ${x.message}`);
  }
  // settings that stay as the light has them, e.g. its own calibration when the settings come from another light
  const kept: string[] = [];
  for (const k of opts.keep ?? []) {
    if (!t.byKey.has(k) || JSON.stringify(settings[k]) === JSON.stringify(now[k])) continue;
    settings = { ...settings, [k]: now[k] };
    kept.push(k);
  }
  const img = imageFromSettings(t, settings, r.eeprom);
  // "Allow custom length": bytes past the map, written as they are, only to the same layout (after a conversion
  // they would land on other meanings, so they are left out)
  let segEnd = t.base + t.configSize, custom: LightCustom | null = null;
  const c = opts.custom;
  if (c && c.to > c.from) {
    if (convertedFrom || t.base !== b.base || c.to > r.eeprom.length) custom = { from: c.from, to: c.to, changed: 0, dropped: true };
    else {
      let changed = 0;
      for (let a = c.from; a < c.to; a++) { if (r.eeprom[a] !== c.bytes[a]) changed++; img[a] = c.bytes[a]; }
      segEnd = c.to;
      custom = { from: c.from, to: c.to, changed, dropped: false };
    }
  }
  const problems = [
    ...(img[t.base - 1] === 0xa5 ? [] : ['the marker byte is not 0xA5']),
    ...validate(t, settings).map((x) => `${metaFor(x.key).label}: ${x.message}`),
  ];
  const changes: PlannedChange[] = [];
  for (const it of presetItems(t)) {
    const from = describeItem(t, it, now), to = describeItem(t, it, settings);
    if (from !== to) changes.push({ label: it.label, from, to });
  }
  const neverSaved = r.eeprom[t.base - 1] !== 0xa5;
  const note = changeNote(neverSaved ? 'The light has never saved its settings; this adds the 0xA5 marker. ' : '',
    changes.map((c) => `${c.label}: ${c.from} → ${c.to}`));
  return {
    ok: true, build: t, settings, convertedFrom, lost, kept, custom,
    // the flasher refuses bytes outside the settings it knows unless asked to advise (it then lists them for confirmation)
    layoutMode: r.layout && !custom?.changed ? 'enforce' : 'advise',
    madeFor: { model: r.model, build: r.build },
    eeprom: segmentHex(img, t.base - 1, segEnd),
    changes, note, problems,
  };
}

/** The flasher widget refuses a write whose note is longer (`NOTE_MAX` in its session.ts). */
export const NOTE_MAX = 500;

/**
 * The changes as one note for the widget's confirmation, at most NOTE_MAX characters: as many whole changes as fit,
 * then "and N more (M changes in all)". Before 2.2.7 the cut could end a few characters over the limit, and the widget
 * refused the write ("the note must be text of at most 500 characters").
 */
export function changeNote(prefix: string, items: string[], max = NOTE_MAX): string {
  if (!items.length) return (prefix + 'No settings change.').slice(0, max);
  const all = prefix + items.join('; ');
  if (all.length <= max) return all;
  let shown = 0, text = prefix;
  const tail = (n: number) => `; and ${items.length - n} more (${items.length} changes in all).`;
  while (shown < items.length) {
    const next = text + (shown ? '; ' : '') + items[shown];
    if (next.length + tail(shown + 1).length > max) break;
    text = next; shown++;
  }
  const out = shown ? text + tail(shown) : `${prefix}${items.length} changes.`;
  return out.length <= max ? out : out.slice(0, max - 1) + '…';
}
