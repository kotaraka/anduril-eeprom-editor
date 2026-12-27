// What each Config field means, how to edit it, and how to carry it
// between releases.  Field layouts come from the generated maps; this
// file only describes meaning.

import { relShort, type Build, type Settings, type Value } from './maps';

export type TabId =
  | 'ramp' | 'channels' | 'strobes' | 'battery' | 'thermal' | 'aux' | 'lockout';

export const TABS: { id: TabId; label: string }[] = [
  { id: 'ramp', label: 'Ramp' },
  { id: 'channels', label: 'Channels & Tint' },
  { id: 'aux', label: 'Aux LEDs' },
  { id: 'strobes', label: 'Strobes & Blinkies' },
  { id: 'lockout', label: 'Lockout & Tactical' },
  { id: 'battery', label: 'Battery & Voltage' },
  { id: 'thermal', label: 'Thermal' },
];

export type Kind =
  | 'bool' | 'select' | 'number' | 'level' | 'levels3' | 'steps3'
  | 'optlevel' | 'never' | 'auxrgb' | 'aux1' | 'chanselect' | 'chanmask'
  | 'chanargs' | 'strobechans' | 'strobedelays' | 'tactical' | 'voltcorr'
  | 'aw2016' | 'auxwhileon' | 'tintstyle' | 'temp';

export interface Option { value: number; label: string }

export interface FieldMeta {
  key: string;
  tab: TabId;
  label: string;
  help?: string;
  kind: Kind;
  invert?: boolean;                       // bool stored as "don't ..."
  options?: (b: Build) => Option[];
  min?: (b: Build) => number;
  max?: (b: Build) => number;
  unit?: string;
}

// ---------- per-build vocabularies ----------

export function rampSize(b: Build) {
  return b.traits.values.RAMP_SIZE ?? 150;
}

const PATTERN_LABELS: Record<string, string> = {
  aux_off_e: 'Off',
  aux_low_e: 'Low',
  aux_high_e: 'High',
  aux_aw2016_breathing_e: 'Breathing',
  aux_aw2016_breathing_fast_e: 'Breathing fast',
  aux_aw2016_breathing_heavy_e: 'Breathing heavy',
  aux_blinking_e: 'Blink',
  aux_blinking_2_e: 'Double blink',
  aux_blinking_3_e: 'Single blink',
};

export const PATTERN_HELP: Record<string, string> = {
  aux_off_e: 'Aux dark',
  aux_low_e: 'Steady, dim',
  aux_high_e: 'Steady, bright',
  aux_aw2016_breathing_e: 'Slow fade in and out',
  aux_aw2016_breathing_fast_e: 'Faster fade',
  aux_aw2016_breathing_heavy_e: 'Deep fade',
  aux_blinking_e: 'Bright + dim flicker, ~0.8 Hz',
  aux_blinking_2_e: '2 blinks every 2 s',
  aux_blinking_3_e: '1 blink every 2 s',
};

const COLOR_LABELS: Record<string, string> = {
  aux_rgb_black_e: 'Black',
  aux_rgb_red_e: 'Red',
  aux_rgb_yellow_e: 'Yellow',
  aux_rgb_green_e: 'Green',
  aux_rgb_cyan_e: 'Cyan',
  aux_rgb_blue_e: 'Blue',
  aux_rgb_purple_e: 'Purple',
  aux_rgb_white_e: 'White',
  aux_rgb_disco_e: 'Disco',
  aux_rgb_rainbow_e: 'Rainbow',
  aux_rgb_voltage_e: 'Voltage',
};

export const COLOR_SWATCH: Record<string, string> = {
  aux_rgb_black_e: '#1C1B19',
  aux_rgb_red_e: '#E53935',
  aux_rgb_yellow_e: '#FDD835',
  aux_rgb_green_e: '#43A047',
  aux_rgb_cyan_e: '#26C6DA',
  aux_rgb_blue_e: '#1E63E9',
  aux_rgb_purple_e: '#8E24AA',
  aux_rgb_white_e: '#FFFFFF',
  aux_rgb_disco_e: 'conic-gradient(#E53935, #FDD835, #43A047, #1E63E9, #8E24AA, #E53935)',
  aux_rgb_rainbow_e: 'linear-gradient(90deg, #E53935, #FDD835, #43A047, #26C6DA, #1E63E9, #8E24AA)',
  aux_rgb_voltage_e: 'linear-gradient(90deg, #E53935, #43A047, #1E63E9)',
};

const OLD_COLORS = ['aux_rgb_red_e', 'aux_rgb_yellow_e', 'aux_rgb_green_e',
  'aux_rgb_cyan_e', 'aux_rgb_blue_e', 'aux_rgb_purple_e', 'aux_rgb_white_e',
  'aux_rgb_disco_e', 'aux_rgb_rainbow_e', 'aux_rgb_voltage_e'];

export interface Named { name: string; value: number; label: string }

/** RGB aux colors in this build, by enumerator name. */
export function auxColors(b: Build): Named[] {
  const e = b.traits.enums.aux_colors;
  const list = e
    ? e.filter(([n]) => COLOR_LABELS[n]).map(([n, v]) => ({ name: n, value: v }))
    : OLD_COLORS.map((n, i) => ({ name: n, value: i }));
  return list.map((x) => ({ ...x, label: COLOR_LABELS[x.name] }));
}

/** Aux patterns (off/low/high/blink...) in this build. */
export function auxPatterns(b: Build): Named[] {
  const e = b.traits.enums.aux_patterns;
  if (e)
    return e.filter(([n]) => PATTERN_LABELS[n])
      .map(([n, v]) => ({ name: n, value: v, label: PATTERN_LABELS[n] }));
  const names = ['aux_off_e', 'aux_low_e', 'aux_high_e'];
  const n = b.traits.values.RGB_LED_NUM_PATTERNS ??
    (b.traits.features.includes('TICK_DURING_STANDBY') ? 4 : 3);
  if (n > 3) names.push('aux_blinking_e');
  return names.map((nm, i) => ({ name: nm, value: i, label: PATTERN_LABELS[nm] }));
}

