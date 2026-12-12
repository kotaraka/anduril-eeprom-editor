# Development notes

Working notes for picking the project up again: where things stand, how the
pieces fit, the firmware details the UI depends on, and what is still open.

Site: https://kotaraka.github.io/anduril-eeprom-editor/  
Version: 1.5.0 (`app/package.json`). The app shows it on the start screen.
Tags with releases (portable HTML attached): `v1.1` (before presets), `v1.2` (presets), `v1.5` (read from light).

## Status (2026-12-12)

- Maps cover 10 releases, r2023-12-03 to r2026-12-11 (trunk is left out while it
  is the same as the newest release). That's 54 distinct layouts and about 800
  builds, all compiling with 0 errors.
- Plus one unofficial entry, "Loneoceans (unofficial)": the loneoceans fork
  (trunk 028c70c), 19 Hank/FireFlies Lume lights only. See *Unofficial forks*.
- 46 tests pass (`npm test`), and the coverage audit runs over every build.
- Deploys to Pages on every push to `main`.
- Not done yet:
  - No GitHub release yet: run the *Release* workflow by hand with version `1.0`.
    Tag pushes from some networks fail, so use the workflow's version input
    instead of pushing a tag.
  - The weekly *Update EEPROM maps* workflow has never run on GitHub. Start it
    once by hand to check it.

## Layout

```
app/                       Preact + TypeScript + Vite 6, Node 22
  src/app.tsx              screens: start, new, pick (open), editor, dialogs
  src/fields.tsx           one editor per field kind (sliders, aux cards, tint rows…)
  src/style.css
  src/core/hex.ts          Intel HEX read/write (keeps the record length)
  src/core/maps.ts         map types, decode/encode, release fit/compat, aliases
  src/core/catalog.ts      field metadata, tabs, labels, validation, meaning mapping
  src/data/maps.json       generated, don't edit by hand
  tests/                   vitest; fixtures are real dumps (r2025-07-07)
tools/extract/             map generator (Python + avr-gcc + pyelftools)
.github/workflows/         deploy.yml, maps.yml (weekly, Mon 06:17 UTC), release.yml
```

There are two builds. `dist/` is the PWA (vite-plugin-pwa). `dist-single/index.html`
is the portable single file (vite-plugin-singlefile). The `__SINGLE__` and
`__VERSION__` defines are set in `vite.config.ts`.

## Map generation

`tools/extract/update-maps.sh` runs `meta.py`, then `run-all.sh`, then `pack.py`:

- `meta.py` lists the `r20*` tags since 2023-12-01, plus trunk if it is ahead,
  and writes `releases.json`.
- `run-all.sh` makes one git worktree per ref and compiles every MODELS target
  with `-gdwarf-4 -fno-eliminate-unused-debug-types`. Linking uses
  `-Wl,--noinhibit-exec`, so builds that are too big for flash still give a map.
- `extract.py` reads the following from the ELF:
  - from DWARF: the `struct Config` layout and the `cfg` defaults from .data;
  - the enums: aux_patterns, aux_colors, channel_modes, strobe_modes;
  - the `channels[]` flags (`flags`, or `has_args` in older releases).
  It reads the macros from `avr-gcc -E -dM`. These include the
  POLICE_COLOR_STROBE_CH1/CH2 colors.
- `pack.py` removes duplicate layouts and trait sets and writes
  `app/src/data/maps.json`.

Device packs: ATtiny 3.4.278 (attiny1616 family) and AVR-Dx 2.8.343 (avr32dd20).
`run-all.sh` symlinks both into each worktree.

## Unofficial forks

- `tools/extract/forks.json` lists each fork: id, label, repo, branch, models.
  `forks.py` clones the branch tip, builds only those models, writes
  `raw/<id>.json` (ref = id) and `forks-meta.json` (commit, date, label).
  `pack.py` marks the entry `unofficial` and puts it after the official
  releases.
- loneoceans/anduril split from ToyKeeper in Dec 2023. It took ToyKeeper's
  config changes up to about r2025-07-07 and has nothing newer.
  - Its non-Lume lights are identical to r2025-07-07, so they are not included.
  - Its Lume builds use a 45-byte layout: channel modes are Main plus the 7 aux
    colors (no HSV), with no channel args, no AW2016 levels and no aux_while_on.
    ToyKeeper's Lume builds (r2026-09-12 and later) use 65–69 bytes.
- Included models: 0200–0206, 0281–0284, 0443, 0444, 0451–0453, 0461–0463.
  0441 and 0445 are FireFlies but not Lume. The 42xx loneoceans-* lights and
  the Lumintop FW3X Lume1 are left out on purpose.
- In the app:
  - "latest release" logic (newest default, filling missing fields) only looks
    at official releases;
  - a fork is always its own compatibility group;
  - on a tie the official release is picked first;
  - the Move box says "Stay on Loneoceans" when the file came from the fork.

## Presets (.prst)

- `app/src/core/preset.ts`. A preset is JSON (`format: anduril-eeprom-preset`)
  with a list of items `{id, label, value, text}`:
  - `value` is the by-meaning value from `toSemantic`;
  - `text` is how it looked on the light it was saved from.
- Item ids are field keys, except:
  - the three ramp arrays are split per ramp (`ramp_stepss.0` = smooth ramp
    speed, `.1` stepped, `.2` Simple UI);
  - the button LED is split into `aux1_mode.off` and `aux1_mode.lockout`.
- Applying a preset (`planPreset`):
  - builds a partial semantic profile and runs `fromSemantic` over the current
    settings, so only the preset's settings change;
  - items this build doesn't have are skipped;
  - items that can't be carried over (for example a channel the light doesn't
    have) are shown as "not applied" or "partly applied".
