# Development notes

Working notes for picking the project up again: where things stand, how the
pieces fit, the firmware details the UI depends on, and what is still open.

Site: https://reforge.kotarak.net/ (custom domain; https://kotaraka.github.io/anduril-eeprom-editor/ redirects to it)  
Version: 2.2.8 (`app/package.json`). The app shows it on the start screen.
Tags with releases (portable HTML attached): `v1.1` (before presets), `v1.2` (presets), `v1.5` (read from light),
`v1.6` (widget bundled from the fork, own catalog), `v1.7` (Reforge name, Android widget), `v1.7.1` (write converts
by meaning when only meanings differ), `v2.0` (light database), `v2.0.1` (Update DB after switching release, New Read), `v2.1.0` (maps for the 2023 releases
before r2023-12-03, Hex Editor custom length, voltage correction steps per release, visit counter), `v2.1.1`
(start page icons and label, model-first Save names, firmware .hex files refused on open), `v2.1.2` (renamed
Kotarak's Anduril Config Reforge), `v2.1.3` (Automatic Firmware Update), `v2.1.4` (Loneoceans firmware choice, stray out-of-range values),
`v2.1.5` (finishing interrupted updates), `v2.1.6` (adapter reconnects; branch `rel-v2.1.6`, the line without
downgrades), `v2.2.0` (Automatic Firmware Update to any ToyKeeper release since 2025, downgrades included), `v2.2.1` (catalog lists from
the network first), `v2.2.2` (Back in the lower right corner on the widget screens), `v2.2.3` (Flash as 0281/0282,
0283/0284; Update to follows the light's model), `v2.2.4` (ranges that follow the firmware), `v2.2.5` (strobe speed
checked before updates), `v2.2.6` (adapter box in the widget), `v2.2.7` (one adapter at a
time, Not selected, adapter keys only choose), `v2.2.8` (Automatic Firmware Update card text), `v2.2.9` (added Easter Egg for flashing custom firmware), `v2.2.10` (updated Easter Egg for flashing custom firmware), `v2.2.11` (updated Easter Egg for flashing custom firmware), `v2.2.12` (Lume N1 model change), `v2.2.13` (new list colors, outline on the open editor section, Template mode in Save Preset), `v2.13.0` (Auto Preset; numbered on purpose after 2.2.13), `v2.15.0` (the widget's release lists load in the background; numbered on purpose after 2.13.0).
1.x is the line without the database.

## Status (2026-12-12)

- Maps cover 10 releases, r2023-12-03 to r2026-12-11 (trunk is left out while it
  is the same as the newest release). That's 54 distinct layouts and about 800
  builds, all compiling with 0 errors.
- Plus two unofficial entries: "Loneoceans (unofficial, latest)" (trunk 028c70c, 19
  Hank/FireFlies Lume lights) and "Loneoceans (unofficial, before Feb 2026)"
  (f9a8022, the 9 lights that existed before the 30c0e77 layout change). See
  *Unofficial forks*.
- 58 tests pass (`npm test`), and the coverage audit runs over every build.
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

- `meta.py` lists the `r20*` tags since 2023-01-01, plus trunk if it is ahead,
  and writes `releases.json`.
- Releases before r2023-12-03 (r2023-05-30, r2023-06-29, r2023-10-01, r2023-10-31) have the
  old flat tree: `spaghetti-monster/anduril/` with one `cfg-<name>.h` per light and its own
  `MODELS` (model, name, MCU; `(old…)` rows skipped). `extract.py` builds those the way the old
  `bin/build.sh` did (`-DCFG_H=cfg-<name>.h -I.. -I../.. -I../../..`, a stub `version.h`).
  ToyKeeper was moving lights to the multi-channel code during 2023, and lights not yet moved
  don't compile in those tags, so they have fewer builds (r2023-05-30 and r2023-06-29 only the
  Emisar/Noctigon multi-channel lights and the attiny1616 ones). r2022-10-21 and older have no
  `struct Config` and can't be mapped this way. In r2023-05-30 and r2023-06-29 channel modes are
  `#define CM_x n` macros and the args flags a `CHANNEL_HAS_ARGS` bitmask; the extractor reads
  those when there is no enum or `channels[]` table.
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
- The Maps workflow runs daily, but a scheduled run first lists ToyKeeper's tags
  and trunk and each fork's branch (`git ls-remote`) into
  `tools/extract/upstream-state.txt` and stops when that file is unchanged, so
  it only rebuilds after something moved upstream. Run it by hand to force a
  rebuild.
- Loneoceans history (checked 2026-12-13 over all 24 commits since July 2024):
  - Layout changed once, at 30c0e77 (2026-02-15, "roll in some Anduril
    updates"), for every model that existed then (0281, 0282, 0443, 0444,
    0451, 0452, 0461–0463). `forks.json` builds the older layout from f9a8022
    as `loneoceans-2025`; `forks.py` takes a pinned `commit` for that.
  - Defaults changed within a layout: 0281 in Sept 2024 (d83ebb7, 75114d6,
    21022dd), and most models at e1917f5 (2026-02-18, post-off voltage 4 s ->
    0). Lume N1, Lume X1-C and Lume10 haven't changed since they were added.
  - `fork-history.py` (run by `update-maps.sh`) builds every commit since
    `history.since` and writes each distinct set of defaults to
    `forks-history.json`, under the fork release with the same layout.
    `make-catalog.py --history` turns them into layout-only releases
    `<fork release>-<commit>` (e.g. `loneoceans-30c0e77`), so the widget
    matches a light by its defaults whatever commit it was built from.
  - The hash a light reports isn't proof of its source: Loneoceans builds have
    no dirty marker. A light reporting 7b19a51 carried e1917f5's defaults.
  - Shipped lights seen with such a hash: Hank 0201 hank-lume-n1 (avr32dd20)
    reports 653607d (2026-04-14), but Lume N1 support was only committed at
    584d524 (2026-06-25), so it was built from 653607d plus uncommitted Lume N1
    files. It comes after the 30c0e77 layout change and nothing settings-related
    changed for 0201 up to 028c70c, so the current Loneoceans map fits; reads
    and writes work (checked on a real light, 2026-12-13). No action needed if
    a report names this commit.
  - `identify()` opens a commit build in the fork release whose layout the
    widget matched; a never-saved light shows the defaults found in its flash
    (`lightDefaults`), not the map's.

## Presets (.prst)

- `app/src/core/preset.ts`. A preset is JSON (`format: anduril-eeprom-preset`)
  with a list of items `{id, label, value, text}`:
  - `value` is the by-meaning value from `toSemantic`;
  - `text` is how it looked on the light it was saved from.
- Item ids are field keys, except:
  - the three ramp arrays are split per ramp (`ramp_stepss.0` = smooth ramp
    speed, `.1` stepped, `.2` Simple UI);
  - the button LED is split into `aux1_mode.off` and `aux1_mode.lockout`.
- The loaded preset lives in `App` (`loadedPreset`), so it stays loaded when another file is
  opened. Its name shows in the header box under Load/Save preset ("No Preset Loaded" when
  none); Apply preset (under Write to light) reopens the apply dialog for the current file.
- Applying a preset (`planPreset`):
  - builds a partial semantic profile and runs `fromSemantic` over the current
    settings, so only the preset's settings change;
  - items this build doesn't have are skipped;
  - items that can't be carried over (for example a channel the light doesn't
    have) are shown as "not applied" or "partly applied".