/** Patterns for the single-color button LED (4-bit fields). */
export function aux1Patterns(b: Build): Named[] {
  return auxPatterns(b).filter((p) => !p.name.includes('aw2016'))
    .slice(0, b.traits.features.includes('TICK_DURING_STANDBY') ? 4 : 3)
    .map((p, i) => ({ ...p, value: i }));
}

const CHANNEL_LABELS: Record<string, string> = {
  CM_MAIN: 'Main LEDs', CM_MAIN2: 'Main 2 LEDs', CM_AUX: 'Aux LEDs',
  CM_CH1: 'Channel 1', CM_CH2: 'Channel 2', CM_BOTH: 'Both channels',
  CM_BLEND: 'Tint blend', CM_AUTO: 'Auto tint', CM_AUTO2: 'Auto tint (2ch)',
  CM_AUTO3: 'Auto tint (3ch)', CM_ALL: 'All LEDs', CM_LED3: 'LED 3',
  CM_LED4: 'LED 4', CM_BLEND34A: 'Blend LEDs 3+4 (A)',
  CM_BLEND34B: 'Blend LEDs 3+4 (B)', CM_WHITE: 'White', CM_RED: 'Red',
  CM_WHITE_RED: 'White + red', CM_CH1_FET: 'Channel 1 + FET',
  CM_AUXRED: 'Aux red', CM_AUXYEL: 'Aux yellow', CM_AUXGRN: 'Aux green',
  CM_AUXCYN: 'Aux cyan', CM_AUXBLU: 'Aux blue', CM_AUXPRP: 'Aux purple',
  CM_AUXWHT: 'Aux white',
};

export const CH_HAS_ARGS = 1;
export const CH_IS_AUX = 2;

export type ArgKind = 'none' | 'tint' | 'hue' | 'auto' | 'redmix' | 'unknown';
export interface Channel extends Named { flags: number; argKind: ArgKind }

// what the per-channel value (channel_mode_args) means, checked against each hwdef.c
const ARG_KINDS: Record<string, ArgKind> = {
  CM_BLEND: 'tint',        // warm/cool blend, 0..255
  CM_BLEND34A: 'tint',     // D4K-3ch LED 3/4 blend
  CM_BLEND34B: 'tint',
  CM_WHITE: 'tint',        // LT1S Pro white blend
  CM_AUTO: 'auto',         // bit 6 = reversed direction
  CM_WHITE_RED: 'redmix',  // LT1S Pro: red added as a ratio of white, 0..255
  CM_HSV: 'hue',           // hue 0..255 (aux RGB or D4K-3ch emitters)
};

// Emisar D4K 3-channel: outputs named as on the driver. Ch.1 = main pair
// (8-bit PWM), Ch.2 = "LED 3", Ch.3 = "LED 4" in the firmware source.
const D4K_LABELS: Record<string, string> = {
  CM_MAIN2: 'Main / Channel 1 (2 LEDs)',
  CM_LED3: 'Channel 2',
  CM_LED4: 'Channel 3',
  CM_ALL: 'All channels',
  CM_BLEND34A: 'Blend Ch.2 + Ch.3',
  CM_BLEND34B: 'Blend Ch.1 + Ch.2',
  CM_HSV: 'Circular blend (Ch.1 → 2 → 3)',
  CM_AUTO3: 'Auto tint (Ch.3 → 2 → 1)',
};

/** Which D4K 3ch outputs a hue value lights: 0 Ch.1, 43 Ch.1+2, 85 Ch.2, 128 Ch.2+3, 170 Ch.3, 213 Ch.3+1 */
export function d4kHueText(h: number): string {
  const seg = Math.floor((h * 6) / 256);
  const frac = ((h * 6) % 256) / 256;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const pairs: [string, string][] = [['Ch.1', 'Ch.2'], ['Ch.2', 'Ch.1'], ['Ch.2', 'Ch.3'], ['Ch.3', 'Ch.2'], ['Ch.3', 'Ch.1'], ['Ch.1', 'Ch.3']];
  const [full, other] = pairs[seg];
  // segments alternate: rising other channel, then falling
  const otherLevel = seg % 2 === 0 ? frac : 1 - frac;
  return otherLevel < 0.02 ? `${full} only` : `${full} 100% + ${other} ${pct(otherLevel)}`;
}

export function channels(b: Build): Channel[] {
  const e = b.traits.enums.channel_modes;
  const d4k = !!e?.some(([n]) => n === 'CM_MAIN2');
  const n = b.traits.values.NUM_CHANNEL_MODES ?? e?.length ?? 1;
  const flags = b.traits.channel_flags ?? [];
  const out: Channel[] = [];
  for (let i = 0; i < n; i++) {
    const name = e?.find(([, v]) => v === i)?.[0] ?? `CH${i + 1}`;
    const f = flags[i] ?? (/BLEND|HSV|^CM_AUTO$|^CM_WHITE/.test(name) ? CH_HAS_ARGS : 0);
    let label = (d4k && D4K_LABELS[name]) || CHANNEL_LABELS[name] || name.replace(/^CM_/, '');
    const argKind: ArgKind = f & CH_HAS_ARGS ? ARG_KINDS[name] ?? 'unknown' : 'none';
    if (name === 'CM_HSV' && !d4k) label = f & CH_IS_AUX ? 'Aux, any color' : '3-channel hue blend';
    out.push({ name, value: i, label, flags: f, argKind });
  }
  return out;
}

const STROBE_LABELS: Record<string, string> = {
  party_strobe_e: 'Party strobe', tactical_strobe_e: 'Tactical strobe',
  police_color_strobe_e: 'Police color strobe', police_strobe_e: 'Police strobe',
  lightning_storm_e: 'Lightning storm', candle_mode_e: 'Candle',
  bike_flasher_e: 'Bike flasher',
};

export function strobes(b: Build): Named[] {
  const e = b.traits.enums.strobe_modes;
  if (!e) return [];
  return e.filter(([n]) => n !== 'strobe_mode_END')
    .map(([n, v]) => ({ name: n, value: v,
      label: STROBE_LABELS[n] ?? n.replace(/_e$/, '').replace(/_/g, ' ') }));
}

