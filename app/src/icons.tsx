// SPDX-License-Identifier: GPL-3.0-or-later
// Outline icons for the editor's tabs: 24x24 grid, 2px round strokes,
// drawn in the current text colour.
import type { JSX } from 'preact';

const PATHS: Record<string, JSX.Element> = {
  ramp: <><rect x="3.5" y="14" width="4" height="6.5" rx="1" /><rect x="10" y="9.5" width="4" height="11" rx="1" />
    <rect x="16.5" y="4" width="4" height="16.5" rx="1" /></>,
  channels: <><circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" /></>,
  aux: <><path d="M8 15V10a4 4 0 0 1 8 0v5" /><path d="M6 15h12" /><path d="M10 15v6M14 15v4" />
    <path d="M12 2.2v1.6M5 5.3l1.2 1.1M19 5.3l-1.2 1.1" /></>,
  strobes: <path d="M13.5 2.5L5.5 13.5h6l-1 8 8-11h-6z" />,
  lockout: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7.5a4 4 0 0 1 8 0V11" /><path d="M12 15v2" /></>,
  battery: <><rect x="2.5" y="7" width="17" height="10" rx="2" /><path d="M21.5 10.5v3" />
    <path d="M6.5 10.5v3M10 10.5v3M13.5 10.5v3" /></>,
  thermal: <><path d="M10 13.6V5a2 2 0 0 1 4 0v8.6a4 4 0 1 1-4 0z" /><path d="M12 9.5v6.5" /><path d="M17 6h2M17 9.5h2" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5" /><circle cx="12" cy="7.8" r="0.6" /></>,
  raw: <><rect x="6.5" y="4" width="11" height="16" rx="2" />
    <path d="M3.5 8h3M3.5 12h3M3.5 16h3M17.5 8h3M17.5 12h3M17.5 16h3" /><circle cx="9.5" cy="7.5" r="0.6" /></>,
  // start page: New from a release (a new page), Open EEPROM .hex (a folder), Read from light (a flashlight),
  // Light database (a database cylinder)
  newfile: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M12 11.5v6M9 14.5h6" /></>,
  folder: <><path d="M3.5 18.5V6A1.5 1.5 0 0 1 5 4.5h3.6a1.5 1.5 0 0 1 1.2.6l1.4 1.9h6.3A1.5 1.5 0 0 1 19 8.5V10" />
    <path d="M3.5 18.5l2.4-7.1a1.5 1.5 0 0 1 1.4-1h13a1 1 0 0 1 .95 1.32L19 18.5a1.5 1.5 0 0 1-1.4 1h-13a1 1 0 0 1-1.1-1z" /></>,
  flashlight: <><rect x="1.5" y="9.5" width="10" height="5" rx="1.2" /><path d="M11.5 9.5l2.5-2.5h1.5v10H14l-2.5-2.5" />
    <path d="M18.2 8.6l2.6-1.5M18.6 12h3M18.2 15.4l2.6 1.5" /><path d="M5 9.5V8h3v1.5" /></>,
  database: <><path d="M4 6c0-1.66 3.58-3 8-3s8 1.34 8 3-3.58 3-8 3-8-1.34-8-3z" /><path d="M4 6v12c0 1.66 3.58 3 8 3s8-1.34 8-3V6" />
    <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" /></>,
  // Automatic Firmware Update: a microchip with a lightning bolt (the firmware being flashed)
  flashup: <><rect x="6" y="6" width="12" height="12" rx="2" />
    <path d="M9.5 2.5V6M14.5 2.5V6M9.5 18v3.5M14.5 18v3.5M2.5 9.5H6M2.5 14.5H6M18 9.5h3.5M18 14.5h3.5" />
    <path d="M12.6 8.8l-2.4 3.4h3.6l-2.4 3.4" /></>,
  // load into the editor: an arrow down into a tray
  load: <><path d="M12 3.5v10.5" /><path d="M7.5 9.5L12 14l4.5-4.5" /><path d="M4 15v3.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V15" /></>,
};

export const TabIcon = ({ id, cls = 'tabicon' }: { id: string; cls?: string }) => (
  <svg class={cls} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{PATHS[id]}</svg>
);
