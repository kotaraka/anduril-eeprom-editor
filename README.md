# Kotarak's Anduril Config Reforge

Edit the settings of a flashlight running [Anduril 2](https://github.com/ToyKeeper/anduril)
and save them as an EEPROM `.hex` file ready to flash.

- **Open** an EEPROM dump read from a light (`avrdude ... -U eeprom:r:dump.hex:i`).
  The editor works out which releases the file fits; you pick the light.
- **New from a release**: choose a release and a light, and every setting starts
  at that build's factory default.
- **Edit** with normal controls, grouped in tabs: Ramp, Channels & tint, Strobes,
  Battery & voltage, Thermal, Aux LEDs, Lockout & tactical, plus a raw byte view.
- **Switch release or light**: settings are carried over by meaning, not by byte,
  so aux colors, patterns and channel modes stay the same when the numbering changes
  between releases (for example the Black aux color added on trunk).
- **Save** as Intel HEX (full EEPROM), raw `.bin`, or a portable settings
  profile (`.json`) that can be applied to any release and light.
- Presets (`.prst`): save just the settings you pick (for example aux colors and
  ramp speed) and apply them on top of any file, for any light and release.
  Before applying, the editor lists what will change and what this light doesn't have.
  With "Apply defaults to unchanged settings (Template mode)", a preset forces only the values you
  changed and resets the others to the defaults of the light and release it's applied to.

- **Read from light** over UPDI or a USBasp clip, using zeroflow's
  [`<anduril-light>`](https://github.com/zeroflow/anduril-webflasher/blob/main/docs/widget.md)
  flasher widget (MIT), built into the editor from the fork
  [kotaraka/anduril-webflasher](https://github.com/kotaraka/anduril-webflasher).
  The light's model and build date pick the map, and the EEPROM opens straight
  in the matching release. The widget also makes a full backup (save ZIP).
  Needs Chrome or Edge (Firefox: UPDI only).
- **Write to light** with the same widget: the editor reads the light and makes
  the image for the exact firmware it runs, carrying the settings over by meaning
  when the file is from another release. The widget lists every change for you to
  confirm, writes only what changed and reads it back to verify. The editor gives
  the widget a catalog with every release in its maps (all official releases since
  r2023-05-30, and every Loneoceans version since July 2024), so it checks those
  builds itself. A build the widget doesn't know is still written when the
  editor has a map for it, after a warning in the widget's confirmation.

- **Light database** (`.ardb`, new in 2.0): keep the settings of each light you own in
  one file, found by the MCU's serial number when you read the light. After a firmware
  update, **Update EEPROM from DB** reads the light, carries its stored settings over to
  the new release by meaning (calibration included) and writes them back. Lights read
  over ISP (ATtiny1634, ATtiny85) have no serial number: you say which stored light it is,
  and **Automatic Firmware Update** adds each one it updates as a new light.
  Load any stored light into the editor to look at it, change it or write it to another
  light of the same model (which keeps its own calibration). In Chrome or Edge on a
  computer the file is remembered and saved in place; elsewhere it is downloaded again.
- **Auto Preset** (new in 2.13.0): check it on Automatic Firmware Update and select a preset,
  and every light you update gets it on top of its own settings, or a preset saved in Template
  mode instead of them. A light that is already up to date gets just the settings. Each
  light keeps its own calibration. In Chrome or Edge on a computer the file is read again
  each time, so changes you save to it are used; on a phone, select it again after a change.
- **Automatic Firmware Update** (new in 2.1.3): for one light or a batch, Reforge reads
  the light, flashes ToyKeeper's newest official firmware for it and writes its settings
  back, carried over to the new release by meaning (calibration included; settings new in
  that release start at their defaults). One press of the flasher's key per light; the
  backup taken before each flash is kept. Trunk lights move to the official release only
  after you confirm. A light running Loneoceans firmware gets a choice (new in 2.1.4):
  "Continue with latest" ToyKeeper (the default) or Loneoceans, which flashes his newest
  published firmware for that light. Reforge keeps its own copy of his published files,
  refreshed daily from his page. A light whose firmware Reforge recognises but which holds
  a stray saved value out of range is updated too, with that value reset to its default
  (2.1.4). If an update stops after the firmware is flashed (a lost connection), Reforge
  keeps the settings and writes them at the light's next update (2.1.5). Needs an internet
  connection: the firmware comes from the site.

Everything runs in the browser. Files never leave the device.

## Use it

- Hosted: GitHub Pages for this repo. It installs as an app on Android
  (Add to Home screen) and on desktop Chrome or Edge, and works offline.
- Portable: **Download offline version** on the start page gives a ZIP (about 130 KB)
  with one HTML file; unzip it and open it from anywhere. All maps are inside the file,
  and reading and writing lights works from it too (Chrome or Edge). Each GitHub release
  also has the file, as HTML and as ZIP.

Reading and writing a light works in Chrome or Edge on a computer, and in
Chrome on Android with a CH340-based UPDI adapter on a USB OTG cable. iPhones
and iPads can edit files but cannot reach a light.

Flash the firmware before the EEPROM file: a chip erase also clears the EEPROM
unless the EESAVE fuse is set. The settings only make sense to the firmware
release and build they were made for; check with `15C` on the light.

## How the maps are made

The EEPROM holds a `0xA5` marker followed by Anduril's `struct Config`. Which
fields exist, and where, depends on the release and on each light's build flags,
so the maps are generated from the firmware itself rather than written by hand.

`tools/extract/` compiles every build target of every release with DWARF debug
info and reads from the result:

- the layout of `struct Config` (names, offsets, sizes)
- the factory defaults (the initial value of `cfg`)
- the aux pattern, aux color, channel mode and strobe enums
- per-channel flags (which channel modes take a tint or color value)
- ramp size, EEPROM size, wear-levelling and other build values

`tools/extract/update-maps.sh` runs this for every release tag since
2023-01-01 plus trunk when it is ahead, and packs the results into
`app/src/data/maps.json`. The *Update EEPROM maps* workflow does this weekly,
so new releases show up without code changes.

Unofficial forks are listed in `tools/extract/forks.json` and built from the tip
of their branch for the listed lights only. Currently that is
[loneoceans/anduril](https://github.com/loneoceans/anduril) for the Hank and
FireFlies lights with Lume drivers (Lume N1, Lume X1, Lume1, Lume10). Its Lume
builds store settings differently from ToyKeeper's, so dumps from lights
running it need its own map. It appears as "Loneoceans (unofficial, latest)" after the
official releases, and its settings can be moved to an official release. Lights
built before February 2026 use an older Loneoceans layout, listed as
"Loneoceans (unofficial, before Feb 2026)" (commit f9a8022).

Loneoceans has no release tags, so a light can carry the defaults of any commit.
`tools/extract/fork-history.py` builds every commit since July 2024 and records
each distinct set of defaults in `forks-history.json`; the flasher catalog gets
one entry per version, so the widget recognizes lights built from any of them.

What each field means and how it is edited lives in `app/src/core/catalog.ts`.

## Develop

```sh
cd app
npm install
npm run dev        # local server
npm test           # hex round-trip, map checks, release conversion
npm run build      # dist/ (PWA) and dist-single/index.html (portable)
```

Regenerating maps locally needs `avr-gcc`, `pyelftools`, a clone of the
Anduril repo with tags, and the Microchip ATtiny (3.4.278) and AVR-Dx (2.8.343)
device packs unpacked into `<dfp>/attiny1616` and `<dfp>/avrdd`:

```sh
tools/extract/update-maps.sh ../anduril ../dfp
```

## License

GPL-3.0-or-later. The maps and defaults are derived from Anduril,
© Selene ToyKeeper, GPL-3.0.

The flasher widget in `app/src/vendor/anduril-light/` is zeroflow's
[anduril-webflasher](https://github.com/zeroflow/anduril-webflasher),
© 2026 Thomas A., MIT licence (see the `LICENSE` file there; the notice is
also kept at the top of the built module). Its firmware catalog holds Anduril
release builds (GPL-3.0); each release folder has the licence and a link to
its source. The Loneoceans maps come from
[loneoceans/anduril](https://github.com/loneoceans/anduril), GPL-3.0.