/**
 * Strobe modes in the order the light cycles them with 2C, starting at
 * its default (candle on most lights): candle, bike, party, tactical...
 */
export function strobesInOrder(b: Build): Named[] {
  const sb = strobes(b);
  const f = b.byKey.get('strobe_type');
  const start = f ? b.defaults[f.offset] : 0;
  const i = sb.findIndex((x) => x.value === start);
  return i > 0 ? [...sb.slice(i), ...sb.slice(0, i)] : sb;
}

export const AW2016_ROWS = [
  'Barely visible', '0.03 mA', '0.13 mA', '0.4 mA', '0.8 mA', '1.3 mA',
  '3 mA', '4 mA', '5 mA', '8 mA', '10 mA', '15 mA', '24 mA', '30 mA',
  '30 mA (top)',
];

// ---------- field catalog ----------

const opts = (...labels: string[]) => () =>
  labels.map((label, value) => ({ value, label }));

export const STYLE_2C = opts('No turbo (ceiling only)', 'Always turbo', 'Ceiling, then turbo');

export const FIELDS: FieldMeta[] = [
  // ramp
  { key: 'ramp_style', tab: 'ramp', label: 'Ramp style', kind: 'select',
    options: opts('Smooth', 'Stepped') },
  { key: 'ramp_floors', tab: 'ramp', label: 'Floor', kind: 'levels3',
    help: 'Lowest level of each ramp' },
  { key: 'ramp_ceils', tab: 'ramp', label: 'Ceiling', kind: 'levels3',
    help: 'Highest level of each ramp' },
  { key: 'ramp_stepss', tab: 'ramp', label: 'Speed / steps', kind: 'steps3',
    help: 'Smooth: ramp speed. Stepped and Simple UI: number of steps' },
  { key: 'ramp_2c_style', tab: 'ramp', label: 'Double-click (2C) in Advanced UI',
    kind: 'select', options: STYLE_2C },
  { key: 'ramp_2c_style_simple', tab: 'ramp', label: 'Double-click (2C) in Simple UI',
    kind: 'select', options: STYLE_2C },
  { key: 'simple_ui_active', tab: 'ramp', label: 'Simple UI active', kind: 'bool',
    help: 'Off = Advanced UI' },
  { key: 'dont_ramp_after_moon', tab: 'ramp', label: 'Ramp up after moonlight (hold from Off)',
    kind: 'bool', invert: true },
  { key: 'smooth_steps_style', tab: 'ramp', label: 'Smooth steps (fade between levels)',
    kind: 'bool' },
  { key: 'manual_memory', tab: 'ramp', label: 'Manual memory level', kind: 'optlevel',
    help: 'Off = automatic memory (last used level)' },
  { key: 'manual_memory_timer', tab: 'ramp', label: 'Manual memory timer', kind: 'number',
    unit: 'min', min: () => 0, max: () => 255,
    help: 'Use the last level if the light was off for less than this.\n0 = always use manual memory' },
  { key: 'jump_start_level', tab: 'ramp', label: 'Jump-start level', kind: 'number',
    min: () => 0, max: (b) => rampSize(b),
    help: 'Brief pulse at this level when turning on at low levels. 0 = off' },

  // channels
  { key: 'channel_mode', tab: 'channels', label: 'Current channel mode', kind: 'chanselect',
    help: 'Channel the light starts in' },
  { key: 'channel_modes_enabled', tab: 'channels', label: 'Channel modes in 3C rotation',
    kind: 'chanmask' },
  { key: 'channel_mode_args', tab: 'channels', label: 'Tint / color per channel mode',
    kind: 'chanargs' },
  { key: 'tint_ramp_style', tab: 'channels', label: 'Tint ramp style', kind: 'tintstyle' },
  { key: 'manual_memory_channel_mode', tab: 'channels', label: 'Manual memory channel mode',
    kind: 'chanselect' },
  { key: 'manual_memory_channel_args', tab: 'channels', label: 'Manual memory tint / color',
    kind: 'chanargs' },
  { key: 'blink_channel', tab: 'battery', label: 'Channel for number blinks',
    kind: 'chanselect', help: 'LEDs used to blink out the battery voltage, temperature and version (3C in battery check changes it on the light)' },

  // strobes
  { key: 'strobe_type', tab: 'strobes', label: 'Last used strobe mode', kind: 'select',
    options: (b) => strobesInOrder(b).map((s) => ({ value: s.value, label: s.label })) },
  { key: 'strobe_channels', tab: 'strobes', label: 'Channel per strobe mode',
    kind: 'strobechans' },
  { key: 'strobe_delays', tab: 'strobes', label: 'Strobe speed', kind: 'strobedelays' },
  { key: 'bike_flasher_brightness', tab: 'strobes', label: 'Bike flasher brightness',
    kind: 'level', min: () => MIN_BIKING_LEVEL, max: (b) => bikeMax(b) },
  { key: 'beacon_seconds', tab: 'strobes', label: 'Beacon interval', kind: 'number',
    unit: 's', min: () => 1, max: () => 255 },

  // battery
  { key: 'voltage_correction', tab: 'battery', label: 'Voltage correction', kind: 'voltcorr' },
  { key: 'post_off_voltage', tab: 'battery', label: 'Post-Off Voltage Display (POVD)',
    kind: 'number', unit: 's', min: () => 0, max: () => 255,
    help: 'After turning off, the RGB aux shows the battery voltage as a color for this long. 0 = off' },

  // thermal
  { key: 'therm_ceil', tab: 'thermal', label: 'Temperature limit', kind: 'temp', unit: '°C',
    min: () => 30, max: (b) => b.traits.values.MAX_THERM_CEIL ?? 70 },
  { key: 'therm_cal_offset', tab: 'thermal', label: 'Sensor calibration offset',
    kind: 'number', unit: '°C', min: () => -128, max: () => 127,
    help: 'Set by thermal calibration and factory reset. Usually best left alone' },

  // aux
  { key: 'auxrgb_off_mode', tab: 'aux', label: 'Aux when off', kind: 'auxrgb' },
  { key: 'auxrgb_lockout_mode', tab: 'aux', label: 'Aux in lockout', kind: 'auxrgb' },
  { key: 'aux1_mode', tab: 'aux', label: 'Button LED', kind: 'aux1' },
  { key: 'indicator_led_mode', tab: 'aux', label: 'Button LED', kind: 'aux1' },
  { key: 'aux_while_on', tab: 'aux', label: 'Aux while on', kind: 'auxwhileon' },
  { key: 'aux_low_ramp_level', tab: 'aux', label: 'Aux LOW from level', kind: 'never',
    help: 'At or above this ramp level the aux shows low while on' },
  { key: 'aux_high_ramp_level', tab: 'aux', label: 'Aux HIGH from level', kind: 'never',
    help: 'At or above this ramp level the aux shows high while on' },
  { key: 'aw2016_level_lo', tab: 'aux', label: 'Aux low brightness', kind: 'aw2016' },
  { key: 'aw2016_level_hi', tab: 'aux', label: 'Aux high brightness', kind: 'aw2016' },
  { key: 'aw2016_level_on', tab: 'aux', label: 'Aux channel brightness', kind: 'aw2016' },
  { key: 'aw2016_level_povd', tab: 'aux', label: 'POVD brightness', kind: 'aw2016',
    help: 'Aux brightness during the Post-Off Voltage Display' },

  // lockout & tactical
  { key: 'autolock_time', tab: 'lockout', label: 'Auto-lock after', kind: 'number', unit: 'min',
    min: () => 0, max: () => 255, help: '0 = never' },
  { key: 'tactical_levels', tab: 'lockout', label: 'Tactical mode slots', kind: 'tactical' },
];

