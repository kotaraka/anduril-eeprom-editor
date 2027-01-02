// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Auto Preset (2.13.0): a preset that Automatic Firmware Update puts on every light it updates, on top of the settings
 * carried over. The checkbox is kept in localStorage.
 *
 * The preset is read from its file again on every visit to the screen and for every light: the browser keeps a handle to
 * the file (handle-store.ts). A file that can't be read is never replaced by an older copy. Only where a page can't keep a
 * handle (phones) is the preset a copy, in localStorage; saving a preset of that name in the editor updates it.
 *
 * Calibration in the preset is ignored: it belongs to one driver, and this would put it on every light.
 */
import { defaultSettings, imageFromSettings, type Build, type Settings } from './maps';
import { RAMP_GROUPS, metaFor, validate } from './catalog';
import { segmentHex } from './light';
import { CALIBRATION, ownName, parsePreset, planPreset, presetItems, type PresetFile } from './preset';
import type { UpdatePlan } from './update';
import { PRESET_KEY, askFilePermission, canRemember, filePermission, forgetFile, rememberFile, rememberedFile, type RememberedFile } from './handle-store';

/** copy: selected where the page gets no handle to the file, so this content is all there is. */
export interface AutoPreset { name: string; file: PresetFile; copy?: boolean }
/** What a preset did to a light. all: a template that decides every setting but calibration. */
export interface PresetUse { name: string; changes: number; all: boolean }
export type Planned = Extract<UpdatePlan, { ok: true }>;

const ON_KEY = 'reforge.autoPreset';
const FILE_KEY = 'reforge.autoPresetFile';
// this visit's values, for a browser that doesn't let the page store anything
let on: boolean | undefined;
let chosen: AutoPreset | null | undefined;
let handle: RememberedFile | null = null;

export function loadAutoPresetOn(): boolean {
  if (on === undefined) try { on = localStorage.getItem(ON_KEY) === '1'; } catch { on = false; }
  return on;
}
export function saveAutoPresetOn(v: boolean) {
  on = v;
  try { localStorage.setItem(ON_KEY, v ? '1' : '0'); } catch { /* this visit only */ }
}
/** The selected preset as it was last read: what the button shows until reloadAutoPreset() has read the file. */
export function loadAutoPreset(): AutoPreset | null {
  if (chosen === undefined) {
    chosen = null;
    try {
      const v = JSON.parse(localStorage.getItem(FILE_KEY) ?? 'null') as { name?: unknown; file?: unknown; copy?: unknown } | null;
      if (v && typeof v.name === 'string')
        chosen = { name: v.name, file: parsePreset(JSON.stringify(v.file)), ...(v.copy || !canRemember() ? { copy: true } : {}) };
    } catch { /* none, or not readable any more */ }
  }
  return chosen;
}
function keep(p: AutoPreset) {
  chosen = p;
  try { localStorage.setItem(FILE_KEY, JSON.stringify(p)); } catch { /* this visit only */ }
}
/** A preset file was selected, with the browser's handle to it where there is one. Throws when it isn't a preset. */
export function selectAutoPreset(name: string, text: string, h: RememberedFile | null): AutoPreset {
  const p: AutoPreset = { name, file: parsePreset(text), ...(h && canRemember() ? {} : { copy: true }) };
  handle = h;
  void (h ? rememberFile(h, PRESET_KEY) : forgetFile(PRESET_KEY));
  keep(p);
  return p;
}
/** A preset was saved in the editor: where the selected one is only a copy, the copy follows a file of the same name. */
export function presetSaved(name: string, file: PresetFile) {
  const p = loadAutoPreset();
  if (p?.copy && ownName(p.name) === ownName(name)) keep({ name, file, copy: true });
}

/** ask: needs the user's permission again. again: has to be selected once more. */
export type PresetRead = { ok: true; preset: AutoPreset | null } | { ok: false; why: 'ask' | 'again'; message: string };

/**
 * Read the selected preset from its file. `ask`: the browser may ask for permission now (needs a click).
 * Never answers with older content: when the file can't be read, it says why.
 */
