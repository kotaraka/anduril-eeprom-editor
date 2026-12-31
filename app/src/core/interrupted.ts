// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Automatic Firmware Update: updates that failed part-way, remembered so the next update of the same
 * light can finish them. The widget's own retry lives in memory and is dropped by any other operation
 * (a new read, Stop, a page reload); a light whose new firmware was flashed but whose settings were not
 * written would then read as "up to date" and keep the firmware's defaults.
 *
 * Kept in localStorage: the light (serial, else model and MCU), the target, and the settings that were
 * to be written.
 */
import { findBuild, type Build, type MapFile, type Settings } from './maps';
import type { PresetUse } from './auto-preset';
import { commitOf, lightSerial, type LightRead } from './light';
import { lightBuild, loBuild, type LoFirmware } from './update';

export interface Interrupted {
  serial: string | null;   // null for lights read over ISP: matched by model and MCU
  model: string;
  mcu: string | null;
  name: string;
  from: string;            // what the light ran before, for the log ("r2023-12-03")
  fromRef?: string;        // that release in the maps
  to: string;              // where it was going, for the log ("r2026-12-11", "Loneoceans 2026-02-18")
  toRef: string;           // the target release in the maps
  toModel?: string;        // the target's model, when the light was flashed as its partner model (PARTNER_MODELS)
  lo?: LoFirmware;         // the target, when it was Loneoceans' published firmware
  settings: Settings;      // the settings carried over, in the target's map
  preset?: PresetUse;      // Auto Preset had put this preset on them
  at: string;              // when it failed (ISO time)
}

const KEY = 'reforge.interruptedUpdates';
const MAX = 20;

export function loadInterrupted(): Interrupted[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; }
  catch { return []; }
}
function save(list: Interrupted[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX))); } catch { /* memory only */ }
}

const sameLight = (x: Interrupted, serial: string | null, model: string | null, mcu: string | null) =>
  serial ? x.serial === serial : !x.serial && (x.model === model || x.toModel === model) && x.mcu === mcu;

/** The interrupted update of this light, if any (the newest one, for a light without a serial). */
export function interruptedFor(list: Interrupted[], r: LightRead): Interrupted | null {
  const serial = lightSerial(r);
  return list.filter((x) => sameLight(x, serial, r.model, r.mcu)).pop() ?? null;
}

/** Remember `x`, replacing an older one for the same light. */
export function rememberInterrupted(list: Interrupted[], x: Interrupted): Interrupted[] {
  const next = [...list.filter((y) => !sameLight(y, x.serial, x.model, x.mcu)), x];
  save(next);
  return next;
}

/** Forget the interrupted update of this light. */
export function forgetInterrupted(list: Interrupted[], r: LightRead): Interrupted[] {
  const serial = lightSerial(r);
  const next = list.filter((y) => !sameLight(y, serial, r.model, r.mcu));
  if (next.length !== list.length) save(next);
  return next;
}

/** The map the settings were carried to. */
export function interruptedTarget(maps: MapFile, x: Interrupted): Build | null {
  return x.lo ? loBuild(maps, x.lo) : findBuild(maps, x.toRef, x.toModel ?? x.model);
}

/** Whether the light still runs the firmware it had before the interrupted update (the flash never happened). */
export function runsOld(maps: MapFile, r: LightRead, x: Interrupted): boolean {
  if (r.model !== x.model || !x.fromRef) return false;
  const lb = lightBuild(maps, r);
  return lb.ok && lb.from.release.ref === x.fromRef && !runsTarget(maps, r, x);
}

/** Whether the light now runs the firmware the interrupted update flashed (so only its settings are missing). */
export function runsTarget(maps: MapFile, r: LightRead, x: Interrupted): boolean {
  if (r.model !== (x.toModel ?? x.model)) return false;
  const lb = lightBuild(maps, r);
  if (!lb.ok) return false;
  if (x.lo) {
    const mine = commitOf(r.build), theirs = commitOf(x.lo.version);
    return !!mine && !!theirs && (mine.startsWith(theirs) || theirs.startsWith(mine));
  }
  return lb.from.release.ref === x.toRef;
}