export const META = new Map(FIELDS.map((f) => [f.key, f]));

export function metaFor(key: string): FieldMeta {
  return META.get(key) ?? { key, tab: 'ramp', label: key, kind: 'number',
    min: () => 0, max: () => 255 };
}

// ---------- byte codecs ----------

export const auxrgbSplit = (v: number) => ({ pattern: v >> 4, color: v & 0x0f });
export const auxrgbJoin = (pattern: number, color: number) => ((pattern & 0xf) << 4) | (color & 0xf);

/** aux1_mode: off in bits 0-3, lockout in 4-7; indicator_led_mode: 0-1 and 2-3 */
export function aux1Split(raw: string, v: number) {
  return raw === 'indicator_led_mode'
    ? { off: v & 3, lockout: (v >> 2) & 3 }
    : { off: v & 0xf, lockout: (v >> 4) & 0xf };
}
export function aux1Join(raw: string, off: number, lockout: number) {
  return raw === 'indicator_led_mode'
    ? ((lockout & 3) << 2) | (off & 3)
    : ((lockout & 0xf) << 4) | (off & 0xf);
}

/**
 * voltage correction: returns {center, step (V), range} for this build.
 * - r2026-09-12 on: 20 is neutral, 0.01 V a click (range ±0.20 V).
 * - before that, 7 is neutral and a click moves the reading by 2 of the firmware's voltage units:
 *   0.05 V while the unit was 1/40 V (up to r2023-12-03), 0.04 V once it became 1/50 V
 *   (ToyKeeper 7b49797, 2024-03-27, first in r2024-04-01; the manual kept saying 0.05 V).
 *   The Loneoceans fork moved to 1/50 V later, and not on attiny85.
 */
export function voltCorr(b: Build) {
  const f = b.byKey.get('voltage_correction');
  const d = f ? b.defaults[f.offset] : 20;
  if (d !== 7) return { center: 20, step: 0.01, min: 0, max: 40 };
  return { center: 7, step: oldVoltUnit40(b) ? 0.05 : 0.04, min: 1, max: 13 };
}

/** true where the old (center 7) firmware measured the battery in 1/40 V units */
function oldVoltUnit40(b: Build) {
  const r = b.release;
  if (r.unofficial) return r.ref === 'loneoceans-2025' || b.target.mcu === 'attiny85';
  return r.date < '2024-03-27';
}

/**
 * Anduril's limits for the bike flasher level: its UI holds it between 2 and MAX_BIKING_LEVEL (120, the same in every
 * release since r2023-05-30 and for every light; "should be 127 or less", as the flasher doubles it in a byte).
 * Until ToyKeeper's "saner defaults for the default biking level" its factory default was MAX_1x7135, which on lights
 * with a linear driver is 130-150 (the 2023 releases): a value such a build holds, so it's valid for that build.
 */
export const MIN_BIKING_LEVEL = 2;
export const MAX_BIKING_LEVEL = 120;
/** The highest bike flasher level a build holds: 120, or its own factory default when higher, at most the ramp's top. */
export function bikeMax(b: Build): number {
  const f = b.byKey.get('bike_flasher_brightness');
  const d = f ? b.defaults[f.offset] : 0;
  return Math.min(rampSize(b), Math.max(MAX_BIKING_LEVEL, d));
}

// ---------- validation (used to recognise dumps and before saving) ----------

export interface Problem { key: string; message: string }

