// SPDX-License-Identifier: GPL-3.0-or-later
// One-click firmware update: from a light just read, the official release to flash and the light's
// settings carried over to it, ready for the widget's flash() (firmware and settings in one call).

import {
  configFromImage, decodeConfig, defaultSettings, imageFromSettings, makeBuild, relShort,
  type Build, type MapFile, type Settings,
} from './maps';
import { freshSettings, fromSemantic, toSemantic, validate, type Fresh, type Loss } from './catalog';
import { identify, layoutAgrees, segmentHex, type LightRead } from './light';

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
export function updateTarget(maps: MapFile, model: string, fw: FirmwareIndex): Build | null {
  // maps.releases: official newest first, then unreleased (trunk), then forks
  const rel = maps.releases.find((r) => !r.unreleased && !r.unofficial
    && r.targets.some((t) => t.model === model) && fw.has(r.ref, model));
  return rel ? makeBuild(maps, rel, rel.targets.find((t) => t.model === model)!) : null;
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
      source: { build: string; model: string };   // flash()'s source
      eeprom: string;                   // Intel HEX of the marker and the settings block, flash()'s eeprom.bytes
      layoutMode: 'enforce' | 'advise';
    };

/**
 * What a one-click update of light `r` does: the release to flash, and the light's settings carried over
 * to it by meaning (its calibration too: voltage correction keeps its volts, the thermal offset its degrees).
 * A light that never saved settings gets `fallback` when given (its database entry, carried to `to`),
 * else `to`'s defaults.
 */
export function planUpdate(maps: MapFile, r: LightRead, fw: FirmwareIndex,
                           fallback?: { build: Build; settings: Settings }): UpdatePlan {
  const model = r.model;
  if (!model) return { ok: false, reason: 'The light reports no model number, so Reforge cannot tell which firmware it runs.' };
  const id = identify(maps, r);
  if (!id.release || !id.build) return { ok: false, reason: `${id.note} Reforge only updates lights whose firmware it knows.` };
  const from = id.build;
  if (!id.exact) return { ok: false, reason: `${id.note} Reforge only updates a light whose settings it can read for certain; open it with Read from light instead.` };
  if (r.layout && !layoutAgrees(from, r.layout))
    return { ok: false, reason: `The flasher's settings layout for this light (${model} ${r.build}) differs from Reforge's ${relShort(from.release)} map.` };
  const to = updateTarget(maps, model, fw);
  if (!to) return { ok: false, reason: `No official ToyKeeper release in Reforge's catalog has firmware for model ${model}.` };

  const official = !from.release.unofficial && !from.release.unreleased;
  // never downgrade an official release (the catalog's firmware can lag behind the maps)
  if (official && from.release.date > to.release.date)
    return { ok: false, reason: `The light already runs ${relShort(from.release)}, newer than ${relShort(to.release)}, the newest official firmware in Reforge's catalog.` };
  const confirm: string[] = [];
  if (from.release.unofficial)
    confirm.push(`This light runs ${relShort(from.release)} firmware, not ToyKeeper's. The update replaces it with ToyKeeper's ${relShort(to.release)}: `
      + `its settings are carried over, but features only that firmware has go away.`);
  if (from.release.unreleased)
    confirm.push(`This light runs a ToyKeeper development build (${relShort(from.release)}), which can be newer than ${relShort(to.release)}. `
      + `The update replaces it with that official release.`);

  const blank = r.eeprom[from.base - 1] !== 0xa5;
  const src = blank && fallback ? fallback : blank ? null : { build: from, settings: decodeConfig(from, configFromImage(from, r.eeprom)) };
  let settings = defaultSettings(to);
  let losses: Loss[] = [];
  let fresh: Record<string, Fresh> = {};
  if (src) {
    const sem = toSemantic(src.build, src.settings);
    const conv = fromSemantic(to, sem, defaultSettings(to));
    settings = conv.settings;
    losses = conv.losses;
    fresh = freshSettings(src.build, to, sem, losses);
  }
  const problems = validate(to, settings);
  if (problems.length)
    return { ok: false, reason: `The carried-over settings don't pass ${relShort(to.release)}'s checks: ${problems.map((p) => p.message).join('; ')}.` };
  const img = imageFromSettings(to, settings);
  return {
    ok: true, from, to,
    upToDate: from.release.ref === to.release.ref,
    blank, fromFallback: blank && !!fallback, confirm, settings, losses, fresh,
    source: { build: to.release.date, model },
    eeprom: segmentHex(img, to.base - 1, to.base + to.configSize),
    layoutMode: 'enforce',
  };
}