- In the editor header: Save preset (lavender) and Load preset (mint). Save
  lists every setting grouped by tab. "Changed from default" leaves out
  calibration (voltage correction, thermal offset).

## Read from light (zeroflow's widget)

- `app/src/core/light.ts` and `ReadLight` in `app.tsx`. The widget module
  (`WIDGET_URL`, zeroflow.github.io, `widget/v1`) is imported the first time the
  screen opens. One `<anduril-light>` element is kept for the whole session
  (parked in a hidden `#light-holder` div between screens), so its connection
  and backup survive for a later write.
- `identify()` turns `read()`'s result into a map:
  - finds the release whose date is the light's build date, for its model;
  - checks the widget's layout (when it has one) field by field against ours;
  - checks that the EEPROM fits.
  On an exact fit it opens straight in the editor; otherwise it goes to the
  Open dialog preselected. A light that never saved (no 0xA5) opens with its
  build's defaults and a note.
- Testing without hardware: in the widget repo run `npm ci --ignore-scripts &&
  npx vite --port 5174`. Serve the app (`npx vite preview`), and in Playwright
  route `https://zeroflow.github.io/**` to localhost:5174 (strip
  `/anduril-webflasher`, add `access-control-allow-origin: *`, block service
  workers). Open the app with the widget's fake-light query, e.g.
  `?fake=attiny1634&hex=hank-emisar-2ch-fet&settings=saved`,
  `?fake=avr32dd20&hex=hank-lume-x1` (never saved), or
  `?fake=attiny1634&vendor=hank-emisar-d4v2&settings=saved` (vendor build).
- Writing to the light is not built yet. The widget's `write()` only accepts
  builds in its catalog (r2025-07-07, r2026-09-12, r2026-10-26, r2026-12-11, or
  an identical layout). A request for an EEPROM-only write for other builds is
  drafted for the author.

## Firmware facts the UI relies on

- **Marker:** the EEPROM starts with the 0xA5 marker at `eepStart` (always 0),
  then `struct Config`. So a field's address is its offset + 1. Without A5 the
  firmware ignores the EEPROM and writes its defaults on the next save. The raw
  view grays everything out and offers "Restore 0xA5". No current build uses
  wear-levelling.
- **Channel flags:** 1 = HAS_ARGS, 2 = IS_AUX.
- **Auto tint argument:** bit 6 (0x40) means reversed. The blend runs from Ch.1
  at the bottom of the ramp to Ch.2 at the top, and reversed swaps that. 3H on the
  light flips it.
- **Other channel arguments:** CM_WHITE_RED takes the red ratio. CM_HSV takes the
  hue. On the D4K 3-channel build, r maps to Ch.1 (main2), g to Ch.2 and b to Ch.3.
- **Aux byte:** `(pattern << 4) | color`. r2026-12-11 adds the color Black = 0,
  which moves the other colors up by one. Settings are carried between releases
  by meaning (`toSemantic` / `fromSemantic`), never by raw byte.
- **Button LED:** stored as `aux1_mode` (4-bit, off/lockout) or, in older
  releases, `indicator_led_mode` (2-bit). No build stores both a button LED and
  the RGB aux settings.
- **Voltage correction:** older releases use centre 7 with 0.05 V steps. Newer
  ones use centre 20 with 0.01 V steps.
- **Police color strobe:** the colors are fixed at compile time. The stored
  strobe channel for it is loaded but overridden.
- **Strobe 2C order:** follows the enum, so lists start at the default strobe
  (usually candle).
- **Manual memory:** 10C copies the level, the channel mode and every channel
  argument into the `manual_memory*` fields. 1C from off, or the end of the
  timer, copies them back over the live fields. While `manual_memory` = 0 those
  fields aren't read, so the editor shows them on gray but keeps them editable.
  10C on the light overwrites them, so to keep values set here, turn memory on
  by setting the level in the editor.

## Opening files

- The light comes first, then the release that wrote the file. Lights the file
  fits are listed first.
- If the file fits no release for that light, the release is **Unknown**. The
  file is then read into a release you choose, with missing fields filled from
  that light's newest release and extra bytes kept with a warning.
- Optional step 3 moves the settings to another release through the Switch
  dialog, which shows new settings, lost settings and changed options.
- Recent files reopen through the same dialog with the last choices preselected.
  The entry stores the original file text and the selection
  (`model, ref, into, target`). There is a Clear recent button.

## UI conventions

- Tabs: Ramp, Channels & tint, Aux LEDs, Strobes & blinkies, Lockout & tactical,
  Battery & voltage, Thermal, then Raw bytes.
- Marks:
  - orange dot = changed from default;
  - blue dot = new setting to review;
  - pink dot = couldn't be carried over;
  - purple ring = options changed;
  - red ! = out of range.
  Tab badges use the same colors, and a legend sits below the panel.
- Header row 1: the home button (army-green frame), one "light - release"
  button, Reset all, Save. Row 2: file name, status pills, and "Model: XXXX".
- Light list tints: Hank 0111–0284 pale green (#EEF7EC), FireFlies 0411–0463
  pale blue (#EBF3FC).
- Save dialog:
  - bytes per line defaults to 32, which is what avrdude writes;
  - the button is green when every check passes and red when any check fails,
    but works either way;
  - it shows the avrdude command for USBasp or SerialUPDI, with a copy button.

## Ideas not started

- Use ToyKeeper's exact wording for the tint ramp style options.
- Drop the bytes-per-line selector.
- Flash straight from the browser over WebUSB / Web Serial.
- Run the maps workflow daily instead of weekly.
- Build trunk snapshots, or accept a 15C version number, to identify
  unofficial or in-between builds.
- Import a custom map for a self-built firmware.

## Commits

Author `kotaraka <kotaraka@users.noreply.github.com>`, short imperative
messages, no trailers.