export function validate(b: Build, s: Settings): Problem[] {
  const P: Problem[] = [];
  const rs = rampSize(b);
  const bad = (key: string, message: string) => P.push({ key, message });
  const num = (k: string) => s[k] as number | undefined;
  const arr = (k: string) => s[k] as number[] | undefined;
  const inRange = (k: string, lo: number, hi: number) => {
    const v = num(k);
    if (v !== undefined && (v < lo || v > hi)) bad(k, `out of range ${lo}–${hi}`);
  };
  inRange('ramp_style', 0, 1);
  inRange('ramp_2c_style', 0, 2);
  inRange('ramp_2c_style_simple', 0, 2);
  inRange('simple_ui_active', 0, 1);
  inRange('dont_ramp_after_moon', 0, 1);
  inRange('smooth_steps_style', 0, 1);
  inRange('manual_memory', 0, rs);
  inRange('jump_start_level', 0, rs);
  // Anduril's own limits, or the build's own higher factory default (the 2023 releases on linear drivers)
  inRange('bike_flasher_brightness', MIN_BIKING_LEVEL, bikeMax(b));
  const fl = arr('ramp_floors'), ce = arr('ramp_ceils');
  if (fl && ce) {
    for (let i = 0; i < fl.length; i++) {
      if (fl[i] < 1 || fl[i] > rs) bad('ramp_floors', 'floor out of range');
      if (ce[i] < 1 || ce[i] > rs) bad('ramp_ceils', 'ceiling out of range');
      if (fl[i] > ce[i]) bad('ramp_floors', 'floor above ceiling');
    }
  }
  // Anduril keeps strobe speeds between 8 and 255 (strobe-modes.c), and the flasher widget refuses others
  const sd = arr('strobe_delays');
  if (sd && sd.some((x) => x < 8 || x > 255)) bad('strobe_delays', 'out of range 8–255');
  const st = arr('ramp_stepss');
  if (st && st.some((x, i) => x < 1 || x > (i === 0 ? 16 : rs))) bad('ramp_stepss', 'out of range');
  const ch = channels(b);
  for (const k of ['channel_mode', 'manual_memory_channel_mode', 'blink_channel'])
    inRange(k, 0, ch.length - 1);
  const mask = num('channel_modes_enabled');
  if (mask !== undefined && (mask === 0 || mask >> ch.length)) bad('channel_modes_enabled', 'invalid channel set');
  const sc = arr('strobe_channels');
  if (sc && sc.some((x) => x >= ch.length)) bad('strobe_channels', 'unknown channel');
  const sb = strobes(b);
  if (sb.length) inRange('strobe_type', 0, sb.length - 1);
  const vc = voltCorr(b);
  inRange('voltage_correction', vc.min, vc.max);
  // Anduril sets it as 30 + clicks - 1, at most MAX_THERM_CEIL (70 in fsm/adc.h)
  inRange('therm_ceil', 30, b.traits.values.MAX_THERM_CEIL ?? 70);
  inRange('aux_while_on', 0, 3);
  const pats = auxPatterns(b).length, cols = auxColors(b);
  for (const k of ['auxrgb_off_mode', 'auxrgb_lockout_mode']) {
    const v = num(k);
    if (v === undefined) continue;
    const { pattern, color } = auxrgbSplit(v);
    if (pattern >= pats || !cols.some((c) => c.value === color)) bad(k, 'unknown pattern or color');
  }
  for (const k of ['aw2016_level_lo', 'aw2016_level_hi', 'aw2016_level_on', 'aw2016_level_povd'])
    inRange(k, 0, AW2016_ROWS.length - 1);
  // button LED: off and lockout patterns must exist on this build
  for (const f of b.fields.filter((x) => x.key === 'aux1_mode' || x.key === 'indicator_led_mode')) {
    const v = num(f.key);
    if (v === undefined) continue;
    const n = aux1Patterns(b).length, x = aux1Split(f.raw, v);
    if (x.off >= n || x.lockout >= n) bad(f.key, 'unknown pattern');
  }
  // any dropdown whose stored value isn't one of its choices
  for (const f of b.fields) {
    const m = META.get(f.key);
    if (m?.kind === 'select' && m.options && !P.some((p) => p.key === f.key)) {
      const v = num(f.key);
      if (v !== undefined && !m.options(b).some((o) => o.value === v)) bad(f.key, `unknown value ${v}`);
    }
  }
  const tl = arr('tactical_levels');
  if (tl && tl.some((x) => x > rs + Math.max(sb.length, 1))) bad('tactical_levels', 'out of range');
  return P;
}

export function countInvalid(b: Build, s: Settings) {
  return validate(b, s).length;
}

// ---------- semantic form (portable between releases) ----------

export type Semantic = Record<string, unknown>;

/** Turn raw values into names that mean the same thing in any release. */
export function toSemantic(b: Build, s: Settings): Semantic {
  const out: Semantic = {};
  const ch = channels(b), sb = strobes(b), pats = auxPatterns(b), cols = auxColors(b);
  const a1 = aux1Patterns(b);
  const chName = (i: number) => ch[i]?.name ?? i;
  for (const f of b.fields) {
    const v = s[f.key] as Value;
    switch (f.key) {
      case 'channel_mode': case 'manual_memory_channel_mode': case 'blink_channel':
        out[f.key] = chName(v as number); break;
      case 'channel_modes_enabled':
        out[f.key] = ch.filter((c) => ((v as number) >> c.value) & 1).map((c) => c.name); break;
      case 'channel_mode_args': case 'manual_memory_channel_args': {
        const m: Record<string, number> = {};
        (v as number[]).forEach((x, i) => { if (ch[i]) m[ch[i].name] = x; });
        out[f.key] = m; break;
      }
      case 'strobe_type': out[f.key] = sb[v as number]?.name ?? v; break;
      case 'strobe_channels': {
        const m: Record<string, string | number> = {};
        (v as number[]).forEach((x, i) => { if (sb[i]) m[sb[i].name] = chName(x); });
        out[f.key] = m; break;
      }
      case 'auxrgb_off_mode': case 'auxrgb_lockout_mode': {
        const { pattern, color } = auxrgbSplit(v as number);
        out[f.key] = { pattern: pats.find((p) => p.value === pattern)?.name ?? pattern,
                       color: cols.find((c) => c.value === color)?.name ?? color };
        break;
      }
      case 'aux1_mode': case 'indicator_led_mode': {
        const { off, lockout } = aux1Split(f.raw, v as number);
        out.aux1_mode = { off: a1[off]?.name ?? off, lockout: a1[lockout]?.name ?? lockout };
        break;
      }
      case 'voltage_correction': {
        const vc = voltCorr(b);
        out[f.key] = { volts: Math.round(((v as number) - vc.center) * vc.step * 100) / 100 };
        break;
      }
      case 'tactical_levels': {
        const rs = rampSize(b);
        out[f.key] = (v as number[]).map((x) =>
          x > rs ? { strobe: sb[(x - rs - 1) % Math.max(sb.length, 1)]?.name ?? x } : x);
        break;
      }
      default: out[f.key] = v;
    }
  }
  return out;
}

