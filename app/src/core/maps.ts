// EEPROM maps: per release and per light, generated from the firmware source.

export type LayoutRow = [string, number, number, number, number[], number];

export interface Traits {
  enums: Record<string, [string, number][]>;
  channel_flags: number[] | null;
  police?: string[] | null;   // police color strobe: two channel modes fixed in the firmware
  features: string[];
  values: Record<string, number>;
}

export interface Target {
  model: string;
  name: string;
  mcu: string;
  layout: string;
  traits: string;
  defaults: string;
  wl: number;
  eepStart: number;
  eepromSize: number;
}

export interface Release {
  ref: string;
  date: string;
  commit: string | null;
  unreleased: boolean;
  targets: Target[];
  // unofficial forks (listed after the official releases)
  unofficial?: boolean;
  label?: string;        // "Loneoceans (unofficial, latest)"
  short?: string;        // "Loneoceans"
  repo?: string | null;
}

export interface MapFile {
  format: number;
  releases: Release[];
  layouts: Record<string, LayoutRow[]>;
  traits: Record<string, Traits>;
}

export interface Field {
  raw: string;       // name in this release's source
  key: string;       // canonical name used across releases
  offset: number;    // offset inside Config (EEPROM address = base + offset)
  size: number;
  esize: number;     // element size for arrays, 0 for scalars
  count: number;     // number of elements (1 for scalars)
  signed: boolean;
}

export interface Build {
  release: Release;
  target: Target;
  layoutKey: string;
  fields: Field[];
  byKey: Map<string, Field>;
  traits: Traits;
  configSize: number;
  defaults: Uint8Array;
  base: number;      // address of first Config byte (marker is at base - 1)
}

// fields that were renamed between releases
export const ALIASES: Record<string, string> = {
  rgb_led_off_mode: 'auxrgb_off_mode',
  rgb_led_lockout_mode: 'auxrgb_lockout_mode',
  button_led_low_ramp_level: 'aux_low_ramp_level',
  button_led_high_ramp_level: 'aux_high_ramp_level',
};

export const EEP_MARKER = 0xa5;

export function fromHexString(s: string): Uint8Array {
  const b = new Uint8Array(s.length / 2);
  for (let i = 0; i < b.length; i++) b[i] = parseInt(s.substr(i * 2, 2), 16);
  return b;
}

export function makeBuild(maps: MapFile, release: Release, target: Target): Build {
  const rows = maps.layouts[target.layout];
  const fields: Field[] = rows.map(([raw, offset, size, esize, dims, signed]) => ({
    raw,
    key: ALIASES[raw] ?? raw,
    offset,
    size,
    esize,
    count: esize ? dims.reduce((a, b) => a * b, 1) : 1,
    signed: !!signed,
  }));
  const defaults = fromHexString(target.defaults);
  return {
    release,
    target,
    layoutKey: target.layout,
    fields,
    byKey: new Map(fields.map((f) => [f.key, f])),
    traits: maps.traits[target.traits],
    configSize: defaults.length,
    defaults,
    base: target.eepStart + 1,
  };
}

export function findBuild(maps: MapFile, ref: string, model: string): Build | null {
  const r = maps.releases.find((x) => x.ref === ref);
  const t = r?.targets.find((x) => x.model === model || x.name === model);
  return r && t ? makeBuild(maps, r, t) : null;
}

// ---- reading and writing values ----

export type Value = number | number[];
export type Settings = Record<string, Value>;

function readInt(b: Uint8Array, at: number, size: number, signed: boolean) {
  let v = 0;
  for (let i = size - 1; i >= 0; i--) v = (v << 8) | b[at + i];
  if (signed && v & (1 << (size * 8 - 1))) v -= 1 << (size * 8);
  return v;
}

function writeInt(b: Uint8Array, at: number, size: number, v: number) {
  for (let i = 0; i < size; i++) {
    b[at + i] = v & 0xff;
    v >>= 8;
  }
}

export function decodeConfig(build: Build, cfg: Uint8Array): Settings {
  const out: Settings = {};
  for (const f of build.fields) {
    if (f.esize) {
      const arr: number[] = [];
      for (let i = 0; i < f.count; i++)
        arr.push(readInt(cfg, f.offset + i * f.esize, f.esize, f.signed));
      out[f.key] = arr;
    } else {
      out[f.key] = readInt(cfg, f.offset, f.size, f.signed);
    }
  }
  return out;
}

export function encodeConfig(build: Build, s: Settings, into?: Uint8Array): Uint8Array {
  const cfg = into ?? build.defaults.slice();
  for (const f of build.fields) {
    const v = s[f.key];
    if (v === undefined) continue;
    if (f.esize) {
      const arr = v as number[];
      for (let i = 0; i < f.count; i++)
        writeInt(cfg, f.offset + i * f.esize, f.esize, arr[i] ?? 0);
    } else {
      writeInt(cfg, f.offset, f.size, v as number);
    }
  }
  return cfg;
}