export async function reloadAutoPreset(ask: boolean): Promise<PresetRead> {
  const p = loadAutoPreset();
  if (!p || p.copy) return { ok: true, preset: p };
  const h = handle ??= await rememberedFile(PRESET_KEY);
  if (!h) return { ok: false, why: 'again', message: `Select ${p.name} again, so that Reforge can read it from the file.` };
  if (await filePermission(h, 'read') !== 'granted' && !(ask && await askFilePermission(h, 'read')))
    return { ok: false, why: 'ask', message: `The browser needs your permission to read ${p.name} again.` };
  for (let i = 0; ; i++) {
    try {
      const f = await h.getFile();
      const x: AutoPreset = { name: f.name, file: parsePreset(await f.text()) };
      keep(x);
      return { ok: true, preset: x };
    } catch (e) {
      const name = (e as Error).name;
      if (name === 'NotReadableError' && i < 1) continue;      // it was being saved just then
      return { ok: false, why: 'again', message: name === 'NotFoundError' ? `${p.name} is no longer where it was (moved, renamed or deleted). Select it again.`
        : `${p.name} can't be used: ${(e as Error).message}` };
    }
  }
}

/** The calibration settings a preset holds, which Auto Preset leaves out. */
export const presetCalibration = (f: PresetFile): string[] => f.items.filter((x) => CALIBRATION.has(x.id)).map((x) => metaFor(x.id).label);

export type AutoResult = { ok: true; settings: Settings; use: PresetUse; covered: Set<string> } | { ok: false; reason: string };

/**
 * Put the preset on settings `s` of build `b`. What the build doesn't have is dropped without a word. Not applied at all
 * when the result fails the build's checks (e.g. a floor above the light's own ceiling).
 * covered: the settings the preset decided completely, so how they were carried over doesn't matter any more.
 */
export function applyAutoPreset(b: Build, s: Settings, p: AutoPreset): AutoResult {
  const plan = planPreset(b, s, { ...p.file, items: p.file.items.filter((x) => !CALIBRATION.has(x.id)) });
  const problems = validate(b, plan.next);
  if (problems.length) {
    // the likely one, a floor above the light's own ceiling (or the other way round), with its ramp and levels
    const fl = plan.next.ramp_floors as number[] | undefined, ce = plan.next.ramp_ceils as number[] | undefined;
    const ramps = Object.values(RAMP_GROUPS).flatMap((g) => fl && ce && fl[g.idx] > ce[g.idx]
      ? [`${g.label} floor ${fl[g.idx]} would be above its ceiling ${ce[g.idx]}`] : []);
    const rest = problems.filter((x) => x.message !== 'floor above ceiling').map((x) => `${metaFor(x.key).label}: ${x.message}`);
    return { ok: false, reason: [...ramps, ...rest].join('; ') };
  }
  const done = new Set(plan.rows.filter((r) => r.def || r.status === 'same' || r.status === 'change').map((r) => r.item.id));
  const items = presetItems(b);
  const covered = new Set(items.map((i) => i.key).filter((k) => items.every((i) => i.key !== k || done.has(i.id))));
  return { ok: true, settings: plan.next, covered, use: { name: p.name, changes: plan.changes, all: p.file.defaults === 'all' } };
}

/** The settings block of `b` as Intel HEX, marker included: flash()'s eeprom.bytes. */
export const settingsHex = (b: Build, s: Settings) => segmentHex(imageFromSettings(b, s), b.base - 1, b.base + b.configSize);

/** An update plan with the preset on top: its settings are written instead, in the same flash. */
export function withAutoPreset(plan: Planned, p: AutoPreset): Planned {
  const x = applyAutoPreset(plan.to, plan.settings, p);
  if (!x.ok) return { ...plan, presetErr: x.reason };
  const has = new Set(plan.to.fields.map((f) => f.key));
  // a template replaces the light's settings anyway: one the release doesn't have is no loss either
  const moot = (key: string) => x.covered.has(key) || (x.use.all && !CALIBRATION.has(key) && !has.has(key));
  return {
    ...plan, settings: x.settings, eeprom: settingsHex(plan.to, x.settings), preset: x.use,
    losses: plan.losses.filter((l) => !moot(l.key)),
    repaired: plan.repaired.filter((v) => !moot(v.key)),
    fresh: Object.fromEntries(Object.entries(plan.fresh).filter(([k]) => !moot(k))),
  };
}

/** The new firmware's defaults with the preset on top, for a light whose own settings can't be carried over. */
export const presetOnDefaults = (to: Build, p: AutoPreset) => applyAutoPreset(to, defaultSettings(to), p);

/** "Preset aux.prst applied: 12 changes." */
export const presetText = (x: PresetUse) => `Preset ${x.name} applied: ${x.changes ? `${x.changes} change${x.changes === 1 ? '' : 's'}` : 'no changes needed'}.`;