/**
 * Something that couldn't be carried over as it was, and what happens to it:
 * 'default': the target's default is used for it
 * 'gone': the target has no such setting, so it's dropped
 * 'noted': something else, and the message says what
 */
export interface Loss { key: string; message: string; kind: 'default' | 'gone' | 'noted' }

/**
 * Encode a semantic profile for a build.  Unknown names fall back to defaults and are reported.
 * `from` is the build the profile was made with, if known: only used to name its channels.
 */
export function fromSemantic(b: Build, sem: Semantic, base: Settings, from?: Build | null): { settings: Settings; losses: Loss[] } {
  const s: Settings = { ...base };
  const losses: Loss[] = [];
  const lose = (key: string, message: string, kind: Loss['kind'] = 'default') => {
    if (!losses.some((l) => l.key === key && l.message === message)) losses.push({ key, message, kind });
  };
  const fromCh = from ? channels(from) : [];
  const chLabel = (n: unknown) => fromCh.find((c) => c.name === n)?.label ?? CHANNEL_LABELS[String(n)] ?? String(n).replace(/^CM_/, '');
  const ch = channels(b), sb = strobes(b), pats = auxPatterns(b), cols = auxColors(b);
  const a1 = aux1Patterns(b);
  const chIdx = (n: unknown, key: string, fallback: number) => {
    const i = ch.findIndex((c) => c.name === n);
    if (i < 0) { lose(key, `${chLabel(n)} not on this light`); return fallback; }
    return i;
  };
  for (const f of b.fields) {
    const k = f.key;
    const v = k === 'aux1_mode' || f.raw === 'indicator_led_mode' ? sem.aux1_mode : sem[k];
    if (v === undefined) continue;
    switch (k) {
      case 'channel_mode': case 'manual_memory_channel_mode': case 'blink_channel':
        s[k] = chIdx(v, k, base[k] as number); break;
      case 'channel_modes_enabled': {
        let m = 0;
        const missing: string[] = [];
        for (const n of v as string[]) {
          const i = ch.findIndex((c) => c.name === n);
          if (i >= 0) m |= 1 << i; else missing.push(chLabel(n));
        }
        if (missing.length) {
          const what = `${missing.join(', ')} not on this light`;
          if (m) lose(k, `${what}; the rest are kept`, 'noted'); else lose(k, what);
        }
        s[k] = m || (base[k] as number); break;
      }
      case 'channel_mode_args': case 'manual_memory_channel_args': {
        const arr = [...(base[k] as number[])];
        for (const [n, x] of Object.entries(v as Record<string, number>)) {
          const i = ch.findIndex((c) => c.name === n);
          if (i >= 0 && i < arr.length) arr[i] = x;
        }
        s[k] = arr; break;
      }
      case 'strobe_type': {
        const i = sb.findIndex((x) => x.name === v);
        if (i >= 0) s[k] = i; else lose(k, `${STROBE_LABELS[String(v)] ?? String(v)} not on this light`);
        break;
      }
      case 'strobe_channels': {
        const arr = [...(base[k] as number[])];
        for (const [n, c] of Object.entries(v as Record<string, string>)) {
          const i = sb.findIndex((x) => x.name === n);
          if (i >= 0 && i < arr.length) arr[i] = chIdx(c, k, arr[i]);
        }
        s[k] = arr; break;
      }
      case 'auxrgb_off_mode': case 'auxrgb_lockout_mode': {
        const o = v as { pattern: string; color: string };
        const cur = auxrgbSplit(base[k] as number);
        const p = pats.find((x) => x.name === o.pattern);
        const c = cols.find((x) => x.name === o.color);
        if (!p) lose(k, `pattern ${PATTERN_LABELS[o.pattern] ?? o.pattern} not available`);
        if (!c) lose(k, `color ${COLOR_LABELS[o.color] ?? o.color} not available`);
        s[k] = auxrgbJoin(p?.value ?? cur.pattern, c?.value ?? cur.color);
        break;
      }
      case 'aux1_mode': case 'indicator_led_mode': {
        const o = v as { off: string; lockout: string };
        const cur = aux1Split(f.raw, base[k] as number);
        const off = a1.findIndex((x) => x.name === o.off);
        const lk = a1.findIndex((x) => x.name === o.lockout);
        if (off < 0 || lk < 0) lose(k, 'button LED pattern not available');
        s[k] = aux1Join(f.raw, off < 0 ? cur.off : off, lk < 0 ? cur.lockout : lk);
        break;
      }
      case 'voltage_correction': {
        const vc = voltCorr(b);
        const volts = (v as { volts: number }).volts;
        const fmt = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toFixed(2)} V`;
        let raw = Math.round(volts / vc.step) + vc.center;
        if (raw < vc.min || raw > vc.max) {
          // beyond this release's range: back to no correction, to be set again on the light
          lose(k, `${fmt(volts)} is outside this release's range `
            + `(${fmt((vc.min - vc.center) * vc.step)} to ${fmt((vc.max - vc.center) * vc.step)}); reset to ±0.00 V`, 'noted');
          raw = vc.center;
        } else {
          const got = Math.round((raw - vc.center) * vc.step * 100) / 100;
          if (Math.abs(got - volts) > 0.004) {
            lose(k, `${fmt(volts)} rounded to ${fmt(got)} (this release steps by ${vc.step.toFixed(2)} V)`, 'noted');
          }
        }
        s[k] = raw; break;
      }
      case 'tactical_levels': {
        const rs = rampSize(b);
        s[k] = (v as (number | { strobe: string })[]).map((x, i) => {
          if (typeof x === 'number') return Math.min(x, rs);
          const j = sb.findIndex((q) => q.name === x.strobe);
          if (j < 0) { lose(k, `${STROBE_LABELS[x.strobe] ?? x.strobe} not available`); return (base[k] as number[])[i]; }
          return rs + 1 + j;
        });
        break;
      }
      default:
        if (Array.isArray(v) && Array.isArray(base[k])) {
          const arr = [...(base[k] as number[])];
          (v as number[]).forEach((x, i) => { if (i < arr.length) arr[i] = x; });
          s[k] = arr;
        } else if (typeof v === 'number') s[k] = v;
    }
  }
  for (const k of Object.keys(sem))
    if (k !== 'aux1_mode' && !b.byKey.has(k))
      lose(k, 'setting does not exist in this build', 'gone');
  if (sem.aux1_mode !== undefined && !b.byKey.has('aux1_mode') && !b.fields.some((f) => f.raw === 'indicator_led_mode'))
    lose('aux1_mode', 'setting does not exist in this build', 'gone');
  return { settings: s, losses };
}

