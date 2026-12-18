// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * How each setting is changed on the light itself, from ToyKeeper's Anduril manual (r2026-12-11),
 * shown in a popup when the mouse rests on a setting's controls. Notation as in the manual:
 * "Ramp → 7H" = in Ramp mode, 7 clicks with the last one held. Lines are separated by "\n".
 */
import type { Build } from './maps';
import { rampSize, voltCorr } from './catalog';

/** Shown under every config-menu item: how the menus take a number. */
export const MENU_NOTE = 'In a config menu: hold to skip an item, release to enter it; then each click adds 1, each hold adds 10. No clicks (0C) enters 0.';

type Part = 'floor' | 'ceiling' | 'steps';

/** The ramp floor, ceiling and speed/steps of ramp `idx` (0 smooth, 1 stepped, 2 Simple UI). */
export function rampHowTo(idx: number, part: Part, b: Build): string {
  const rs = rampSize(b);
  const where = idx === 2 ? 'From Advanced UI: Off → 10H' : `In the ${idx === 0 ? 'smooth' : 'stepped'} ramp: Ramp → 7H`;
  if (part === 'floor') return `${where}, item 1.\nClick N times for level N (1C = lowest).`;
  if (part === 'ceiling') return `${where}, item 2.\nEach click is one level down from the top:\n1C = ${rs}, ${rs - 119}C = 120.`;
  if (idx === 0) return `${where}, item 3.\n1C = full speed (~2.5 s end to end), 2C = half (~5 s),\n3C = a third (~7.5 s), 4C = a quarter (~10 s).`;
  return `${where}, item 3.\nClick N times for N steps (1–${rs}).\n1 = a single step halfway between floor and ceiling, 2 = floor and ceiling.`;
}