- In the editor header: Save preset (lavender) and Load preset (mint). Save
  lists every setting grouped by tab. "Changed from default" leaves out
  calibration (voltage correction, thermal offset).
- "Apply defaults to unchanged settings (Template mode)" (2.2.13; off, unless the loaded preset was saved with it): a template
  that forces a few values and resets the rest, for any light and release. Ticks stay the user's: only ticked settings
  go into the file.
  - Ticked settings at this build's default get `default: true` in the file, next to their `value`: older versions
    of Reforge don't know the mark and apply the value, as for any preset.
  - The file's `defaults` is `'all'` when everything but calibration was ticked, else `'ticked'`. With `'all'`,
    `planPreset` starts from the build's defaults: settings the source light didn't have (`extra` rows, "Not in the
    preset") and values this light can't take end up at default too. Calibration only when it was ticked.
  - Settings reset this way aren't marked for review (`presetFresh`).

## Light database (.ardb, 2.0)

- `app/src/core/db.ts` (file format, conversion), `app/src/core/handle-store.ts` (remembering the file),
  UI in `app.tsx` (`DbState`, `withLight`, `ReadLight`, `DbList`, `DbWrite`, the editor's `dbstrip`).
- JSON `format: anduril-eeprom-reforge-db`, `version: 1`, `lights: DbLight[]`, one entry per light:
  `serial`, optional `nickname`, `model`, `name`, `release` and its `commit`, `settings` (raw, in that map),
  `meaning` (the same by meaning, `toSemantic`), `updated`.
  - Raw settings are used while the entry's map is the same release and commit (`entryBuild`). The fork's
    "latest" and trunk maps move on, so an entry whose commit no longer matches is read by `meaning` instead;
    a test checks every setting of every build of the newest release and both Loneoceans maps round-trips.
  - Serials are matched case-insensitively; `lightSerial()` treats none, all-0 and all-F as no serial.
- Lights without a serial (ISP: the widget reports none for USBasp reads) get an ID `ISP-` + 12 hex digits
  (`newManualId`). Read from light offers new (always the default) / "this is…" (stored ISP lights, same model first) / don't save;
  Automatic Firmware Update adds each one it updates as a new light with a default name (`store`), never replacing a stored
  one, as nothing tells it which light it is; default names count up per model (`nextManualName`: "name #1", "#2", …).
  Only a successful write is stored: a light that was already up to date, with a serial or not, leaves the database as it is;
  Update EEPROM from DB asks which stored light; Write To Light asks whether the connected light is the stored
  one (decides calibration).
- Read rules (`withLight`): new serial → added (checkbox, on by default); known + no 0xA5 marker → the editor
  opens with the stored settings converted to the light's release; known + saved settings → the light's own.
  Only Update DB (editor), Store in DB (after Write To Light), Add to DB, and a successful Update EEPROM from DB
  (which stores what it wrote, in the release the light runs) change an entry.
- Calibration (`CALIBRATION` in preset.ts: voltage_correction, therm_cal_offset) belongs to one driver:
  `planLightWrite(..., { keep })` keeps the light's own when the document came from another light
  (`doc.serial` differs from the connected light).
- Update EEPROM from DB: `planLightWrite` from the stored build, `writeEeprom` always called (the widget compares
  bytes and writes nothing when equal) with `require: { serial }` so a swapped light is refused.
- `DbState.origin`: `new` until saved or opened from a file. Lights read into a new database (no file open yet)
  are merged into the file opened next (`mergeLights`, the file's own entries win). Replacing a file with unsaved
  changes asks first.
- Saving: Chrome/Edge on a computer write through a File System Access handle, kept in IndexedDB so the file
  reopens next visit (by itself once the person allows "every visit", else a Reopen button); everything is
  feature-detected and does nothing elsewhere (Firefox, Safari, phones, file: pages). Elsewhere Save DB downloads.
  `stamp` (lastModified) is checked before writing, so a file changed in another tab or computer isn't
  overwritten without asking.
- Update DB is also active when the entry is stored for another release, model or map commit than the one open
  (`entryElsewhere`), so switching to the release a light will be updated to and pressing Update DB stores it for
  that release. Dates show as the local day (`localDay`); the file keeps UTC.
- New Read (read screen): `storeRead` builds the document Open in would (`docFromRead`, the preselected release when
  the build date isn't a release) and runs `withLight` without opening it, then calls the widget session's
  `startOver()` before reading again: the widget otherwise reuses its last reading for "the same light", and ISP
  lights (no serial) all look the same to it. A known light with saved settings can replace its stored ones
  (`LightOpen.replace`). Each read adds a line to the screen's list; Save DB sits there while unsaved.
- Tagged configurations: a document not read from a light (New from release, a file) can be stored with a tag
  (editor strip: "enter DB tag", Store in DB). It gets an ID `CFG-` + 12 hex digits (`newConfigId`), is listed as
  "configuration (no light)", and is never matched to a light (reads, Update EEPROM from DB and the ISP "this is…"
  list ignore it). Load it and Write To Light to apply it to any light of that model; that light keeps its own
  calibration (`doc.serial` differs), and the write result offers to store it for that light. The strip's buttons
  are right-aligned (also when they wrap on a phone), so Update DB and Save DB don't move when Load from DB appears.
- Show / Edit DB: numbered by entry order; rename in place, × delete, Load into the editor; search; sort by entry,
  name, release date, model; draws 200 rows at a time (measured: 10 000 lights open in about 0.1 s; a light
  is about 2.5 KB of file).

## Read and write a light (zeroflow's widget, bundled)

- The widget is built from the fork `kotaraka/anduril-webflasher` (MIT),
  currently identical to upstream zeroflow/anduril-webflasher db26cc7. The fork's
  `MODEL.0.<hash>` change (see below) was taken upstream as d4fb7a8. The bundle
  is committed in `app/src/vendor/anduril-light/` with its LICENSE and a
  `SOURCE` file naming the commit.
- Android: since db26cc7 the widget reads and writes over WebUSB with a
  CH340-based UPDI adapter (1A86:7523) in Chrome on Android; it picks that
  route itself, the editor does nothing extra. iOS has no WebUSB or Web Serial. Update: `tools/widget/update-widget.sh <fork checkout>` (sync the
  fork with upstream on GitHub first). Vite aliases `@anduril-light` to it, so
  it is a lazy chunk on the site and inlined in the portable file.
- Catalog: the widget identifies a light by its flash. Either identical to a
  release hex, or containing a build's default settings exactly once
  ("layout-only" releases). `tools/catalog/make-catalog.py` copies the fork's
  `public/` catalog and adds a layout-only release for every other release in
  `maps.json` and for Loneoceans (tag `loneoceans`), converted from our layouts.
  Fork releases carry `fork: {id, name, commit}` like upstream's own Loneoceans
  entries (`loneoceans-<commit>`, undated), which stay in the catalog; the
  widget shows a fork match as "loneoceans/anduril, commit …". Conversion:
  `u16` when the element size is 2, `i8` when signed, else `u8`; facts from the
  traits' enums without sentinels, only when a stored setting uses them.
  `make-catalog.py <fork>/public maps.json out --check` rebuilds the fork's own
  releases and compares: 345 of 348 identical (the 3 missing are a devkit build
  we don't map). The deploy workflow checks out the fork at the `SOURCE` commit
  and runs `tools/catalog/build-catalog.sh` into `app/public/catalog/`
  (gitignored, ~15 MB, mostly the fork's release hex files). The service worker
  caches it on use, not up front. The element gets `catalog=` the site's
  `catalog/` (the portable file uses the hosted site's).
- `app/src/core/light.ts` and `ReadLight` in `app.tsx`. One `<anduril-light>`
  element is kept for the whole session (parked in a hidden `#light-holder` div
  between screens), so its connection and backup survive for a later write.
- Fork builds without release tags: Loneoceans builds store `MODEL.0.<git hash>`
  in place of `MODEL.YYYY-MM-DD` (`bin/version-string.sh` falls back to
  `0.<hash>` when `git describe` finds no tag), e.g. `0461.0.7b19a51`. Upstream's
  widget couldn't parse that, so such lights were never matched or written. The
  fork reads it as build `0.7b19a51`; matching by defaults takes the newest
  release, and `write()` accepts an image made for that build. In the editor,
  `commitOf()` / `buildText()` handle it and `identify()` opens such a light in
  the unofficial release that has its model.
  Built in a checkout that has ToyKeeper's tags, a fork reports the nearest
  tag instead (Loneoceans: `0461.2023-12-03+36`, `#1` when dirty). No release
  with such a model has that date, so `identify()` then takes a fork release
  whose layout and EEPROM fit the light exactly (`forkFits`).
- `identify()` turns `read()`'s result into a map:
  - finds the release whose date is the light's build date, for its model;
  - checks the widget's layout (when it has one) field by field against ours;
  - checks that the EEPROM fits.
  On an exact fit it opens straight in the editor; otherwise it goes to the
  Open dialog preselected. A light that never saved (no 0xA5) opens with its
  build's defaults and a note.
- Write To Light: a header button (brown like Save…, red when the marker isn't
  0xA5 or a value is out of range) opens `WriteLight`, which uses the widget's
  `writeEeprom()`:
  1. `read()` first (the write reuses its connection and backup);
  2. `planLightWrite()` in `light.ts` picks the map of the firmware the light
     runs: the file's build or a release whose layout agrees with the widget's
     (`r.layout`), else the release its version names (`identify`), else the
     file's build if the light's EEPROM fits it exactly; otherwise it refuses.
     A file of another layout is carried over by meaning (`fromSemantic`, with
     the light's current settings as the base, so what can't carry stays);
  3. `writeEeprom({ eeprom, madeFor: { model, build } = the light's own version,
     version: 'strict', layoutMode, note })`. `eeprom` is Intel HEX of only the
     marker and settings block (`segmentHex`): every other byte stays as on the
     light. `layoutMode` is `enforce` when the widget knows the build (it checks
     and lists the changes by meaning), `advise` when it doesn't (it writes the
     bytes after the user confirms, with its warning). `note` is the editor's
     list of changes against the light's settings (max 500 characters);
  4. the result shows the widget's changes when `layoutChecked`, else the
     editor's, plus any `layoutWarnings`.
  A fork commit the widget doesn't recognize (newer than the maps) is a guess:
  `identify()` sends it to the Open dialog when the light never saved, and
  `planLightWrite()` refuses it unless the light's saved EEPROM fits the map
  exactly. Refusals carry `reportUrl()`, a prefilled new issue on the repo
  (model, version string, MCU; never the serial).
  The old `write()` with `madeForDates()` retries is no longer used
  (`madeForDates` is kept, with its tests).
- Testing without hardware: build the widget with its fake lights,
  `tools/widget/update-widget.sh <fork> --dev /tmp/wdev`, then
  `WIDGET_DEV=/tmp/wdev/anduril-light.js npx vite build` with the catalog built,
  and `npx vite preview`. Open the app with a fake-light query, for example:
  - `?fake=attiny1634&hex=hank-emisar-2ch-fet&settings=saved` (current release)
  - `?fake=avr32dd20&hex=hank-lume-x1` (never saved)
  - `?fake=attiny1634&vendor=hank-emisar-2ch&release=r2024-04-20&date=2024-04-20&settings=saved`
    (older release, from our layout-only catalog)
  - `?fake=avr32dd20&vendor=hank-lume-n1&release=loneoceans&date=2026-10-22&settings=saved`
  Never deploy a `WIDGET_DEV` build. In Playwright, press the widget's own keys
  (connect, then write in its panel).

## Automatic Firmware Update (2.1.3)

- `app/src/core/update.ts`: `updateTarget()` picks the newest OFFICIAL ToyKeeper release (never trunk, never a
  fork) that has the light in the maps and its firmware in the catalog (`firmwareIndex()` from the release
  manifests' `entries[].modelNumber` with a hex `file`); a newer release whose firmware hasn't reached the
  catalog is passed over. `planUpdate()` identifies the light (`identify()`, refuses anything not exact or
  whose flasher layout disagrees), refuses downgrading an official release, asks (`confirm`) before moving a
  Loneoceans or trunk light to the official release, and carries the settings over by meaning onto the
  target's defaults (so settings new in the target keep their defaults; `fresh` flags them). A light with no
  marker gets its DB entry when given, else the defaults. Output: `source` and the marker+settings segment
  as Intel HEX for the widget's 1-step `flash({ source: { build, model }, hexMode: 'enforce',
  eeprom: { bytes, layoutMode: 'enforce' }, require: { serial } })`.
- `FirmwareUpdate` in `app.tsx`: per light, a fresh read (`session.startOver()` first), the plan, a review
  only when there is something to accept (fork/trunk, losses), then `flash()`; the widget's own press stays.
  `keepBackup` (set once the widget is defined, or the element's own property hides the widget's setter)
  keeps each backup as a ZIP link in the log row. A failed flash with `detail.retry` offers Retry
  (`el.retry()`). Optional DB: lights with a serial are stored with `entryFor(to, settings, serial)`.
- The firmware index is read from `catalogBase()`, falling back to `SITE_URL + 'catalog/'`; the error names
  the address that failed. `SITE_URL` must be the custom domain (reforge.kotarak.net): the github.io
  address redirects there, and a page opened from a file can't follow that redirect for a fetch.
- Tests: `tests/update.test.ts` (every official build to the newest, every Loneoceans build ToyKeeper also
  has, new settings at defaults). Fake-light runs: `?fake=attiny1616&hex=sofirn-sp10-pro&release=r2026-10-26&settings=saved`
  (UPDI, serial), `?fake=attiny85&hex=hank-emisar-d18&release=r2026-10-26&settings=saved` (ISP),
  and the Loneoceans Lume N1 query above (review with Continue/Cancel).
- The site hosts the firmware itself, in the catalog copied from the fork (`tools/catalog/make-catalog.py`):
  nothing is fetched from zeroflow's site. New ToyKeeper firmware arrives when zeroflow adds it and the fork
  is synced (the maps update daily, so the maps can be a few days ahead of the firmware).

## Auto Preset (2.13.0)

- The Auto Preset checkbox and preset button on Automatic Firmware Update, above the widget: the preset goes on every light it updates.
  `core/auto-preset.ts`. Both are locked while a light is in progress. localStorage keeps the checkbox (`reforge.autoPreset`).
- The preset is read from its file again on every visit to the screen and when **Update this light** is pressed (`reloadAutoPreset`):
  `handle-store.ts` keeps the browser's handle to the file (IndexedDB, key `auto-preset`, read access only). `reforge.autoPresetFile`
  holds what was read last, only to show its name; it is never applied in place of a file that can't be read. Then the screen says
  why (permission, moved or deleted, not a preset) and **Update this light** stays off until that is fixed or the box is unchecked.
  After a reload the browser asks for permission again; the click that opens the screen is enough for that, else there is an **Allow** key.
- Phones, and browsers without file handles, can't read a file again: there the preset is a copy (`copy: true`), the screen says so,
  and saving a preset of the same name in the editor updates it (`presetSaved`).
- `withAutoPreset()` runs on every plan (`prep` in `FirmwareUpdate`), before the flash: `planPreset` on the carried-over settings, so
  firmware and settings still go in one `flash()` call. The light's own settings stay unless the preset is a template.
  Settings the release doesn't have are dropped without a word; new ones are at their defaults already (`carry`).
- Calibration in the preset is always left out: every light keeps its own.
- Losses, repairs and new settings the preset decides anyway are taken off the plan, so a template needs no review for them.
- A result that fails `validate()` (a floor above the light's own ceiling) isn't applied: `presetErr`, the review says why, and Continue
  updates without it. A light already up to date is left as it is, with the reason in the log.
- A light that already runs the release: `current()` writes only the settings (`planLightWrite`, `writeEeprom`), status `written`.
  Nothing is written when it already has them.
- A light whose settings fit no map (`planDefaultsUpdate`): the defaults with the preset on top, written with the flash.
- An interrupted update keeps the settings with the preset in them, and the preset's name and count (`Interrupted.preset`).
- The log line counts changes against the settings the light would have had without the preset.
- Tests: `tests/auto-preset.test.ts`, `tests/auto-preset-file.test.ts` (reading the file again).

## File names on Android

- Android adds the ending of a file's MIME type to a name that ends in something else: a `.prst` saved as `application/json` became
  `.prst.json`. `saveType()` (`core/preset.ts`) gives JSON only to names that end in `.json`, and `application/octet-stream` to all
  others; the save dialog gets no file types on phones. `ownName()` takes the extra `.json` off the name of an older file when it is opened.

## Loneoceans firmware mirror and choice (2.1.4)

- Loneoceans publishes .hex files only on his page (https://loneoceans.com/labs/lume/); his repo has none.
  Our builds of his repo don't match his files byte for byte (checked 2026-12-17 at the commit each file
  names, with avr-gcc 5.4, 7.3, 14.2 and 14.3: all differ from the jump table on), and some of his files
  were built from uncommitted changes (zeroflow's `scripts/forks/loneoceans.json`: the Lume X1 files say
  7b19a51 but carry e1917f5's defaults). So Reforge mirrors his files rather than building its own.
- `tools/loneoceans/mirror.py` (workflow `loneoceans.yml`, daily at 07:47 UTC after the maps run, and on
  pushes that change the mirror): reads every .hex linked on his page; takes the model and version string
  from inside the file (his page and file names have been inconsistent); recognises the build by its default
  settings, which must appear exactly once in the flash and equal the defaults of a Loneoceans layout in
  `maps.json` or a commit in `forks-history.json` (so the commit label is not trusted); keeps the newest
  published file per model. A newest file it can't recognise is skipped and the copy mirrored before stays.
  A page that can't be read changes nothing. Output: `app/public/loneoceans/` (the files and `index.json`:
  per file the model, published date, version, release whose layout it has, its defaults, SHA-256; plus
  Loneoceans commit dates since 2023 and the skipped files). Commits only when something changed, then
  starts the deploy (main only). First run 2026-12-17: 14 lights; the E12C (0445) is skipped, no
  Loneoceans map has it. All 14 SHA-256 equal the ones zeroflow recorded.
- `planLoUpdate()` in `update.ts`: only for a light that runs Loneoceans firmware (`isLoneoceans()`) and a
  model in the mirror. Target: `loBuild()`, the file's release layout with the defaults found in the file.
  Up to date when the light's build commit is the file's; refused when the light's commit is unknown or
  dated after the file was published (no downgrade). Source `{ file }`: the app downloads it from the
  mirror, checks the SHA-256 and passes `flash({ source: { hex } , hexMode: 'enforce', ... })`.
- UI: a Loneoceans light with a mirrored file always gets the review, with "Continue with latest
  [ToyKeeper / Loneoceans]" (ToyKeeper preselected; Loneoceans when ToyKeeper has no firmware for it).
  When the mirror has the model but the Loneoceans plan is refused, the review says why.
- Tests: `tests/update-lo.test.ts`. Fake-light run: `?fake=attiny1616&loneoceans&serial=0102030405060708090A`
  (on his 0461 file: Loneoceans is "already on it"; edit the test copy's `dist/loneoceans/index.json` to
  another version to see a Loneoceans flash; a wrong SHA-256 is refused before flashing).

## Choosing the map for an unknown build (2.1.5)

- A light whose model has no release at its build date (a development build, or a model added to the
  firmware before any release had it) used to be skipped by Automatic Firmware Update. Reported
  2026-12-18: a KR1AA (0162) on 2025-07-07+3; 0162 is first in r2026-08-11, whose 65-byte layout doesn't
  fit the light (45 bytes, the 2025 layout). Its flash holds r2025-07-07 D3AA (0161) defaults exactly.
- `mapChoices()` in `light.ts`: official and development maps for the same chip, whose layout the
  flasher's agrees with (when it reports one) and the saved EEPROM fits exactly (a light that never
  saved: only its own model or the firmware's defaults). Ranked: the map whose defaults are in the
  light's firmware (as the flasher found them, else searched for once in the read's flash), the light's
  own model from its build date on, the build date's release, then by date distance. General: no
  model is special-cased.
- `planUpdate(..., pick)` reads the light with the picked map (only one `mapChoices()` offers) and
  carries the settings to the newest release of the light's own model; a confirm line says which map.
  The review shows "Read the light's settings with [map]"; changing it re-plans.
- No map fits (`mapChoices()` empty): `planDefaultsUpdate()` offers the firmware alone. The review warns the
  settings will be lost; "Update with default settings" calls `flash()` without `eeprom` (the chip erase
  clears the EEPROM, the light starts on the new firmware's defaults); the backup ZIP keeps the old ones.
  Read from light's "No release layout fits" box points to it when the file came from a light whose model
  Reforge knows (it skips the others). A light on a newer build than the release is told that it's a downgrade
  (it isn't refused as in `planUpdate()`: this is the only way back to the newest release for it).
- Tests: `tests/mapchoice.test.ts` (that light's EEPROM).

## Lights from before 2023-05-30, and builds from before r2023-12-03 (2.2.13)

- Until 2023-05-30 the version string was `<YYYYMMDD><model>` (`202112130113`). The widget reads it since f2cf0a5,
  only when the flash has no dotted string and the catalog has the model; without the catalog the model stays null.
  Numbers no longer built (0265 to 0267, 0000) stay unknown: "reports no model number Reforge knows", skipped.
- Their settings are in another order (an enum, not today's struct) and no map can read them (`olderThanMaps()`):
  `mapChoices()` is empty, so Automatic Firmware Update offers "Update with default settings". Migrating them is not planned.
  Write to light refuses, and points to Automatic Firmware Update.
- r2023-12-03 moved the saved settings to address 0 (before: 128 on the ATtiny1634, 256 on the ATtiny85, 64 on the
  ATtiny1616). A map that looks at the other place finds no marker, which looks like a light that never saved.
  `savedElsewhere()` leaves those maps out when the marker is where firmware of the light's build date keeps it
  (the releases just before and after it). A marker left by older firmware doesn't count for newer builds.
- Tests: `tests/old-light.test.ts`. Fake lights: `?fake=attiny1634&version=202112130113&eeprom=<hex>`.

## Anduril UI commands on hover (2.1.5)

- `core/howto.ts`: for each setting, how to change it with the light's button, from ToyKeeper's manual
  (r2026-12-11). Voltage correction uses the open release's clicks (`voltCorr`), tactical strobe numbers and
  the ramp ceiling example the light's ramp size. Ramp floor / ceiling / speed or steps have one text per box.
- `howtip.tsx`: the popup (rounded, under or above the controls, gone when the mouse leaves or clicks), after
  2.5 s of rest on a setting's controls. A config-menu note is added under texts that go through a menu.
- Left menu: "Show Anduril UI Commands", under "changed from default"; off at first, kept in localStorage
  (`reforge.showUiCommands`). Hidden on narrow screens.
- Tests: `tests/howto.test.ts` (every setting has a text; per-release voltage clicks).

## Interrupted updates (2.1.5)

- The widget keeps a failed flash for `retry()` in memory only; any other operation (a new read, Stop, the
  panel's own buttons, a reload) drops it. A light whose new firmware was flashed but whose settings were not
  written (connection lost while writing or verifying them) then read as "up to date" and kept the firmware's
  defaults (reported 2026-12-17).
- `core/interrupted.ts`: every failed `flash()` (not a cancel) remembers the light (serial, else model and
  MCU), the target (release ref, or the Loneoceans file) and the carried-over settings, in localStorage
  (`reforge.interruptedUpdates`, newest 20). A successful update forgets it.
- The next "Update this light" of that light: if it runs the target (`runsTarget()`), the review offers
  **Write settings** / Discard, and writes with `planLightWrite()` + `writeEeprom()` like the database write
  (the widget writes nothing when the light already has the values; a blank EEPROM counts as the defaults).
  A light without a serial gets a line that Reforge can't be sure it is the same light. If the light doesn't
  run the target, the flash never happened: the record is dropped and a normal update follows.
- Tests: `tests/interrupted.test.ts`. Fake-light runs need a connection that drops at the first EEPROM write
  after a flash (a local patch to `dev-fake.ts`, not in the fork): UPDI with a serial, ISP without, and the
  KR4 EEPROM of the stray-value case.

## Stray values out of range (2.1.4)

- A real KR4 on r2023-12-03 (2026-12-17) held 0x8A in `blink_channel` (offset 20), everything else in range.
  The firmware can't write that (3C in Battery Check stores `(x + 1) % NUM_CHANNEL_MODES`), so it is a stray
  byte. The widget then refuses every write (a build matched by default values is written only when every
  saved value is in range: `write-check.ts`), and Reforge called the EEPROM "doesn't fit cleanly".
- `identify()` now names such values (`bad`, at most `MAX_BAD_VALUES` = 2) when the build is otherwise
  certain: the light's version string names the release, the flasher's layout agrees, the EEPROM fits the
  map's size. The note names the field and value and points to a factory reset or Automatic Firmware Update.
  `exact` stays false, so the editor still asks for the release.
- `planUpdate()` / `planLoUpdate()` accept such a light: the stray values start from the light's own
  defaults and are carried over with the rest (`repaired`, named in the log). Such a light is never
  "up to date". The widget's flash checks the new settings against the new firmware, not the old EEPROM, so
  the update goes through (checked with a fake light holding that EEPROM).
- Tests: `tests/stray.test.ts` (that EEPROM).

## Adapter connection between lights (2.1.6)

Tested with a CH340 UPDI adapter on Windows (Chrome). Widget fixes on the fork (`reforge-2.1.6`, also in
`reforge-2025-releases`), logged in its docs/hardware-log.md (2026-12-18):
- Reforge no longer closes the connection before each read (`freshRead`): only for a light without a serial number
  (ISP), which the widget can't tell apart from the next. A UPDI light keeps the open connection; the widget reads again
  when the serial differs or after a flash. Closing and at once reopening the CH340 lost the device.
- The widget waits 1.5 s before reopening a serial port it closed itself (`REOPEN_GAP_MS`).
- The widget closes the port as soon as the adapter is unplugged (the port's `disconnect` event), so a replug starts clean.
- Unplugged and plugged back while the flash confirmation waits: the widget reconnects after the press and goes on only
  with the light that was read (signature, serial, EEPROM recheck).
- Known limit: a replug while Write to light's confirmation waits fails at the press; read the light again.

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

- Tabs: Ramp, Channels & Tint, Aux LEDs, Strobes & Blinkies, Lockout & Tactical,
  Battery & Voltage, Thermal, then Hex Editor.
- Marks:
  - orange dot = changed from default;
  - blue dot = new setting to review;
  - pink dot = couldn't be carried over;
  - purple ring = options changed;
  - red ! = out of range.
  Tab badges use the same colors, and a legend sits below the panel.
- Header row 1: the home button (army-green frame), one "light - release"
  button, Reset all, Save. Row 2: file name, status pills, and "Model: XXXX".
- Light list tints: Hank 0111–0284 olive (#EAE9C8), FireFlies 0411–0463
  clay (#F3DDD8).
- Save dialog:
  - bytes per line defaults to 32, which is what avrdude writes;
  - the button is green when every check passes and red when any check fails,
    but works either way;
  - it shows the avrdude command for USBasp or SerialUPDI, with a copy button.

## Ideas not started

- Offline file with the flasher catalog built in (layouts, manifests and fingerprints, about 3.9 MB, no
  firmware): reading would show "identical to the official build" and writes keep the widget's strict check
  without internet. Online first, built-in as the fallback (a built-in catalog is frozen at build time).
  The widget only takes the catalog as a URL, so it needs either intercepting its fetches or a catalog
  option in the fork (offered upstream to zeroflow, to keep the fork equal to his). Firmware updates would
  still need internet (the firmware files are 8.6 MB).
- Build the firmware .hex files in the maps workflow (it already compiles every light of every release),
  checked byte for byte against ToyKeeper's, so new firmware doesn't wait for zeroflow's catalog.

- Use ToyKeeper's exact wording for the tint ramp style options.
- Drop the bytes-per-line selector.
- Build trunk snapshots, or accept a 15C version number, to identify
  unofficial or in-between builds.
- Import a custom map for a self-built firmware.

## Commits

Author `kotaraka <kotaraka@users.noreply.github.com>`, short imperative
messages, no trailers.

## Automatic Firmware Update to a chosen release, downgrades (2.2)

- **Update to** (above *Update this light*) picks the ToyKeeper release for the whole session: *Latest* (the default,
  as before) or any official release since 2025 (`OLDEST_CHOICE`) whose firmware is in Reforge's catalog
  (`updateChoices`). Trunk and forks are never offered; Loneoceans lights can still stay on his newest firmware, with
  no choice of version.
- A chosen release older than the light's is a downgrade: the review says so first, and settings the older release
  doesn't have are listed as dropped. Without a choice Reforge still never downgrades.
- A light whose model the chosen release lacks goes to its newest release, and the review says so.
- The catalog now has firmware for r2025-04-29, r2025-07-07, r2026-08-11 and r2026-08-12 (fork branch
  `reforge-2025-releases`, ingested with `--no-layouts`); `make-catalog.py` fills their layouts from our maps
  (`fill_layouts`), which rebuild upstream's layouts identically.
- New from a release marks the releases Automatic Firmware Update can flash in apricot (#FBDDBD) (needs the online catalog).
- The service worker fetches the catalog's JSON (releases.json, manifests, layouts) from the network first and
  keeps a copy for offline use; firmware files stay stale-while-revalidate (2.2.1). Stale-first, the first visit after
  the 2.2.0 catalog update showed the old release list until the site's data was cleared.
- Every screen with the widget calls its `preload()` (2.15.0): both release indexes and all manifests load in the background, all at
  once, and stay in memory (the indexes for 10 minutes; every opening of a screen reads them again). Before, network-first made every
  read wait for 7 to 39 requests, one after another. A list that fails to load is read again when it is needed.
- Update to follows the light on the adapter (2.2.3, `updateChoicesFor`): once the widget has read a light (by
  Update this light or its own keys), the list holds only the releases with firmware for its model. A release chosen
  before that read and missing the model stops the update with a message, and nothing is flashed; there is no
  silent fallback to the newest release.
- A light on a build between releases, read with a chosen map (e.g. a KR1AA shipped on 2025-07-07 plus 3 commits,
  whose model is official only from r2026-08-11): Update to lists the releases that have its model, and any of them
  is a way forward. The planner compares by the light's own build date, not the map's release, and such a light is
  never "up to date", so it can always leave the dirty build (2.2.3).
- Partner models (2.2.3, `PARTNER_MODELS` in update.ts): 0281 hank-lume-x1 and 0282 hank-lume-x1-32w, and 0283
  hank-lume-x1-c and 0284 hank-lume-x1-c-32w, can be flashed as each other, both ways. Same driver, MCU and settings
  layout; only the power levels differ. A light with a partner always stops at the review, which has a **Flash as**
  choice (its own model by default). Choosing the partner shows one short warning in red, the same both ways: changing
  the model can damage the light, it's done at the user's own risk, and the author can't be held responsible. The planner refuses it unless the MCU and the
  layout match in that release. The widget gets hex mode `advise` for it, so it warns instead of refusing another
  model's firmware. The light then reports the new model, and so do its database entry and any interrupted update
  (`toModel`). Write to light always writes the light's own model. 0282 and 0284 exist only from r2026-10-26: with an
  older release chosen, Flash as greys the partner out and the planner refuses it (no move to another release).
  Compared on r2026-10-26 and r2026-12-11: each pair's firmware is the same size and differs only in the version
  string and the ramp level tables (ToyKeeper's 32w/anduril.h replaces PWM1/PWM2_LEVELS_HIGH and nothing else).
- Ranges that follow the firmware (2.2.4). Bike flasher level: Anduril's UI keeps it between 2 and MAX_BIKING_LEVEL
  (120, every release), but the 2023 factory default was MAX_1x7135, 130-150 on linear-driver lights. So a build
  holds 2 to `bikeMax` (120, or its own higher default). Carried over to a release that holds less, it's set to 120
  and the review says so; before, the widget refused the flash ("outside the range"). Temperature limit from 30 °C
  (Anduril: 30 + clicks - 1). The widget (fork `reforge-2025-releases`, cbdef76): bike flasher 2 to the ramp's top,
  voltage correction from 0 (−0.20 V, which the 0.04 V scale carries over to), strobe speed up to 255.
  2.2.5: strobe speed (8 to 255) is checked before an update too, so a value out of range is repaired as a stray value.
- Adapter box in the widget (2.2.6; fork `reforge-2025-releases`, `src/workflow/adapter-box.ts`): each adapter this site
  may use and that is plugged in, in the row of the connect keys, as "UPDI adapter: CH340, plugged in" or "connected", with a forget key (disabled
  while it's in use). The chip is named from the USB ids; a page can't learn the COM port name (Web Serial gives only
  the ids). Empty box when there's none; browsers list an allowed adapter only while it's plugged in. USBasp by its
  product name. It shows after a read too (connected). Chrome drops its permission for a USB device without a serial
  number (most USBasps) at unplug, so a replugged USBasp shows only once it's chosen again with the USBasp key.
  2.2.7: one adapter at a time. The one chosen in the chooser or newly plugged in stays, and the others this site may
  use are forgotten (never the one in use). "Not selected" instead of an empty box.
  Reforge sets the widget's `select-only` attribute: its adapter keys only open the browser's chooser and keep the
  adapter picked. Reading and writing start only with Reforge's own keys (Read light, Update this light, Read and
  update, Write to light). The chooser's own button still says Connect: that's Chrome's, a page can't change it.
  A failed update retried with the widget's own key (reconnect and retry, then retry) and done: Automatic Firmware
  Update finishes it too (log row, database, interrupted record cleared), so its Retry/Stop doesn't stay up.
  The note sent with each write (the changes, for the widget's confirmation) fits the widget's 500 characters: whole
  changes, then "and N more (M changes in all)" (`changeNote`). The old cut could end up to a few characters over, and
  the widget refused the write ("the note must be text of at most 500 characters"), seen on a D3AA.
- Test builds: `VITE_TEST_CATALOG=<url>` points the page at a catalog that isn't live yet (the fork's
  `reforge-catalog-test` branch, served from raw.githubusercontent.com). Never set it for the live build.
- Added Easter Egg for flashing custom firmware (2.2.9).
- Load in Editor (2.2.11): to the left of Back on Automatic Firmware Update and on the custom firmware Easter Egg.
  Enabled once the last light was updated (or flashed). Automatic Firmware Update opens the settings it just wrote,
  without a read (`openWritten` in App; the write was already read back by the widget). The Easter Egg reads the light
  again (`useLoadInEditor`) and opens it through New Read's path (`openRead`), since only the read finds the map.
  Both link the editor to the light's database entry when it has one.
- Lume N1 model change (2.2.12): `MODEL_GROUPS` in core/update.ts replaces the 0281/0282 and 0283/0284 pairs with
  groups; the eight Lume N1 ratings, 0200 to 0207, may be flashed as each other in Automatic Firmware Update (Flash as,
  the light's own model by default), with the same warning. `CURRENT_RATING` adds a second warning when the chosen
  firmware is for a higher current than the light's own model.
- K9.3 / DM1.12 model change (under 2.2.12): 0261 and 0264 may be flashed as each other (`MODEL_GROUPS`). Same power
  levels, so `MODEL_CHANGE_CAUTION` shows instead of the red warning. Settings are carried over as for the others, so the
  channel settings stay the light's own; the new model's channel defaults come with a factory reset.
- Refreshing a release's files without a new version: run the Release workflow by hand with the current version. It
  rebuilds the HTML and ZIP from main, replaces them on the existing release and names the commit in its notes. The tag
  stays. An older version is refused.
- The open section in the editor menu has a soft tan outline (#D9A878) around its cream highlight (2.2.13).
- The release list in New from a release is drawn by the page (`.relsel`, `appearance: base-select`) where the browser
  allows it, so the hovered release is gray (#767167) with white text; elsewhere the browser's own list and highlight stay.
- Selected channel modes (`.chip.on`) use the same gray as the release list hover (#767167).
- Show / Edit DB marks the lights added or changed since the last save with a 2 px bracket on the left edge (`unsavedLights`,
  against `DbState.known`: the file's content as opened or last saved). Bottom left, in small text: "N items deleted.
  Database not saved!", or "Database not saved" when nothing was deleted; no message once saved.
- Settings that can't be carried over (`Loss.kind` in `core/catalog.ts`): 'default' (the target's default is used), 'noted'
  (kept with a change, the message says what) or 'gone' (the target has no such setting, dropped). The Switch dialog lists
  them by kind, with one sentence per group; "Default used" beside a setting in the editor only for 'default'. One line per
  setting, channels and strobes by their labels.
- Aux LEDs tab order (`TAB_ORDER.aux`): off, lockout, (button LED), Aux LOW from level, Aux HIGH from level, while on, the rest.
- A ramp ceiling at the light's turbo level (`rampSize`, 150 on nearly all) is shown in bold brown (`.num.atturbo`).
- Buttons that make the widget do something (read, write, flash, their "again" and "Continue" forms, New Read, Load in Editor
  on the custom hex page) are off while the adapter box says "Not selected" (`useAdapter`, `NO_ADAPTER` as their tooltip). The
  widget tells: `adapterSelected` and its `adapter` event (fork commit 2059767). Not the Retry of a failed flash: it reconnects
  the adapter itself and must stay in reach. In `select-only` mode the widget shows its adapter keys also after a read, a write
  or a lost connection when there is no adapter, and choosing one again after an unplug keeps what was read.
- A failed flash has one Retry, Reforge's own (`useOwnRetry`): while it's up, and while flashing, the widget's `host-retry`
  attribute leaves the widget's retry key out (fork commit e64f871). The press that confirms the retry stays in the widget.
  After a retry that was cancelled or failed again, Retry/Stop stay and nothing is logged (`retryAgain`: the widget still has
  the failed flash); "start over" in the widget counts as Stop. After Stop the widget's own key is there again. An update
  with default settings that fails has Retry/Stop too. The widget's restore links go to zeroflow's flasher (`flasher`).
- Back on a screen that flashes (`useLeave`) asks only when the last flash failed and hasn't gone through since, also after
  Stop: leaving ends the widget's session, so the retry and the backup are gone. It offers to save the backup ZIP first.