/** Short human description of a stored value, for tables and summaries. */
export function describeValue(b: Build, key: string, v: Value): string {
  const f = b.byKey.get(key);
  if (v === undefined || !f) return '—';
  const n = v as number;
  switch (metaFor(key).kind) {
    case 'auxrgb': {
      const { pattern, color } = auxrgbSplit(n);
      return `${auxPatterns(b).find((p) => p.value === pattern)?.label ?? pattern} · ${auxColors(b).find((c) => c.value === color)?.label ?? color}`;
    }
    case 'aux1': {
      const a = aux1Patterns(b), s = aux1Split(f.raw, n);
      return `off ${a[s.off]?.label ?? s.off} · lockout ${a[s.lockout]?.label ?? s.lockout}`;
    }
    case 'voltcorr': {
      const vc = voltCorr(b), o = (n - vc.center) * vc.step;
      return o === 0 ? 'none' : `${o > 0 ? '+' : '−'}${Math.abs(o).toFixed(2)} V`;
    }
    case 'chanselect': return channels(b)[n]?.label ?? String(n);
    case 'chanmask': return channels(b).filter((c) => (n >> c.value) & 1).map((c) => c.label).join(', ');
    case 'bool': return (metaFor(key).invert ? n === 0 : n !== 0) ? 'On' : 'Off';
    case 'select': return metaFor(key).options!(b).find((o) => o.value === n)?.label ?? String(n);
    case 'tintstyle': return n === 0 ? 'Smooth' : n === 1 ? 'Middle tint only' : n === 2 ? 'Extreme tints only' : `${n} steps`;
    case 'auxwhileon': return ['None', 'Button LED only', 'RGB aux only', 'Both'][n] ?? String(n);
    case 'aw2016': return AW2016_ROWS[n] ?? String(n);
    case 'never': return n === 255 ? 'Never' : `level ${n}`;
    case 'optlevel': return n ? `level ${n}` : 'Off (automatic)';
    case 'chanargs': {
      const arr = v as number[];
      const ch = channels(b).filter((c) => c.argKind !== 'none');
      return ch.map((c) => `${c.label} ${c.argKind === 'auto' ? ((arr[c.value] & 0x40) ? 'reversed' : 'normal') : arr[c.value]}`).join(', ') || '—';
    }
    case 'strobechans': {
      const ch = channels(b);
      return strobesInOrder(b).map((s) => `${s.label}: ${ch[(v as number[])[s.value]]?.label ?? '?'}`).join(', ');
    }
    default: return Array.isArray(v) ? v.join(', ') : String(v);
  }
}

// ---------- compatibility groups ----------

/** The parts of a build that decide what the stored bytes mean. */
export function meaningParts(b: Build) {
  return {
    layout: `${b.layoutKey}@${b.base}`,
    auxColors: auxColors(b).map((x) => `${x.name}=${x.value}`).join(','),
    auxPatterns: auxPatterns(b).map((x) => `${x.name}=${x.value}`).join(','),
    channels: channels(b).map((c) => `${c.name}:${c.argKind}`).join(','),
    strobes: strobes(b).map((s) => s.name).join(','),
    voltage: JSON.stringify(voltCorr(b)),
  };
}

export const PART_LABELS: Record<string, string> = {
  layout: 'layout', auxColors: 'aux color numbering', auxPatterns: 'aux pattern numbering',
  channels: 'channel modes', strobes: 'strobe modes', voltage: 'voltage correction scale',
};

export function meaningSignature(b: Build) {
  return JSON.stringify(meaningParts(b));
}

/** Which parts differ between two builds (labels). */
export function meaningDiff(a: Build, b: Build): string[] {
  const pa = meaningParts(a), pb = meaningParts(b);
  return (Object.keys(pa) as (keyof typeof pa)[]).filter((k) => pa[k] !== pb[k]).map((k) => PART_LABELS[k]);
}

// ---------- what changed in an upgrade ----------

export type FreshKind = 'new' | 'lost' | 'options';
export interface Fresh { kind: FreshKind; note: string }

/**
 * After moving settings from `from` (or a profile) to `to`: which settings
 * didn't get a value from the source ('new' = didn't exist there, 'lost' =
 * couldn't be carried over) and which kept their value but gained choices.
 */
export function freshSettings(from: Build | null, to: Build, sem: Semantic, losses: Loss[]): Record<string, Fresh> {
  const out: Record<string, Fresh> = {};
  const rel = relShort(to.release);
  for (const f of to.fields) {
    const sk = f.key === 'indicator_led_mode' ? 'aux1_mode' : f.key;
    if (sem[sk] === undefined) out[f.key] = { kind: 'new', note: from ? `New in ${rel}. Set to the default.` : 'Not in the profile. Set to the default.' };
    else if (losses.some((l) => l.key === f.key)) {
      const ls = losses.filter((l) => l.key === f.key);
      out[f.key] = { kind: 'lost', note: ls.map((l) => l.message).join('; ') + (ls.some((l) => l.kind === 'default') ? '. Default used.' : '.') };
    }
  }
  if (!from) return out;
  const names = (xs: { name: string; label: string }[]) => new Map(xs.map((x) => [x.name, x.label]));
  const added = (a: Map<string, string>, b: Map<string, string>) => [...b].filter(([n]) => !a.has(n)).map(([, l]) => l);
  const mark = (keys: string[], what: string[], noun: string) => {
    if (!what.length) return;
    for (const k of keys)
      if (to.byKey.has(k) && !out[k]) out[k] = { kind: 'options', note: `New ${noun} in ${rel}: ${what.join(', ')}.` };
  };
  const chA = names(channels(from)), chB = names(channels(to));
  const newCh = added(chA, chB);
  mark(['channel_modes_enabled'], newCh, newCh.length > 1 ? 'channel modes' : 'channel mode');
  const argCh = channels(to).filter((c) => c.argKind !== 'none' && !chA.has(c.name)).map((c) => c.label);
  mark(['channel_mode_args'], argCh, 'channel values');
  const newSb = added(names(strobes(from)), names(strobes(to)));
  mark(['strobe_type', 'strobe_channels'], newSb, 'strobe modes');
  const newPat = added(names(auxPatterns(from)), names(auxPatterns(to)));
  const newCol = added(names(auxColors(from)), names(auxColors(to)));
  mark(['auxrgb_off_mode', 'auxrgb_lockout_mode'], [...newPat, ...newCol], 'aux choices');
  return out;
}

