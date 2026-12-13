// SPDX-License-Identifier: GPL-3.0-or-later
// Reading a light with zeroflow's <anduril-light> widget, and finding the
// map for what it returned.

import {
  ALIASES, candidatesFor, decodeConfig, defaultSettings, makeBuild, type Build, type MapFile, type Release, type Settings,
} from './maps';
import { countInvalid, meaningSignature } from './catalog';

/** The site that serves the catalog for the portable file (which has no site of its own). */
export const SITE_URL = 'https://kotaraka.github.io/anduril-eeprom-editor/';

/** Where the widget's catalog is: next to the page, or on the site for the portable file. */
export function catalogBase(): string {
  return location.protocol === 'file:' ? SITE_URL + 'catalog/' : new URL('catalog/', location.href).href;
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
}

export interface Identified {
  release: Release | null;
  build: Build | null;
  exact: boolean;               // the EEPROM fits this map with nothing out of range
  neverSaved?: boolean;         // no 0xA5 marker: the light runs on the build's defaults
  layoutAgrees: boolean | null; // the flasher's layout for this build matches ours (null: it had none)
  note: string;                 // one line for the user
  preset?: { model: string; ref: string; into: string; target: string };
}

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

/** The light's model in fork release `rel` agrees with the widget's layout and holds its EEPROM exactly. */
function forkFits(maps: MapFile, rel: Release, model: string, r: LightRead): boolean {
  const t = rel.targets.find((x) => x.model === model);
  if (!t || !r.layout || !layoutAgrees(makeBuild(maps, rel, t), r.layout)) return false;
  if (r.eeprom[makeBuild(maps, rel, t).base - 1] !== 0xa5) return true;
  const c = candidatesFor(maps, r.eeprom, countInvalid).find((x) => x.release.ref === rel.ref && x.target.model === model);
  return !!c && c.exact && c.invalid === 0;
}

export function identify(maps: MapFile, r: LightRead): Identified {
  const model = r.model;
  if (!model || !maps.releases.some((x) => x.targets.some((t) => t.model === model))) {
    return { release: null, build: null, exact: false, layoutAgrees: null,
             note: model ? `Model ${model} is not in the editor's maps.` : 'The light did not report a model number.' };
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
    return { release: null, build: null, exact: false, layoutAgrees: null,
             note: commit ? `No unofficial release with model ${model} for build commit ${commit}; choose the release in the next step.`
               : `No release from ${r.build ?? 'an unknown date'} for model ${model}; choose the release in the next step.`,
             preset: { model, ref: '', into: '', target: '' } };
  }
  const b = makeBuild(maps, rel, rel.targets.find((t) => t.model === model)!);
  const agrees = r.layout ? layoutAgrees(b, r.layout) : null;
  const neverSaved = r.eeprom[b.base - 1] !== 0xa5;
  const c = candidatesFor(maps, r.eeprom, countInvalid)
    .find((x) => x.release.ref === rel.ref && x.target.model === model);
  const fits = neverSaved || (!!c && c.exact && c.invalid === 0);
  const exact = fits && agrees !== false;
  const preset = { model, ref: rel.ref, into: rel.ref, target: '' };
  const note = agrees === false
    ? `The flasher's layout for this build differs from the ${rel.ref} map; check the release in the next step.`
    : !fits ? `The EEPROM doesn't fit the ${rel.ref} map cleanly; check the release in the next step.`
    : neverSaved ? `The light has never saved its settings, so it runs on the ${rel.ref} defaults.`
    : `Matches the ${rel.ref} map for model ${model}.`;
  return { release: rel, build: b, exact, neverSaved, layoutAgrees: agrees, note, preset };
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