export function defaultSettings(build: Build): Settings {
  return decodeConfig(build, build.defaults);
}

/** Pull the Config bytes out of a full EEPROM image. */
export function configFromImage(build: Build, img: Uint8Array): Uint8Array {
  return img.slice(build.base, build.base + build.configSize);
}

/** Build a full EEPROM image.  `prev` keeps bytes outside Config (e.g. wear-levelling). */
export function imageFromSettings(build: Build, s: Settings, prev?: Uint8Array): Uint8Array {
  const size = build.target.eepromSize;
  const img = new Uint8Array(size).fill(0xff);
  if (prev) img.set(prev.subarray(0, Math.min(size, prev.length)));
  img[build.base - 1] = EEP_MARKER;
  // fields missing from `s` keep their defaults
  img.set(encodeConfig(build, s, build.defaults.slice()), build.base);
  return img;
}

/** Memorized level from the wear-levelled area, if this build uses one. */
export function readWearLevel(build: Build, img: Uint8Array): number | null {
  if (!build.target.wl) return null;
  const half = build.target.eepromSize / 2;
  for (let a = 0; a < half - 2; a += 2) if (img[a] === EEP_MARKER) return img[a + 1];
  return null;
}

// ---- recognising a dump ----

export interface Candidate {
  release: Release;
  target: Target;
  layoutKey: string;
  exact: boolean;      // the byte after Config is unused (0xFF)
  invalid: number;     // fields out of range
  changed: number;     // fields different from defaults
  sizeDiff: number;    // layout size minus the bytes the file seems to use (0 = same)
}

export function candidatesFor(
  maps: MapFile,
  img: Uint8Array,
  validate: (b: Build, s: Settings) => number,
): Candidate[] {
  const out: Candidate[] = [];
  let used = img.length;
  while (used > 0 && img[used - 1] === 0xff) used--;
  for (const r of maps.releases) {
    for (const t of r.targets) {
      if (img[t.eepStart] !== EEP_MARKER) continue;
      const b = makeBuild(maps, r, t);
      if (b.base + b.configSize > img.length) continue;
      const cfg = configFromImage(b, img);
      const after = img[b.base + b.configSize];
      const exact = after === undefined || after === 0xff;
      const s = decodeConfig(b, cfg);
      const d = defaultSettings(b);
      let changed = 0;
      for (const k of Object.keys(s))
        if (JSON.stringify(s[k]) !== JSON.stringify(d[k])) changed++;
      out.push({ release: r, target: t, layoutKey: t.layout, exact,
                 invalid: validate(b, s), changed, sizeDiff: b.configSize - (used - b.base) });
    }
  }
  out.sort((a, b) =>
    Number(b.exact) - Number(a.exact) || a.invalid - b.invalid ||
    a.changed - b.changed || b.release.date.localeCompare(a.release.date));
  return out;
}

export interface CompatGroup {
  releases: Release[];   // newest first
  build: Build;          // build from the newest release in the group
  fits: boolean;         // this dump fits the group's layout with all values in range
}

/**
 * Releases grouped by identical layout and meaning for one light.  A dump
 * is compatible with every release in a group it fits.
 */
export function compatGroups(
  maps: MapFile, model: string, signature: (b: Build) => string,
  fits: (b: Build) => boolean,
): CompatGroup[] {
  const groups = new Map<string, CompatGroup>();
  for (const r of maps.releases) {
    const t = r.targets.find((x) => x.model === model);
    if (!t) continue;
    const b = makeBuild(maps, r, t);
    // a fork is always its own group, even when it matches an official release
    const k = (r.unofficial ? r.ref + ':' : '') + signature(b);
    const g = groups.get(k);
    if (g) g.releases.push(r);
    else groups.set(k, { releases: [r], build: b, fits: fits(b) });
  }
  return [...groups.values()];
}

export const releaseName = (r: Release) =>
  r.unofficial ? r.label ?? r.ref : r.unreleased ? `trunk ${r.commit ?? ''}`.trim() : r.ref;

/** short name for running text: "r2026-12-11", "trunk" or "Loneoceans" */
export const relShort = (r: Release) => (r.unofficial ? r.short ?? r.ref : r.unreleased ? 'trunk' : r.ref);

/** official releases only, newest first */
export const officialReleases = (maps: MapFile) => maps.releases.filter((r) => !r.unofficial);

/** "r2023-12-03 → r2025-04-29 (4 releases)" when consecutive, else a list */
export function describeReleases(rs: Release[], all: Release[]): string {
  if (rs.length === 1) return releaseName(rs[0]);
  const idx = rs.map((r) => all.indexOf(r)).sort((a, b) => a - b);
  const consecutive = idx.every((x, i) => i === 0 || x === idx[i - 1] + 1);
  const sorted = [...rs].sort((a, b) => a.date.localeCompare(b.date));
  return consecutive
    ? `${releaseName(sorted[0])} → ${releaseName(sorted[sorted.length - 1])} (${rs.length} releases)`
    : sorted.map(releaseName).join(', ');
}