// ---------- display order ----------

/** One ramp (smooth, stepped or Simple UI) shown as its own row: floor, ceiling, steps. */
export const RAMP_GROUPS: Record<string, { idx: number; label: string; help: string }> = {
  'ramp.simple': { idx: 2, label: 'Simple UI ramp', help: 'Floor, ceiling and number of steps used while Simple UI is active' },
  'ramp.smooth': { idx: 0, label: 'Smooth ramp', help: 'Advanced UI smooth ramp: floor, ceiling and ramp speed' },
  'ramp.stepped': { idx: 1, label: 'Stepped ramp', help: 'Advanced UI stepped ramp: floor, ceiling and number of steps' },
};

const TAB_ORDER: Partial<Record<TabId, string[]>> = {
  ramp: ['simple_ui_active', 'ramp.simple', 'ramp_2c_style_simple',
         'ramp_style', 'ramp.smooth', 'ramp.stepped', 'ramp_2c_style',
         'dont_ramp_after_moon', 'smooth_steps_style', 'manual_memory',
         'manual_memory_timer', 'jump_start_level'],
  aux: ['auxrgb_off_mode', 'auxrgb_lockout_mode', 'aux1_mode', 'indicator_led_mode',
        'aux_low_ramp_level', 'aux_high_ramp_level', 'aux_while_on'],
};

/** Rows shown at the bottom of a tab, in this order, after all others. */
const TAB_LAST: Partial<Record<TabId, string[]>> = {
  channels: ['manual_memory_channel_mode', 'manual_memory_channel_args'],
};

const RAMP_ARRAYS = ['ramp_floors', 'ramp_ceils', 'ramp_stepss'];

/** Rows to show on a tab, in display order: field keys, or ramp group ids. */
export function tabRows(b: Build, tab: TabId): string[] {
  const here = b.fields.filter((f) => metaFor(f.key).tab === tab).map((f) => f.key);
  const grouped = RAMP_ARRAYS.every((k) => b.byKey.has(k) && b.byKey.get(k)!.count === 3);
  const out: string[] = [];
  for (const k of TAB_ORDER[tab] ?? []) {
    if (k in RAMP_GROUPS) { if (grouped) out.push(k); }
    else if (here.includes(k)) out.push(k);
  }
  const last = TAB_LAST[tab] ?? [];
  for (const k of here)
    if (!out.includes(k) && !last.includes(k) && !(grouped && RAMP_ARRAYS.includes(k))) out.push(k);
  for (const k of last) if (here.includes(k)) out.push(k);
  return out;
}

// ---------- files that don't match any known layout ----------

export interface LoadResult {
  settings: Settings;
  fresh: Record<string, Fresh>;      // fields not in the file (filled from defaults)
  extra: { from: number; to: number } | null;  // file bytes past the end of the settings
  fileBytes: number;                 // settings bytes the file holds after the marker
}

/**
 * Read a dump with a chosen build.  If the file is shorter than the layout,
 * the fields it doesn't cover get defaults from the newest release that has
 * this light (re-encoded for the chosen build).  If it's longer, the extra
 * bytes are reported; they stay in the image untouched.
 */
export function loadImage(
  b: Build, img: Uint8Array, exactFit: boolean, latest: Build | null,
  decode: (b: Build, cfg: Uint8Array) => Settings, defaults: (b: Build) => Settings,
): LoadResult {
  let used = img.length;
  while (used > 0 && img[used - 1] === 0xff) used--;
  const fileBytes = Math.max(0, used - b.base);
  const cfg = img.slice(b.base, b.base + b.configSize);
  const settings = decode(b, cfg);
  const fresh: Record<string, Fresh> = {};
  let extra: LoadResult['extra'] = null;
  if (!exactFit) {
    const missing = b.fields.filter((f) => f.offset + f.size > fileBytes);
    if (missing.length) {
      let fill = defaults(b);
      let src = `${relShort(b.release)} defaults`;
      if (latest && latest !== b) {
        fill = fromSemantic(b, toSemantic(latest, defaults(latest)), defaults(b)).settings;
        src = `the ${relShort(latest.release)} default`;
      }
      for (const f of missing) {
        settings[f.key] = fill[f.key];
        fresh[f.key] = { kind: 'new', note: `Not in the file. Set to ${src}.` };
      }
    }
    if (fileBytes > b.configSize)
      extra = { from: b.base + b.configSize, to: b.base + fileBytes - 1 };
  }
  return { settings, fresh, extra, fileBytes };
}

/**
 * Levels of a stepped ramp, as Anduril's nearest_level() places them: from
 * the floor to the ceiling (not turbo), floor + i * (ceil - floor) / (steps - 1)
 * rounded down; a one-step ramp sits halfway between floor and ceiling.
 */
export function stepLevels(floor: number, ceil: number, steps: number): number[] {
  if (steps < 1) return [];
  if (steps === 1) return [(floor + ceil) >> 1];
  const range = ceil - floor;
  return Array.from({ length: steps }, (_, i) => floor + Math.floor((i * range) / (steps - 1)));
}