/** The text for one setting, or null when the manual has no command for it. */
export function howTo(key: string, b: Build): string | null {
  const rs = rampSize(b);
  switch (key) {
    // Ramp
    case 'ramp_style': return 'Ramp → 3C toggles smooth / stepped.\nOn multi-channel lights with more than one channel mode enabled: 6C.';
    case 'ramp_2c_style': return 'Ramp → 10H, item 4.\nNo clicks = ceiling only (no turbo).\n1C = in Ramp, a double-click goes to full power (turbo).\n2C = in Ramp, a double-click goes to the ceiling, or full power (turbo) if already at the ceiling.';
    case 'ramp_2c_style_simple': return 'From Advanced UI: Off → 10H, item 4.\nSame values as in Advanced UI (Ramp → 10H, item 4).';
    case 'simple_ui_active': return 'Off → 10C turns Simple UI on.\nIn Simple UI, Off → 10H turns it off.';
    case 'dont_ramp_after_moon': return 'Ramp → 10H, item 3.\nNo clicks = Off → 1H ramps up after floor level.\n1C = it stays at the floor.';
    case 'smooth_steps_style': return 'Ramp → 10H, item 5.\nNo clicks = off, 1C = on.';
    case 'manual_memory': return 'Ramp → 10C saves the current level (and channel mode) as manual memory.\nRamp → 10H, item 1 (any value) turns it off: back to automatic memory.';
    case 'manual_memory_timer': return 'Ramp → 10H, item 2.\nClick N times for N minutes.\nNo clicks = always use the manual memory level.';
    case 'jump_start_level': return 'Off → 9H (Misc config menu): 2nd item (after tint ramp style, if the light has one).\nClick N times for level N (usually 20–50).';
    // Channels & Tint
    case 'channel_mode': return '3C, in most modes: next channel mode.';
    case 'channel_modes_enabled': return 'Light on → 9H: release after the Nth blink for mode N.\n1C = enabled, no clicks = disabled.';
    case 'channel_mode_args': return 'In that channel mode, 3H ramps the tint\n(only modes with adjustable tint).';
    case 'tint_ramp_style': return 'Off → 9H (Misc config menu), item 1.\nNo clicks = smooth, 1C = middle tint only,\n2C = extreme tints only, 3+ = stepped with that many steps.';
    case 'manual_memory_channel_mode':
    case 'manual_memory_channel_args': return 'Saved with the manual memory level:\nRamp → 10C while in the channel mode and tint you want.';
    // Aux LEDs
    case 'auxrgb_off_mode': return 'Off → 7C: next pattern (off, low, high, blinking…).\nOff → 7H: next color (red … white, then disco, rainbow, voltage).';
    case 'auxrgb_lockout_mode': return 'Lockout → 7C: next pattern. Lockout → 7H: next color.\nTactical mode uses these too.';
    case 'aux1_mode':
    case 'indicator_led_mode': return 'Off → 7C or Lockout → 7C: next button LED pattern.';
    case 'aux_while_on': return 'Battery check (Off → 3C) → 7H, item 5.\nNo clicks = none, 1C = single-color aux only,\n2C = RGB aux only, 3C = both.';
    case 'aux_low_ramp_level': return 'Battery check (Off → 3C) → 7H, item 3.\nClick N times: low aux from ramp level N.\nNo clicks = never (255). Also sets POVD brightness.';
    case 'aux_high_ramp_level': return 'Battery check (Off → 3C) → 7H, item 4.\nClick N times: high aux from ramp level N.\nNo clicks = never (255). Also sets POVD brightness.';
    case 'aw2016_level_lo': return 'Off → 7C to the "low" pattern, then Off → 8H.\nOnly lights with an aux RGB chip (2026 and later).';
    case 'aw2016_level_hi': return 'Off → 7C to the "high" pattern, then Off → 8H.\nOnly lights with an aux RGB chip (2026 and later).';
    case 'aw2016_level_on': return 'In an aux channel mode (in Ramp or a strobe) → 8H.\nOnly lights with an aux RGB chip.';
    case 'aw2016_level_povd': return 'Battery check (Off → 3C) → 1H (Batt Color mode) → 8H\nsets the peak POVD brightness.';
    // Strobes & Blinkies
    case 'strobe_type': return 'Off → 3H opens it. 2C = next, 4C = previous strobe mode.\nThe mode you leave in is remembered.';
    case 'strobe_channels': return 'In that strobe mode, 3C: next channel mode\n(saved for each strobe mode).';
    case 'strobe_delays': return 'Party or tactical strobe: 1H = faster, 2H = slower.';
    case 'bike_flasher_brightness': return 'Bike flasher: 1H = brighter, 2H = dimmer.';
    case 'beacon_seconds': return 'Off → 3C → 2C → 2C (Beacon) → 1H.\nHold: one blink per second.\nRelease after N seconds for an N-second beacon.';
    // Lockout & Tactical
    case 'autolock_time': return 'Lockout (Off → 4C) → 10H, item 1.\nClick N times for N minutes. No clicks = off.';
    case 'tactical_levels': return `Tactical (Off → 6C) → 7H: release after blink 1, 2 or 3 for that slot.\n1–${rs} = level, 0 = last-used strobe,\n${rs + 1} = party strobe, ${rs + 2} = tactical strobe, ${rs + 3}+ = the next strobes in order.`;
    // Battery & Voltage
    case 'voltage_correction': {
      const v = voltCorr(b);
      const st = v.step.toFixed(2);
      return `Battery check (Off → 3C) → 7H, item 1.\n${v.center} = no correction; each click is ${st} V\n(${v.center - 1} = −${st} V, ${v.center + 1} = +${st} V).`
        + (v.center >= 10 ? ' 1H adds 10.' : '');
    }
    case 'post_off_voltage': return 'Battery check (Off → 3C) → 7H, item 2.\nClick N times for N seconds. No clicks = off.';
    case 'blink_channel': return 'Battery check (Off → 3C) → 3C:\nnext channel for number blinks.';
    // Thermal
    case 'therm_ceil': return 'Off → 3C → 2C (Temp check) → 7H, item 2.\nClick once per °C above 30 (20C = 50 °C). Maximum 70 °C.';
    case 'therm_cal_offset': return 'Off → 3C → 2C (Temp check) → 7H, item 1.\nClick once per °C of the current temperature (21C = 21 °C);\nthe light works out the offset. A factory reset also calibrates it.';
  }
  return null;
}

/** Whether the command goes through a config menu (so the menu note applies). */
export const usesMenu = (text: string) => /\bitem \d|→ 7H: release|→ 9H: release/.test(text);
