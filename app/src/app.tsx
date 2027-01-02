import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { parseHex, writeHex, HexError, firmwareVersions } from './core/hex';
import {
  candidatesFor, compatGroups, findBuild, configFromImage, decodeConfig, defaultSettings, describeReleases, makeBuild, relShort,
  imageFromSettings, readWearLevel, type Build, type MapFile,
  type Release, type Settings, type Target, type Value,
} from './core/maps';
import {
  CALIBRATION, PRESET_EXT, changedItems, makePreset, parsePreset, planPreset, presetFresh, presetItems, describeItem, ownName, saveType,
  type PlanRow, type PresetFile,
} from './core/preset';
import {
  applyAutoPreset, loadAutoPreset, loadAutoPresetOn, presetCalibration, presetOnDefaults, presetSaved, presetText, reloadAutoPreset, saveAutoPresetOn, selectAutoPreset,
  settingsHex, withAutoPreset, type AutoPreset, type AutoResult, type Planned,
} from './core/auto-preset';
import { badText, SITE_URL, buildText, catalogBase, commitOf, hasSavedSettings, identify, lightDefaults, lightSerial, loadWidget, mapChoices, olderThanMaps, planLightWrite, type EepromWriteResult, type MapChoice, type Identified, type LightRead, type LightWritePlan } from './core/light';
import {
  RAMP_GROUPS, TABS, countInvalid, rampSize, describeValue, loadImage, tabRows, freshSettings, fromSemantic, meaningDiff, meaningSignature, metaFor, toSemantic, validate,
  type Fresh, type Loss, type TabId,
} from './core/catalog';

import { DB_EXT, DbError, dbFileName, dbText, diffFromEntry, entryElsewhere, entryFor, entryHome, entryIn, findLight, isConfig, isManual, lightLabel, manualLights, mergeLights, newDb, newManualId,
  newConfigId, nextManualName, parseDb, putLight, removeLight, renameLight, searchLights, serialText,
  deletedLights, unsavedLights, type DbLight, type LightDb } from './core/db';
import { askFilePermission, canRemember, filePermission, forgetFile, rememberFile, rememberedFile, type RememberedFile } from './core/handle-store';
import { FieldEditor, RampGroup } from './fields';
import { HowTip, setUiCommands, uiCommandsOn } from './howtip';
import { howTo } from './core/howto';
import { TabIcon } from './icons';
import { forgetInterrupted, interruptedFor, interruptedTarget, loadInterrupted, rememberInterrupted, runsOld, runsTarget, type Interrupted } from './core/interrupted';
import { KEEP_MODEL_NOTE, firmwareIndex, isLoneoceans, lightBuild, planDefaultsUpdate, planLoUpdate, planUpdate, updateChoices, updateChoicesFor, updateTarget, PARTNER_MODELS, type FirmwareIndex, type LoMirror, type UpdatePlan } from './core/update';

// Phone file pickers grey out files whose extension they have no type for
// (.hex, .eep, .prst), with an accept list and with showOpenFilePicker (Chrome
// on Android has it). So phones get a plain file input showing every file;
// the content is checked after opening either way.
// (also a touch-only device in "desktop site" mode, which hides Android in the user agent)
const PHONE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator as { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile === true
  || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);
const acceptFor = (a: string) => (PHONE ? undefined : a);

declare const __VERSION__: string;
declare const __BUILD__: string;
declare const __BUILD_TIME__: string;
declare const __SINGLE__: boolean;
declare const __LO_MIRROR__: string;

// ---------- document model ----------

interface Doc {
  build: Build;
  settings: Settings;
  image: Uint8Array | null;   // bytes the file was loaded from (kept outside Config)
  fileName: string;
  recordLength: number;
  fresh?: Record<string, Fresh>;  // settings to review after moving to another release
  extra?: { from: number; to: number } | null;  // file bytes past the settings, kept as-is
  marker?: number;   // set when the marker byte was edited on the Hex Editor tab
  note?: string;     // one-line info banner, e.g. about where the file came from
  blankLight?: boolean; // read from a light with no 0xA5 marker; the note goes once it is written
  serial?: string;     // read from this light (its MCU serial), for the light database
  // "Allow custom length" on the Hex Editor tab: bytes editable from the marker on (len, decimal, at least the
  // map's own length), and the image as it was when it was ticked, to put back what is untouched or unticked
  custom?: { len: number; orig: Uint8Array };
}

// ---------- light database file ----------

interface FileHandle { name: string; getFile(): Promise<File>; createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> }
// origin: 'new' until it is saved to a file or opened from one; lights read into a new one are
// merged into the file opened next, so reading before opening the database loses nothing
// stamp: the file's last-modified time when it was last opened or saved here, to notice changes made elsewhere
// named: the person chose the file name (New DB, or a file opened or saved); a database started by reading
// a light with none open is not, so its first Save DB asks for a name instead of reusing "lights"
// known: the file's content as it was opened or saved here, to tell a real change elsewhere from a new timestamp only
interface DbState { data: LightDb; name: string; handle: FileHandle | null; dirty: boolean; origin: 'new' | 'file'; stamp?: number; named?: boolean; known?: LightDb }
/** What Read from light asks of the database for the light it read. replace: a known light's stored settings become the light's own. */
interface LightOpen { serial: string; save: boolean; nickname: string; replace?: boolean }
/** What Automatic Firmware Update last put on a light, for Load in Editor. blank: the light was left on the defaults. */
interface Written { build: Build; settings: Settings; name: string; serial: string | null; blank: boolean }
type FsWindow = { showOpenFilePicker?: (o: unknown) => Promise<FileHandle[]>; showSaveFilePicker?: (o: unknown) => Promise<FileHandle> };
const DB_TYPES = [{ description: 'Light database (*.ardb)', accept: { 'application/json': [DB_EXT] } }];


/** MCU name as the maker writes it: attiny1634 → ATtiny1634, avr32dd20 → AVR32DD20. */
const mcuName = (m: string) => m.startsWith('attiny') ? 'ATtiny' + m.slice(6) : m.toUpperCase();

/** The full EEPROM image for a document, including an edited marker byte. */
function docImage(d: Doc): Uint8Array {
  const img = imageFromSettings(d.build, d.settings, d.image ?? undefined);
  if (d.marker !== undefined) img[d.build.base - 1] = d.marker;
  return img;
}
const markerOk = (d: Doc) => d.marker === undefined || d.marker === 0xa5;
/** the map's own length: the marker and the settings after it */
const mapLen = (b: Build) => b.configSize + 1;
/** a document without its custom length: bytes past the map go back to what they were before it was allowed */
function dropCustom(d: Doc): Doc {
  if (!d.custom) return d;
  const img = docImage(d), end = d.build.base + d.build.configSize;
  for (let a = end; a < img.length && a < d.custom.orig.length; a++) img[a] = d.custom.orig[a];
  return { ...d, image: img, custom: undefined };
}
/** the custom bytes past the map that will be written, as [from, to) addresses, or null */
function customRange(d: Doc): { from: number; to: number } | null {
  if (!d.custom || d.custom.len <= mapLen(d.build)) return null;
  const from = d.build.base + d.build.configSize;
  return { from, to: d.build.base - 1 + d.custom.len };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function changedKeys(d: Doc) {
  const def = defaultSettings(d.build);
  return d.build.fields.map((f) => f.key).filter((k) => !same(d.settings[k], def[k]));
}

const RECENT_KEY = 'anduril-eeprom-recent';
export interface PickSel { model: string; ref: string; into: string; target: string }
// hex is the file as it was opened; sel is what was picked in the Open dialog
/** Largest text a file to open may be: an EEPROM .hex of 512 bytes in 1-byte records is under 8 KB, a settings
 *  profile a few KB. Anything past this is refused before it is parsed. */
const MAX_OPEN_TEXT = 64 * 1024;
interface Recent { name: string; ref: string; model: string; hex: string; when: number; sel?: PickSel }

const RECENT_MAX = 5;   // files listed under Recent on the start page

function loadRecent(): Recent[] {
  // older versions kept 6: show the newest RECENT_MAX
  try { return (JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') as Recent[]).slice(0, RECENT_MAX); } catch { return []; }
}
function pushRecent(r: Recent) {
  try {
    const list = [r, ...loadRecent().filter((x) => x.name !== r.name)].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch { /* storage unavailable */ }
}

function download(name: string, data: BlobPart) {
  const url = URL.createObjectURL(new Blob([data], { type: saveType(name) }));
  downloadUrl(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function downloadUrl(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// newest official ToyKeeper release, marked "(Latest)" in release lists
let latestRef = '';
const relLabel = (r: Release) =>
  r.unofficial ? r.label ?? r.ref
  : r.unreleased ? `${r.ref.startsWith('trunk') ? 'trunk ' + (r.commit ?? '') : r.ref} · ${r.date} (unreleased)`
  : r.ref === latestRef ? `${r.ref} (Latest)` : r.ref;

// ---------- app ----------

type Screen =
  | { id: 'start' }
  | { id: 'new' }
  | { id: 'pick'; img: Uint8Array; fileName: string; recordLength: number; preset?: PickSel; light?: LightOpen; old?: boolean }   // old: a light with firmware from before the maps
  | { id: 'profile'; sem: Record<string, unknown>; fileName: string }
  | { id: 'light' }
  | { id: 'dbwrite' }
  | { id: 'fwupdate' }
  | { id: 'customflash' }
  | { id: 'edit' };

export function App() {
  const [maps, setMaps] = useState<MapFile | null>(null);
  const [screen, setScreen] = useState<Screen>({ id: 'start' });
  const [doc, setDoc] = useState<Doc | null>(null);
  const [error, setError] = useState('');
  const [upgrade, setUpgrade] = useState<string | null>(null);
  // the loaded preset stays loaded across files, until another is loaded
  const [loadedPreset, setLoadedPreset] = useState<LoadedPreset | null>(null);
  const [db, setDb] = useState<DbState | null>(null);
  const [dbMsg, setDbMsg] = useState('');
  // asking for a database file name: for New DB, or before the first save of one started by reading a light
  const [nameAsk, setNameAsk] = useState<{ initial: string; then: 'new' | 'save' } | null>(null);
  const dbRef = useRef(db);
  dbRef.current = db;
  const dbInput = useRef<HTMLInputElement>(null);
  // the database file from the last visit (Chrome/Edge on a computer only), waiting for a click to reopen
  const [remembered, setRemembered] = useState<RememberedFile | null>(null);
  const triedRemembered = useRef(false);
  useEffect(() => {
    if (!maps || triedRemembered.current || PHONE || !canRemember()) return;
    triedRemembered.current = true;
    (async () => {
      const h = await rememberedFile();
      if (!h || dbRef.current) return;
      // "Allow on every visit" already given: open it straight away; otherwise offer a Reopen button
      if (await filePermission(h) === 'granted' && await loadRemembered(h, true)) return;
      if (!dbRef.current) setRemembered(h);
    })();
  }, [maps]);

  // leaving with database changes that aren't saved to the file
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dbRef.current?.dirty) { e.preventDefault(); e.returnValue = ''; } };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, []);

  useEffect(() => {
    import('./data/maps.json').then((m) => {
      const mf = m.default as unknown as MapFile;
      latestRef = mf.releases.find((r) => !r.unreleased && !r.unofficial)?.ref ?? '';
      setMaps(mf);
    });
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [screen.id]);

  /**
   * Make `data` from file `name` the open database. Lights read into a new database that was never
   * saved (read before the file was opened) are added to it, so they aren't lost or saved apart.
   */
  const adoptDb = (data: LightDb, name: string, handle: FileHandle | null, stamp?: number) => {
    const cur = dbRef.current;
    const { db: merged, added } = cur?.origin === 'new' ? mergeLights(data, cur.data) : { db: data, added: 0 };
    setDb({ data: merged, name, handle, dirty: added > 0, origin: 'file', stamp, named: true, known: data });
    setRemembered(null);
    setDbMsg(added ? `Added ${added} light${added === 1 ? '' : 's'} read before ${name} was opened. Save DB to keep ${added === 1 ? 'it' : 'them'} in the file.` : '');
  };

  /** Read the remembered file into the app; false when it can't be read (moved, deleted, no access). */
  async function loadRemembered(h: RememberedFile, quiet: boolean): Promise<boolean> {
    try {
      const file = await h.getFile();
      const data = parseDb(await file.text());
      // opening by itself: not over a file the person opened in the meantime
      if (quiet && dbRef.current?.origin === 'file') return false;
      adoptDb(data, h.name, h as unknown as FileHandle, file.lastModified);
      return true;
    } catch (e) {
      const gone = (e as Error).name === 'NotFoundError';
      if (gone) { await forgetFile(); setRemembered(null); }
      if (!quiet || gone) setDbMsg(gone ? `${h.name} is no longer where it was (moved or deleted). Use Open DB to pick it.`
        : `${h.name}: ${e instanceof DbError ? e.message : 'could not be read'}. Use Open DB to pick it.`);
      return false;
    }
  }

  if (!maps) return <div class="loading">Loading EEPROM maps…</div>;

  /** A change to the open database (a new one when none is open), made on its latest state. */
  const updateDb = (f: (data: LightDb) => LightDb) =>
    setDb((cur) => {
      const data = f(cur?.data ?? newDb());
      if (cur && data === cur.data) return cur;
      return cur ? { ...cur, data, dirty: true } : { data, name: `lights${DB_EXT}`, handle: null, dirty: true, origin: 'new' };
    });
  /** Before another file replaces the open database. A new one's lights are merged into it, so only a file's unsaved changes need a yes. */
  const okToReplace = () => {
    const cur = dbRef.current;
    return !cur?.dirty || cur.origin === 'new' || confirm(`${cur.name} has changes that aren't saved. Discard them?`);
  };
  const reopenDb = async () => {
    const h = remembered;
    if (!h) return;
    // the browser's permission prompt and file chooser need the click itself: ask about unsaved changes after them
    if (!await askFilePermission(h)) { setDbMsg(`Access to ${h.name} wasn't allowed. Use Open DB to pick it.`); return; }
    if (!okToReplace()) return;
    await loadRemembered(h, false);
  };
  const forgetDb = async () => { await forgetFile(); setRemembered(null); setDbMsg(''); };
  const openDbText = (name: string, text: string, handle: FileHandle | null, stamp?: number): boolean => {
    try { adoptDb(parseDb(text), name, handle, stamp); return true; }
    catch (e) { setDbMsg(`${name}: ${e instanceof DbError ? e.message : 'could not read the file'}`); return false; }
  };
  // the file chooser first: it only opens on the click itself, and a question before it (confirm) uses that up, so
  // nothing would open. Unsaved changes are asked about once a file is chosen.
  const openDb = async () => {
    const w = window as unknown as FsWindow;
    if (!w.showOpenFilePicker || PHONE) return dbInput.current?.click();
    try {
      const [h] = await w.showOpenFilePicker({ id: 'anduril-db', types: DB_TYPES });
      const file = await h.getFile();
      const text = await file.text();
      if (!okToReplace()) return;
      if (openDbText(h.name, text, h, file.lastModified)) await rememberFile(h);
    } catch (e) { if ((e as Error).name !== 'AbortError') dbInput.current?.click(); }
  };
  const createDb = () => {
    const cur = dbRef.current;
    const n = cur?.data.lights.length ?? 0;
    if (cur?.dirty && (cur.origin === 'file' || n > 0)
        && !confirm(cur.origin === 'file' ? `${cur.name} has changes that aren't saved. Discard them?`
          : `The ${n} light${n === 1 ? '' : 's'} read aren't saved to a file. Discard ${n === 1 ? 'it' : 'them'}?`)) return;
    setNameAsk({ initial: 'lights', then: 'new' });
  };
  const startDb = (name: string) => {
    setDb({ data: newDb(), name, handle: null, dirty: true, origin: 'new', named: true });
    setDbMsg('');
  };
  // Chrome/Edge on a computer write straight to the file; elsewhere the file is downloaded again
  const saveDb = async (chosen?: string) => {
    let cur = dbRef.current;
    if (!cur) return;
    if (chosen) {
      cur = { ...cur, name: chosen, named: true };
      setDb((d) => d && { ...d, name: chosen, named: true });
    } else if (cur.origin === 'new' && !cur.named) {
      // started by reading a light with no database open: name it before the first save
      setNameAsk({ initial: cur.name.replace(/\.ardb$/i, ''), then: 'save' });
      return;
    }
    const text = dbText(cur.data);
    const w = window as unknown as FsWindow;
    try {
      let h = cur.handle;
      if (!h && w.showSaveFilePicker && !PHONE)
        h = await w.showSaveFilePicker({ id: 'anduril-db', suggestedName: cur.name, types: DB_TYPES });
      if (h) {
        // changed since it was opened or saved here (another tab, or another computer through a synced folder)?
        if (h === cur.handle && cur.stamp !== undefined) {
          const file = await h.getFile().catch(() => null);
          const now = file?.lastModified ?? cur.stamp;
          // a new timestamp alone (a sync app touching the file) is no change: only different content is
          let changed = now !== cur.stamp;
          if (changed && file && cur.known) {
            const there = await file.text().then((t) => dbText(parseDb(t)), () => null);
            changed = there !== null && there !== dbText(cur.known) && there !== text;
          }
          if (changed && !confirm(`${cur.name} was changed somewhere else after it was opened here (another tab, or another computer `
              + 'through a synced folder). Saving replaces those changes with this version.\n\nOK: save this version.\nCancel: don\'t save. '
              + 'To keep both, use Open DB in another tab to look at the file first.')) {
            setDbMsg(`Not saved: ${cur.name} was changed somewhere else.`);
            return;
          }
        }
        const out = await h.createWritable();
        await out.write(text);
        await out.close();
        const stamp = await h.getFile().then((f) => f.lastModified, () => undefined);
        setDb((d) => d && { ...d, name: h!.name, handle: h, dirty: d.data !== cur.data, origin: 'file', stamp, known: cur.data });
        await rememberFile(h); setRemembered(null);
      } else {
        download(cur.name, text);
        setDb((d) => d && { ...d, dirty: d.data !== cur.data, origin: 'file', known: cur.data });
      }
      setDbMsg('');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setDbMsg(`Could not save ${cur.name}: ${(e as Error).message}`);
    }
  };

  /** A document read from a light, after the database rules: a known light that never saved gets its stored settings. */
  const withLight = (d: Doc, l: LightOpen): Doc => {
    const e = findLight(db?.data, l.serial);
    if (e) {
      if (l.nickname.trim() !== (e.nickname ?? '')) updateDb((x) => renameLight(x, l.serial, l.nickname));
      const img = d.image;
      const blank = d.blankLight || (!!img && img[d.build.base - 1] !== 0xa5);
      const conv = blank ? entryIn(maps!, e, d.build) : null;
      if (conv) {
        return { ...d, serial: l.serial, settings: conv.settings, fresh: conv.fresh, marker: undefined, extra: null, blankLight: true,
          note: `Loaded from the database: ${lightLabel(e)}, stored on ${e.release}${conv.converted ? `, carried over to ${relShort(d.build.release)}` : ''}. `
            + 'The light has no saved settings yet: Write To Light to put these on it.' };
      }
      if (l.replace && !blank) {
        const entry = entryFor(d.build, d.settings, e.serial, l.nickname.trim() || undefined);
        updateDb((x) => putLight(x, entry));
      }
    } else if (l.save) {
      const entry = entryFor(d.build, d.settings, l.serial, l.nickname);
      updateDb((x) => findLight(x, l.serial) ? x : putLight(x, entry));
    }
    return { ...d, serial: l.serial };
  };

  /** The document a light read opens as, without opening it; null when the release can't be told (it needs the pick screen). */
  const docFromRead = (r: LightRead, id: Identified): Doc | null => {
    const fileName = [r.model ?? 'light', r.name, commitOf(r.build) ?? r.build].filter(Boolean).join('-') + '.eep.hex';
    const b = id.build ?? (id.preset?.ref && r.model ? findBuild(maps!, id.preset.ref, r.model) : null);
    if (!b) return null;
    if (r.eeprom[b.base - 1] !== 0xa5) return { build: b, settings: lightDefaults(b, r), image: r.eeprom, fileName, recordLength: 32, blankLight: true };
    const latestRel = maps!.releases.find((x) => !x.unreleased && !x.unofficial && x.targets.some((t) => t.model === b.target.model));
    const latest = latestRel ? makeBuild(maps!, latestRel, latestRel.targets.find((t) => t.model === b.target.model)!) : null;
    const lr = loadImage(b, r.eeprom, !!id.build && id.exact, latest && latest.release.ref === b.release.ref ? b : latest, decodeConfig, defaultSettings);
    return { build: b, settings: lr.settings, image: r.eeprom, fileName, recordLength: 32, fresh: lr.fresh, extra: lr.extra };
  };
  /** New Read: keep a read in the database as Open in would, without opening it. Returns what happened, for the read screen's list. */
  const storeRead = (r: LightRead, id: Identified, l: LightOpen | undefined): { ok: boolean; text: string } => {
    const what = `${r.model ?? '?'} ${id.build?.target.name ?? r.name ?? ''}`.trim();
    if (!l) return { ok: true, text: `${what}: not saved` };
    const d = docFromRead(r, id);
    if (!d) return { ok: false, text: `${what}: not saved, the release of build ${buildText(r.build)} can't be told here. Use Choose the release… to open it and pick one.` };
    const before = findLight(db?.data, l.serial);
    withLight(d, l);
    const name = l.nickname.trim() || before?.nickname || what;
    if (!before) return { ok: true, text: l.save ? `${name}: added (${relShort(d.build.release)})` : `${what}: not saved` };
    const blank = d.blankLight || d.image?.[d.build.base - 1] !== 0xa5;
    return { ok: true, text: blank ? `${name}: in the database; the light has no saved settings, so nothing changed`
      : l.replace ? `${name}: stored settings replaced with the light's (${relShort(d.build.release)})` : `${name}: already in the database, stored settings kept` };
  };

  const openText = (name: string, text: string, preset?: PickSel) => {
    setError('');
    // a firmware (flash) .hex is the usual mistake: it's a .hex too, but its data runs far past any EEPROM
    const maxEeprom = Math.max(...maps!.releases.flatMap((r) => r.targets.map((t) => t.eepromSize)));
    const notEeprom = (what: string) => setError(`${name} is not an EEPROM .hex or a settings file: ${what}. `
      + 'It looks like a firmware .hex, which goes on the light with a flasher, not here.');
    if (text.length > MAX_OPEN_TEXT) {
      notEeprom(`it is ${Math.round(text.length / 1024)} KB, far more than any EEPROM file or settings profile`);
      return;
    }
    if (/^\s*\{/.test(text)) {
      try {
        const j = JSON.parse(text);
        if (j.format !== 'anduril-eeprom-profile') throw new Error('not a settings profile');
        setScreen({ id: 'profile', sem: j.settings, fileName: name });
      } catch (e) { setError(`${name}: ${(e as Error).message}`); }
      return;
    }
    try {
      const h = parseHex(text);
      if (h.bytes.length > maxEeprom) {
        notEeprom(`it holds ${h.bytes.length} bytes of data, more than the largest Anduril EEPROM (${maxEeprom} bytes)`);
        return;
      }
      setScreen({ id: 'pick', img: h.bytes, fileName: name, recordLength: h.recordLength, preset });
    } catch (e) {
      setError(`${name}: ${e instanceof HexError ? e.message : 'could not read file'}`);
    }
  };

  const openPicked = (b: Build, up: string | null, exact: boolean, sel: PickSel,
                      img: Uint8Array, fileName: string, recordLength: number, light?: LightOpen) => {
    // newest release that has this light supplies defaults for anything the file lacks
    const latestRel = maps!.releases.find((r) => !r.unreleased && !r.unofficial && r.targets.some((t) => t.model === b.target.model));
    const latest = latestRel ? makeBuild(maps!, latestRel, latestRel.targets.find((t) => t.model === b.target.model)!) : null;
    const r = loadImage(b, img, exact, latest && latest.release.ref === b.release.ref ? b : latest,
      decodeConfig, defaultSettings);
    setUpgrade(up);
    openDoc({ build: b, settings: r.settings, image: img, fileName, recordLength,
      fresh: r.fresh, extra: r.extra,
      // keep a missing marker as it is in the file, so it's visible and nothing is silently fixed
      marker: img[b.base - 1] !== 0xa5 ? img[b.base - 1] : undefined },
      { hex: writeHex(img, recordLength), sel }, light);
  };
  /** A light just read: open it in the editor, or let the person pick the release when the map isn't certain. */
  const openRead = (r: LightRead, id: Identified, light?: LightOpen) => {
    const fileName = [r.model ?? 'light', r.name, commitOf(r.build) ?? r.build].filter(Boolean).join('-') + '.eep.hex';
    const b = id.build;
    if (id.exact && b && id.preset && id.neverSaved) {
      // a light that never saved runs on its build's defaults: show those, with the marker set
      openDoc({ build: b, settings: lightDefaults(b, r), image: r.eeprom, fileName, recordLength: 32,
        note: `This light has never saved its settings (no 0xA5 marker), so it runs on the ${relShort(b.release)} defaults shown here. Saving or writing adds the marker.`,
        blankLight: true },
        { hex: writeHex(r.eeprom, 32), sel: id.preset }, light);
    }
    else if (id.exact && b && id.preset) openPicked(b, null, true, id.preset, r.eeprom, fileName, 32, light);
    else setScreen({ id: 'pick', img: r.eeprom, fileName, recordLength: 32, preset: id.preset, light, old: olderThanMaps(maps!, r) });
  };
  /** Settings Automatic Firmware Update just wrote to a light (Load in Editor): opened as they are, without reading it again. */
  const openWritten = (w: Written) => {
    const e = w.serial ? findLight(db?.data, w.serial) : null;
    setUpgrade(null);
    openDoc({ build: w.build, settings: w.settings, image: null, recordLength: 32, ...(w.blank ? { blankLight: true } : {}),
      fileName: [w.build.target.model, w.build.target.name, w.build.release.ref.replace(/^r/, '')].join('-') + '.eep.hex',
      note: `The settings Automatic Firmware Update just put on ${w.name} (${relShort(w.build.release)}). Write To Light puts your changes on it.` },
      undefined, e ? { serial: e.serial, save: false, nickname: e.nickname ?? '' } : undefined);
  };
  const openDoc = (d: Doc, file?: { hex: string; sel: PickSel }, light?: LightOpen) => {
    if (light) d = withLight(d, light);
    setDoc(d);
    setScreen({ id: 'edit' });
    pushRecent({ name: d.fileName, ref: d.build.release.ref, model: d.build.target.model,
                 hex: file?.hex ?? writeHex(docImage(d), d.recordLength), sel: file?.sel,
                 when: Date.now() });
  };

  return (
    <>
      <input ref={dbInput} type="file" accept={acceptFor(DB_EXT)} hidden
        onChange={async (e) => {
          const el = e.target as HTMLInputElement;
          const f = el.files?.[0];
          el.value = '';
          if (f && okToReplace()) openDbText(ownName(f.name), await f.text(), null);
        }} />
      {screen.id === 'start' && <Start maps={maps} onText={openText} error={error}
        db={db} dbMsg={dbMsg} onOpenDb={openDb} onNewDb={createDb} onSaveDb={() => saveDb()}
        remembered={db ? null : remembered?.name ?? null} onReopenDb={reopenDb} onForgetDb={forgetDb}
        onRenameLight={(serial, name) => updateDb((x) => renameLight(x, serial, name))}
        onDeleteLight={(serial) => updateDb((x) => removeLight(x, serial))}
        onLoadLight={(serial) => {
          const e = findLight(db?.data, serial);
          const b = e && entryHome(maps, e);
          const conv = e && b && entryIn(maps, e, b);
          if (!e || !b || !conv) { setDbMsg(e ? `No release in the maps has model ${e.model}, so its settings can't be opened.` : ''); return; }
          const base = (e.nickname ?? `${e.model}-${e.name}`).replace(/[^\p{L}\p{N}._ -]+/gu, '').trim().replace(/\s+/g, '-') || e.model;
          setUpgrade(null);
          openDoc({ build: b, settings: conv.settings, image: null, recordLength: 32, serial: e.serial,
            fileName: `${base}-${e.release}.eep.hex`,
            fresh: conv.fresh,
            note: `Loaded from the database: ${lightLabel(e)}, stored on ${e.release}${b.release.ref !== e.release || conv.converted ? `, opened in ${relShort(b.release)}` : ''}. `
              + `Write To Light puts these settings on any ${b.target.model} light, carried over to the release it runs; a different light keeps its own calibration. `
              + 'Update DB stores your changes back to this entry.' });
        }}
        onDbWrite={() => setScreen({ id: 'dbwrite' })}
        onFwUpdate={() => setScreen({ id: 'fwupdate' })}
        onCustomFlash={() => setScreen({ id: 'customflash' })}
        onNew={() => setScreen({ id: 'new' })}
        onLight={() => setScreen({ id: 'light' })}
        onRecent={(r) => openText(r.name, r.hex, r.sel ?? { model: r.model, ref: r.ref, into: r.ref, target: '' })} />}
      {screen.id === 'new' && <NewDoc maps={maps} onCancel={() => setScreen({ id: 'start' })}
        onCreate={(b) => openDoc({ build: b, settings: defaultSettings(b), image: null,
          fileName: `${b.target.name}-${b.release.ref}.eep.hex`, recordLength: 32 })} />}
      {screen.id === 'pick' && <PickBuild maps={maps} img={screen.img} fileName={screen.fileName} preset={screen.preset} fromLight={!!screen.light} old={screen.old}
        onCancel={() => setScreen({ id: 'start' })}
        onOpen={(b, up, exact, sel) => openPicked(b, up, exact, sel, screen.img, screen.fileName, screen.recordLength, screen.light)} />}
      {screen.id === 'light' && <ReadLight maps={maps} db={db?.data ?? null} onCancel={() => setScreen({ id: 'start' })}
        remembered={db ? null : remembered?.name ?? null} onOpenDb={openDb} onReopenDb={reopenDb}
        onStore={storeRead} dbDirty={!!db?.dirty} dbName={db?.name ?? null} onSaveDb={() => saveDb()}
        onOpen={openRead} />}
      {nameAsk && <DbNameDialog initial={nameAsk.initial} saving={nameAsk.then === 'save'}
        taken={[db?.origin === 'file' ? db.name : null, remembered?.name ?? null].filter((x): x is string => !!x)}
        onCancel={() => setNameAsk(null)}
        onOk={(name) => { const then = nameAsk.then; setNameAsk(null); if (then === 'new') startDb(name); else void saveDb(name); }} />}
      {screen.id === 'fwupdate' && <FirmwareUpdate maps={maps} db={db?.data ?? null} onClose={() => setScreen({ id: 'start' })} onEdit={openWritten}
        onStore={(e) => updateDb((x) => putLight(x, e))} dbDirty={!!db?.dirty} dbName={db?.name ?? null} onSaveDb={() => saveDb()} />}
      {screen.id === 'customflash' && <CustomFlash maps={maps} db={db?.data ?? null} onClose={() => setScreen({ id: 'start' })} onEdit={openRead} />}
      {screen.id === 'dbwrite' && db && <DbWrite maps={maps} db={db.data} onClose={() => setScreen({ id: 'start' })}
        onOpen={(d) => openDoc(d)} onStore={(e) => updateDb((x) => putLight(x, e))}
        dbDirty={db.dirty} dbName={db.name} onSaveDb={() => saveDb()} />}
      {screen.id === 'profile' && <NewDoc maps={maps} title={`Apply profile ${screen.fileName}`}
        onCancel={() => setScreen({ id: 'start' })}
        onCreate={(b) => {
          const { settings, losses } = fromSemantic(b, screen.sem, defaultSettings(b));
          openDoc({ build: b, settings, image: null, fresh: freshSettings(null, b, screen.sem, losses),
                    fileName: screen.fileName.replace(/\.json$/i, '') + '.eep.hex', recordLength: 32 });
        }} />}
      {screen.id === 'edit' && doc && <Editor maps={maps} doc={doc} setDoc={setDoc}
        db={db} dbMsg={dbMsg} onUpdateDb={(e) => updateDb((x) => putLight(x, e))} onSaveDb={() => saveDb()}
        preset={loadedPreset} setPreset={setLoadedPreset}
        switchTo={upgrade} onSwitchShown={() => setUpgrade(null)}
        onHome={() => setScreen({ id: 'start' })} />}
    </>
  );
}

// ---------- start screen ----------

function Start(p: { maps: MapFile; onText: (n: string, t: string) => void; onNew: () => void; onLight: () => void;
  onRecent: (r: Recent) => void; error: string;
  db: DbState | null; dbMsg: string; onOpenDb: () => void; onNewDb: () => void; onSaveDb: () => void; onDbWrite: () => void;
  onFwUpdate: () => void; onCustomFlash: () => void;
  onRenameLight: (serial: string, name: string) => void; onDeleteLight: (serial: string) => void; onLoadLight: (serial: string) => void;
  remembered: string | null; onReopenDb: () => void; onForgetDb: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const profInput = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const rel = p.maps.releases.filter((r) => !r.unreleased && !r.unofficial);
  const forks = p.maps.releases.filter((r) => r.unofficial);
  const readFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const f = files[0];
    f.text().then((t) => p.onText(f.name, t));
  };
  const [recent, setRecent] = useState(loadRecent);
  const [showDb, setShowDb] = useState(false);
  // Chrome/Edge: a real file dialog with named filters; .hex/.eep/.json is the
  // default, then .hex only, then profiles, plus All files
  const pick = async (kinds: 'hex' | 'json', fallback: HTMLInputElement | null) => {
    const w = window as unknown as { showOpenFilePicker?: (o: unknown) => Promise<{ getFile(): Promise<File> }[]> };
    if (!w.showOpenFilePicker || PHONE) return fallback?.click();
    const hex = { description: 'EEPROM image (*.hex)', accept: { 'text/plain': ['.hex'] } };
    const custom = { description: 'EEPROM and profiles (*.hex, *.eep, *.json)', accept: { 'text/plain': ['.hex', '.eep'], 'application/json': ['.json'] } };
    const json = { description: 'Settings profile (*.json)', accept: { 'application/json': ['.json'] } };
    try {
      const [h] = await w.showOpenFilePicker({ id: 'anduril-eeprom', excludeAcceptAllOption: false,
        types: kinds === 'hex' ? [custom, hex, json] : [json, custom] });
      const f = await h.getFile();
      p.onText(f.name, await f.text());
    } catch (e) {
      if ((e as Error).name !== 'AbortError') fallback?.click();
    }
  };
  return (
    <div class="page">
      <header class="top">
        <span class="brand">Kotarak's Anduril Config Reforge</span>
        <span class="pill mono">Total maps: {p.maps.releases.reduce((n, r) => n + r.targets.length, 0)} · {rel.length} releases · ToyKeeper {rel[rel.length - 1]?.ref} → {rel[0]?.ref}
          {p.maps.releases.some((r) => r.unreleased) ? ' + trunk' : ''}{forks.map((r) => ' + ' + relShort(r))}</span>
      </header>
      <main class="start"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); readFiles(e.dataTransfer?.files ?? null); }}>
        <h2 class="startlabel">Anduril Configuration</h2>
        <div class="cards">
          <button class="card" onClick={p.onNew}>
            <TabIcon id="newfile" cls="cardicon" />
            <b>New from a release</b>
            <span>Pick a release and a light. Every setting starts at that build's defaults.</span>
          </button>
          <button class="card" onClick={() => pick('hex', input.current)}>
            <TabIcon id="folder" cls="cardicon" />
            <b>Open EEPROM .hex</b>
            <span>A dump read from the light with avrdude or ZFlasher AVR, or a file saved here.</span>
          </button>
          <button class="card" onClick={p.onLight}>
            <TabIcon id="flashlight" cls="cardicon" />
            <b>Read from light</b>
            <span>Connect over UPDI or a USBasp key. Reads the EEPROM, identifies the light and opens it in the right map.</span>
          </button>
        </div>
        <section class="dbpanel">
          <TabIcon id="database" cls="cardicon dbicon" />
          <div class="dbhead">
            <h2>Light database</h2>
            {p.db
              ? <span class="dim small"><b class="mono">{p.db.name}</b> · {p.db.data.lights.length} light{p.db.data.lights.length === 1 ? '' : 's'}
                  {p.db.dirty && <span class="unsaved"> · unsaved changes</span>}</span>
              : <span class="dim small">No database open. Lights read with Read from light can be kept in one, by serial number.</span>}
          </div>
          {p.remembered && (
            <div class="inline gap wrap reopen">
              <button class="btn primary" onClick={p.onReopenDb} title="Open the database file you used last time">Reopen {p.remembered}</button>
              <span class="dim small">Last used here. The browser asks once for access; choose <b>Allow on every visit</b> to open it automatically next time.</span>
              <button class="linkbtn small" onClick={p.onForgetDb} title="Stop offering this file">Forget</button>
            </div>
          )}
          <div class="inline gap wrap">
            <button class="btn" onClick={p.onOpenDb}>Open DB</button>
            <button class="btn" onClick={p.onNewDb}>New DB</button>
            {p.db && <button class={'btn' + (p.db.dirty ? ' primary' : '')} onClick={p.onSaveDb}
              title={p.db.dirty ? 'Save the database to its file' : 'No changes since the last save'}>Save DB</button>}
            <button class="btn" disabled={!p.db} onClick={() => setShowDb(true)}
              title={p.db ? 'List the lights in the database' : 'Open or create a database first'}>Show / Edit DB</button>
            <button class="btn dbwritebtn" disabled={!p.db?.data.lights.length} onClick={p.onDbWrite}
              title={p.db?.data.lights.length ? 'Read a light, find it in the database and write its stored settings to it'
                : 'Open a database with at least one light first'}>Update EEPROM from DB</button>
          </div>
          <p class="dim small dbabout">Keeps a copy of each light's settings, so you can restore them after a factory reset or a
            firmware update, or write them to another light.</p>
          {p.dbMsg && <p class="error">{p.dbMsg}</p>}
        </section>
        <button class="card fwcard" onClick={p.onFwUpdate}>
          <TabIcon id="flashup" cls="cardicon" />
          <b>Automatic Firmware Update</b>
          <span>Reads the light, flashes a firmware update (ToyKeeper's official or Loneoceans fork) and writes the light's settings
            back, carried over to the new release. For one light or a whole batch, a couple of clicks each.
            <b class="fwnet"> Internet connection is required for this operation!</b></span>
        </button>
        {showDb && p.db && <DbList maps={p.maps} db={p.db} onClose={() => setShowDb(false)}
          onRename={p.onRenameLight} onDelete={p.onDeleteLight} onLoad={p.onLoadLight} />}
        <input ref={input} type="file" accept={acceptFor('.hex,.eep,.json')} hidden
          onChange={(e) => readFiles((e.target as HTMLInputElement).files)} />
        <input ref={profInput} type="file" accept={acceptFor('.json')} hidden
          onChange={(e) => readFiles((e.target as HTMLInputElement).files)} />
        <div class={'drop' + (drag ? ' over' : '')}>Drop a .hex anywhere here ·{' '}
          <button class="linkbtn" onClick={() => pick('json', profInput.current)}>Open a settings profile (.json)</button></div>
        {p.error && <p class="error">{p.error}</p>}
        {recent.length > 0 && (
          <section class="recent">
            <h2>Recent</h2>
            {recent.map((r) => (
              <button key={r.name + r.when} class="recentrow" onClick={() => p.onRecent(r)}>
                <span class="mono">{r.name}</span>
                <span class="dim">{r.ref} · {r.model}</span>
              </button>
            ))}
            <button type="button" class="btn small clearrecent"
              onClick={() => { try { localStorage.removeItem(RECENT_KEY); } catch { /* storage unavailable */ } setRecent([]); }}>
              Clear recent</button>
          </section>
        )}
        <StartFoot onCustomFlash={p.onCustomFlash} />
        <p class="dim small startcredit"><a href={FLASHER_PAGE} target="_blank" rel="noopener noreferrer">Anduril Web Flasher</a> by Zeroflow<br />
          Includes zeroflow's anduril-webflasher widget (MIT licence); Anduril and the Loneoceans fork are GPL v3.<br />
          Files never leave this device. Maps are generated from
          ToyKeeper's Anduril source for every release and light. · v{__VERSION__}{__BUILD__ && ` (${__BUILD__})`}<br />
          Free software under the GNU GPL v3, provided as is, without warranty.</p>
        <p class="dim small startcopy">December 2026 © Kotarak</p>
      </main>
    </div>
  );
}

/** The name for a new database file (New DB, or the first save of one started by reading a light). */
function DbNameDialog(p: { initial: string; saving: boolean; taken: string[]; onCancel: () => void; onOk: (name: string) => void }) {
  const [text, setText] = useState(p.initial);
  const name = dbFileName(text);
  const clash = p.taken.some((t) => t.toLowerCase() === name.toLowerCase());
  return (
    <Modal title={p.saving ? 'Name the database' : 'New database'} onClose={p.onCancel}>
      <p class="dim small">{p.saving
        ? 'This database was started by reading a light while none was open. Give it a file name before saving.'
        : 'A new, empty database. Lights you read with Read from light go into it; Save DB writes the file.'}</p>
      <label class="stack gap small">Name
        <input type="text" value={text} maxLength={70} ref={(el) => { if (el && document.activeElement !== el && !el.dataset.f) { el.dataset.f = '1'; el.focus(); el.select(); } }}
          onInput={(e) => setText((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => { if (e.key === 'Enter') p.onOk(name); }} aria-label="Database name" /></label>
      <p class="small">File: <b class="mono">{name}</b></p>
      {clash && <p class="small diffnote">That's the name of the database you use now. Saving the new one in the same folder under this
        name replaces that file, so choose another name to keep both.</p>}
      <div class="actions">
        <button class="btn" onClick={p.onCancel}>Cancel</button>
        <button class="btn primary" onClick={() => p.onOk(name)}>{p.saving ? 'Save' : 'Create'}</button>
      </div>
    </Modal>
  );
}

/** The site's offline version: the portable single file, zipped by the deploy (about 8 times smaller than the HTML). */
// named with the version's digits: 2.0.1 -> Anduril_Config_Reforge_v201.zip (the deploy makes the same name)
const OFFLINE_ZIP = `Anduril_Config_Reforge_v${__VERSION__.replace(/\D/g, '')}.zip`;
/**
 * The start page's last rows: About, then Download offline version under it (on the website only: the
 * portable file is the offline version), both on the left.
 */
function StartFoot(p: { onCustomFlash: () => void }) {
  const [size, setSize] = useState('');
  const [about, setAbout] = useState(false);
  useEffect(() => {
    if (__SINGLE__) return;
    // its size, when the site is reachable (the deploy makes the file, so the build can't know it)
    fetch(OFFLINE_ZIP, { method: 'HEAD', cache: 'no-store' }).then((r) => {
      const n = Number(r.headers.get('content-length'));
      if (r.ok && n > 0) setSize(`${Math.round(n / 1024)} KB`);
    }).catch(() => { /* offline: the link still works once back online */ });
  }, []);
  return (
    <div class="startfoot small">
      <div class="startbtns">
        <button class="btn small aboutbtn" onClick={() => setAbout(true)}>About</button>
        {!__SINGLE__ && <div class="offlinerow">
          <a class="btn small" href={OFFLINE_ZIP} download={OFFLINE_ZIP}>Download offline version (ZIP{size && `, ${size}`})</a>
          <span class="dim">This file is updated periodically. Keep your local copy up to date as well.</span>
        </div>}
      </div>
      {!__SINGLE__ && <p class="dim">One HTML file with all the maps inside. Unzip it and open it in Chrome or Edge: it works without
        internet, reading and writing lights included.</p>}
      {about && <AboutDialog onClose={() => setAbout(false)} onCustomFlash={() => { setAbout(false); p.onCustomFlash(); }} />}
    </div>
  );
}

/** A commit time as the reader's local date and time with their time zone: "2026-12-15 05:41 EST". */
function commitTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const two = (n: number) => String(n).padStart(2, '0');
  let tz = '';
  try { tz = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(d).find((x) => x.type === 'timeZoneName')?.value ?? ''; }
  catch { /* no time zone name */ }
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}${tz ? ' ' + tz : ''}`;
}

function AboutDialog(p: { onClose: () => void; onCustomFlash: () => void }) {
  return (
    <Modal title="About" cls="about" onClose={p.onClose}>
      <p>Anduril Config Reforge is a management and configuration utility for flashlights running the Anduril UI. It reads,
        stores, edits and writes their EEPROM configurations. It offers an extensive set of tools: a database that keeps each
        light's configuration and carries it over to new firmware releases, presets and templates for existing configurations,
        and new configurations from any release, all in a friendly, easy-to-use interface.<br />
        Reforge can automatically update the flashlight's firmware while preserving the existing configuration.</p>
      <p class="small aboutver">Version {__VERSION__}{__BUILD_TIME__ && ` · ${commitTime(__BUILD_TIME__)}`}{__BUILD__ && ` · commit ${__BUILD__}`}<br />
        Tested with Microsoft Edge and Google Chrome for mobile and desktop<br /><br />
        For any questions or suggestions, please contact u/kotarak-71 on Reddit.</p>
      <p>© 2026 Kotarak</p>
      {(PHONE || uiCommandsOn()) && <button type="button" class="aboutgem" aria-label="Flash firmware" onClick={p.onCustomFlash}>◆</button>}
      <span class="memorial">In Memory of Spotty The Cat</span>
    </Modal>
  );
}

/** An ISO time as the local calendar day, YYYY-MM-DD (the database stores UTC). */
function localDay(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The lights in the database: numbered in the order they were added, renamed in place, deleted with ×. */
function DbList(p: { maps: MapFile; db: DbState; onClose: () => void;
  onRename: (serial: string, name: string) => void; onDelete: (serial: string) => void; onLoad: (serial: string) => void }) {
  type Sort = 'added' | 'name' | 'release' | 'model';
  const [sort, setSort] = useState<Sort>('added');
  const [q, setQ] = useState('');
  // a long list draws its first rows only (search and sort still cover every light): opening it stays instant
  const PAGE = 200;
  const [drawn, setDrawn] = useState(PAGE);
  useEffect(() => setDrawn(PAGE), [q, sort]);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const cancelled = useRef(false);   // Escape: the box closing must not save as it loses focus
  const relDate = (ref: string) => p.maps.releases.find((r) => r.ref === ref)?.date ?? '';
  const hits = new Set(searchLights(p.db.data.lights, q));
  const rows = p.db.data.lights.map((l, i) => ({ l, n: i + 1 })).filter((x) => hits.has(x.l));
  // by the name shown: the nickname, else model and build name; "K9" before "K10", case ignored
  const shown = (l: DbLight) => l.nickname || `${l.model} ${l.name}`;
  if (sort === 'name') rows.sort((a, b) => shown(a.l).localeCompare(shown(b.l), undefined, { numeric: true, sensitivity: 'base' }) || a.n - b.n);
  if (sort === 'release') rows.sort((a, b) => relDate(b.l.release).localeCompare(relDate(a.l.release)) || a.n - b.n);
  if (sort === 'model') rows.sort((a, b) => a.l.model.localeCompare(b.l.model) || a.l.name.localeCompare(b.l.name) || a.n - b.n);
  const start = (serial: string, now: string) => { cancelled.current = false; setEditing(serial); setText(now); };
  const finish = (save: boolean) => {
    if (!save) cancelled.current = true;
    else if (cancelled.current) return;
    if (save && editing) p.onRename(editing, text);
    setEditing(null);
  };
  const del = (l: DbLight, n: number) => {
    if (confirm(`Delete ${isConfig(l.serial) ? 'configuration' : 'light'} ${n}, ${lightLabel(l)}, from the database?\n\nIts stored settings are lost once you save the database.`)) p.onDelete(l.serial);
  };
  const count = p.db.data.lights.length;
  const unsaved = useMemo(() => p.db.dirty ? unsavedLights(p.db.data, p.db.known) : new Set<string>(), [p.db]);
  const deleted = p.db.dirty ? deletedLights(p.db.data, p.db.known) : 0;
  return (
    <Modal title={`Database ${p.db.name}`} onClose={p.onClose}>
      <p class="dim small dbintro">{count} light{count === 1 ? '' : 's'}, numbered in the order they were added. Click a name to rename it.
        {unsaved.size ? ' Those with a bracket in front were added or changed since the last save.' : ''}</p>
      {count > 1 && (
        <div class="dbtools">
          <input type="search" class="dbsearch" placeholder="Search name, model, release, serial" value={q}
            onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search the lights" />
          <label class="inline gap small nowrap">Sort
            <select value={sort} onChange={(e) => setSort((e.target as HTMLSelectElement).value as Sort)}>
              <option value="added">by entry</option>
              <option value="name">by name</option>
              <option value="release">by release date</option>
              <option value="model">by model</option>
            </select></label>
          {q.trim() && <span class="dim small">{rows.length} of {count} match</span>}
        </div>
      )}
      {count
        ? <div class="dblist">
            {rows.slice(0, drawn).map(({ l, n }) => (
              <div key={l.serial} class={'dbrow' + (unsaved.has(l.serial) ? ' unsavedrow' : '')}
                title={unsaved.has(l.serial) ? 'Added or changed since the last save' : undefined}>
                <span class="dbnum mono">{n}</span>
                <span class="dbname">
                  {editing === l.serial
                    ? <input type="text" class="dbedit" value={text} placeholder={`${l.model} ${l.name}`} ref={(el) => el?.focus()}
                        onInput={(e) => setText((e.target as HTMLInputElement).value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') { e.stopPropagation(); finish(false); } }}
                        onBlur={() => finish(true)} aria-label={`Name of light ${n}`} />
                    : <button class="linkbtn dbnamebtn" onClick={() => start(l.serial, l.nickname ?? '')} title="Click to rename">
                        {l.nickname ? <b>{l.nickname}</b> : <span class="mono">{l.model} {l.name}</span>}</button>}
                </span>
                <span class="dim small dbinfo">{l.nickname ? `${l.model} ${l.name} · ` : ''}{l.release} · updated {localDay(l.updated)}
                  <br />{isManual(l.serial) || isConfig(l.serial) ? serialText(l) : <>serial <span class="mono">{l.serial}</span></>}</span>
                <button class="btn small dbload" onClick={() => p.onLoad(l.serial)} aria-label={`Load light ${n} into the editor`}
                  title="Load these settings into the editor, to look at them, change them or write them to a light"><TabIcon id="load" cls="loadicon" /> Load</button>
                <button class="x dbdel" aria-label={`Delete light ${n}`} title="Delete from the database" onClick={() => del(l, n)}>×</button>
              </div>
            ))}
            {rows.length > drawn && (
              <div class="dbmore">
                <span class="dim small">Showing {drawn} of {rows.length}{q.trim() ? ' matching' : ''}. Search finds any of them.</span>
                <button class="btn small" onClick={() => setDrawn(drawn + PAGE)}>Show {Math.min(PAGE, rows.length - drawn)} more</button>
                <button class="btn small" onClick={() => setDrawn(rows.length)}>Show all</button>
              </div>
            )}
          </div>
        : <p class="dim">No lights yet. Read a light with Read from light and keep <b>Save in database</b> checked.</p>}
      <div class="actions">{p.db.dirty && <span class="dbunsaved" role="status">{deleted
        ? `${deleted} item${deleted === 1 ? '' : 's'} deleted. Database not saved!` : 'Database not saved'}</span>}<button class="btn primary" onClick={p.onClose}>Close</button></div>
    </Modal>
  );
}

// ---------- choosing a release + light ----------

/** row tint by maker, from the model number: Hank 0111–0284, Fireflies 0411–0463 */
function brandClass(model: string) {
  const n = parseInt(model, 10);
  if (n >= 111 && n <= 284) return 'hank';
  if (n >= 411 && n <= 463) return 'ffl';
  return '';
}

function LightList(p: { targets: Target[]; value: string | null; onChange: (m: string) => void;
  note?: (t: Target) => string }) {
  const [q, setQ] = useState('');
  const list = p.targets.filter((t) => !q || (t.model + ' ' + t.name).toLowerCase().includes(q.toLowerCase()));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector('.lightrow.on') as HTMLElement | null;
    if (el && box.current) box.current.scrollTop = el.offsetTop - box.current.offsetTop - 60;
  }, [p.targets]);
  return (
    <div class="stack gap">
      <input type="search" placeholder="Search model number or name" value={q}
        onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search lights" />
      <div class="lightlist" role="listbox" aria-label="Lights" ref={box}>
        {list.map((t) => (
          <label key={t.model} class={'lightrow ' + brandClass(t.model) + (p.value === t.model ? ' on' : '')}>
            <input type="radio" name="light" checked={p.value === t.model} onChange={() => p.onChange(t.model)} />
            <span class="mono">{t.model}</span>
            <span class="lname">{t.name}</span>
            <span class="dim">{t.mcu}</span>
            {p.note && <span class="dim">{p.note(t)}</span>}
          </label>
        ))}
        {!list.length && <div class="dim pad">No matching lights.</div>}
      </div>
    </div>
  );
}

function NewDoc(p: { maps: MapFile; onCancel: () => void; onCreate: (b: Build) => void; title?: string }) {
  const [ref, setRef] = useState(p.maps.releases.find((r) => !r.unreleased && !r.unofficial)!.ref);
  const rel = p.maps.releases.find((r) => r.ref === ref)!;
  const [model, setModel] = useState<string | null>(null);
  const t = rel.targets.find((x) => x.model === model) ?? null;
  const b = t ? makeBuild(p.maps, rel, t) : null;
  // releases Automatic Firmware Update can flash (needs the online catalog; offline, nothing is marked)
  const [flashable, setFlashable] = useState<Set<string>>(new Set());
  useEffect(() => {
    let live = true;
    loadFirmwareIndex().then((fw) => { if (live) setFlashable((f) => new Set([...f, ...updateChoices(p.maps, fw).map((r) => r.ref)])); }, () => {});
    // Loneoceans' newest published firmware, which Reforge mirrors: the 'loneoceans' release (his latest maps)
    loadLoMirror().then((m) => { if (live && m?.mirror.firmware.length) setFlashable((f) => new Set([...f, 'loneoceans'])); });
    return () => { live = false; };
  }, []);
  return (
    <div class="page center">
      <div class="dialog wide">
        <h1>{p.title ?? 'New from a release'}</h1>
        <p class="dim">All settings start at the chosen build's defaults.</p>
        <label class="stack">
          <span class="sub">1. Official ToyKeeper Anduril release</span>
          <select value={ref} class={'relsel' + (flashable.has(ref) ? ' fwrel' : '')} onChange={(e) => setRef((e.target as HTMLSelectElement).value)}>
            {p.maps.releases.map((r) => <option key={r.ref} value={r.ref} class={flashable.has(r.ref) ? 'fwrel' : 'nofw'}>{relLabel(r)}</option>)}
          </select>
          {flashable.size > 0 && <span class="dim small"><span class="fwswatch" /> Automatic Firmware Update can also
            flash this release to a light.</span>}
          {rel.unofficial && <span class="dim small">Unofficial fork by loneoceans (commit {rel.commit}, {rel.date}): only the Hank and FireFlies lights with Lume drivers.</span>}
        </label>
        <span class="sub">2. Light (build target)</span>
        <LightList targets={rel.targets} value={model} onChange={setModel}
          note={(x) => `${x.defaults.length / 2} bytes`} />
        {b && <p class="summary">{rel.ref} · {b.target.model} {b.target.name} · settings at
          0x{b.base.toString(16).padStart(2, '0')}–0x{(b.base + b.configSize - 1).toString(16).padStart(2, '0')}
          · {b.fields.length} settings · {b.target.eepromSize}-byte EEPROM
          {b.target.wl ? ' · wear-levelled memory in lower half' : ''}</p>}
        <div class="actions">
          <button class="btn" onClick={p.onCancel}>Cancel</button>
          <button class="btn primary" disabled={!b} onClick={() => b && p.onCreate(b)}>Create with defaults</button>
        </div>
      </div>
    </div>
  );
}

// ---------- read from light (zeroflow's <anduril-light> widget) ----------

interface LightElement extends HTMLElement {
  read(o?: unknown): Promise<LightRead>;
  writeEeprom(o: { eeprom: string | Uint8Array; madeFor: { model: string; build: string }; note?: string;
    version?: 'strict' | 'warn'; layoutMode?: 'enforce' | 'advise' | 'skip'; require?: { serial?: string } }): Promise<EepromWriteResult>;
  flash(o: { source: { build: string; model?: string } | { hex: string | Uint8Array }; hexMode?: 'enforce' | 'advise' | 'skip';
    eeprom?: { bytes: string | Uint8Array; layoutMode?: 'enforce' | 'advise' | 'skip' }; require?: { serial?: string } }): Promise<FlashResult>;
  retry(): Promise<FlashResult>;
  /** Loads the release lists in the background, so that the result of a read doesn't wait for them (2.15.0). */
  preload?(): void;
  /** An adapter is listed in the widget's adapter box; false: "Not selected". Its `adapter` event tells when it changes. */
  adapterSelected?: boolean;
  /** `retry`: a flash failed and can be retried, null when not; `flashed`: the last flash went through. */
  state?: { retry: unknown; flashed: unknown };
  keepBackup?: ((b: { zip: () => Uint8Array; zipName: string }) => Promise<string>) | null;
}
/** What the widget's flash() resolves with (the parts Reforge uses). */
interface FlashResult { model: string | null; build: string | null; name: string | null; flashVerified: boolean;
  settings?: { layoutChecked: boolean; layoutWarnings: string[]; eeprom: Uint8Array } }

/** zeroflow's full flasher, which can restore a backup ZIP. */
const FLASHER_PAGE = 'https://zeroflow.github.io/anduril-webflasher/';
const FlasherLink = () => <a href={FLASHER_PAGE} target="_blank" rel="noopener noreferrer">zeroflow's flasher page</a>;

// One element for the whole session: moving it keeps its connection and backup,
// removing it from the page would end them.
let lightEl: LightElement | null = null;
function lightElement(): LightElement {
  if (!lightEl) {
    lightEl = document.createElement('anduril-light') as LightElement;
    lightEl.setAttribute('catalog', catalogBase());
    // the widget's adapter keys only choose the adapter: Reforge's own keys read and write (2.2.7)
    lightEl.setAttribute('select-only', '');
    // where the widget sends people to restore a backup ZIP (its default is the catalog's address, which has no page here)
    lightEl.setAttribute('flasher', FLASHER_PAGE);
    const holder = document.createElement('div');
    holder.id = 'light-holder';
    holder.hidden = true;
    holder.appendChild(lightEl);
    document.body.appendChild(holder);
  }
  return lightEl;
}

/**
 * Before a read: a new reading for every light. With a serial number (UPDI lights) the open connection stays:
 * the widget checks the serial and reads again when another light is on the adapter, or after a flash. Only a light
 * without one (ISP) is disconnected first, as the widget can't tell two of them apart. Closing and at once reopening
 * a CH340 UPDI adapter failed on Windows ("No echo received for UPDI command: NetworkError: The device has been lost").
 */
async function freshRead(): Promise<void> {
  const session = (lightElement() as unknown as { session?: { state?: { device?: { serial: string | null } | null }; startOver?: () => Promise<void> } }).session;
  const device = session?.state?.device;
  if (!device || device.serial) return;
  try { await session?.startOver?.(); } catch { /* reads anyway */ }
}

function ReadLight(p: { maps: MapFile; db: LightDb | null; remembered: string | null; onOpenDb: () => void; onReopenDb: () => void;
  onCancel: () => void; onOpen: (r: LightRead, id: Identified, light?: LightOpen) => void;
  onStore: (r: LightRead, id: Identified, light: LightOpen | undefined) => { ok: boolean; text: string };
  dbDirty: boolean; dbName: string | null; onSaveDb: () => void }) {
  // New Read: what each light of this batch did to the database
  const [log, setLog] = useState<{ ok: boolean; text: string }[]>([]);
  const [replace, setReplace] = useState(false);
  const [save, setSave] = useState(true);
  const [nick, setNick] = useState('');
  const [nickFor, setNickFor] = useState('');
  // a light without a serial (ISP): kept as a new light, or the person says which stored light it is
  const [readNo, setReadNo] = useState(0);
  const [isp, setIsp] = useState<{ key: string; mode: 'new' | 'pick' | 'none'; pick: string }>({ key: '', mode: 'new', pick: '' });
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const adapter = useAdapter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useClearOnReconnect(() => setErr(''), busy);
  const [res, setRes] = useState<{ r: LightRead; id: Identified } | null>(null);
  const supported = 'serial' in navigator || 'usb' in navigator;
  const pending = useRef(false);

  // collect: picking up a read the widget's own key started; it may still be
  // finishing, so 'busy' is retried quietly for a few seconds
  const read = async (collect = false) => {
    if (pending.current) return;
    pending.current = true;
    setErr(''); setBusy(true);
    try {
      for (let tries = 0; ; tries++) {
        try {
          const r = await lightElement().read();
          setRes({ r, id: identify(p.maps, r) });
          setReadNo((n) => n + 1);
          setReplace(false);
          break;
        } catch (e) {
          const code = (e as { code?: string }).code;
          if (collect && code === 'busy' && tries < 40) { await new Promise((ok) => setTimeout(ok, 150)); continue; }
          if (code !== 'cancelled' && code !== 'no-adapter' && !(collect && code === 'busy')) setErr((e as Error).message || String(e));
          break;
        }
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    let live = true;
    const el = lightElement();
    // The widget's own connect key reads the light without telling the page.
    // When it gets there, ask for the result: read() reuses that backup, so
    // nothing is read twice and no device chooser opens.
    const onState = (e: Event) => {
      const phase = (e as CustomEvent<{ phase: string }>).detail?.phase;
      if (phase === 'ready' && !pending.current) read(true);
      if (phase === 'idle' && !pending.current) setRes(null);   // "start over"
    };
    el.addEventListener('state', onState);
    loadWidget().then(() => {
      if (!live) return;
      box.current?.appendChild(el);
      setReady(true);
      el.preload?.();
    }).catch(() => live && setErr('Could not load the flasher widget.'));
    return () => {
      live = false;
      el.removeEventListener('state', onState);
      document.getElementById('light-holder')?.appendChild(el);
    };
  }, []);

  const r = res?.r, id = res?.id;
  const serial = lightSerial(r);
  const noSerial = !!r && !serial;
  const buildName = id?.build?.target.name ?? r?.name ?? r?.model ?? 'light';
  const choices = noSerial ? manualLights(p.db, r!.model) : [];
  // every read starts with "new light"
  const ispKey = String(readNo);
  if (noSerial && isp.key !== ispKey) setIsp({ key: ispKey, mode: 'new', pick: '' });
  const known = serial ? findLight(p.db, serial) : isp.mode === 'pick' ? findLight(p.db, isp.pick) : null;
  // a new read, a database opened after reading, or another choice starts the nickname box with the stored nickname (or empty)
  const nickKey = serial ? `${serial}|${known ? 'known' : ''}` : `isp|${readNo}|${isp.mode}|${isp.pick}|${known ? 'known' : ''}`;
  if (r && nickFor !== nickKey) { setNickFor(nickKey); setNick(known?.nickname ?? ''); }
  const light = (): LightOpen | undefined =>
    serial ? { serial, save: !!known || save, nickname: nick, replace }
    : noSerial && isp.mode === 'new' ? { serial: newManualId(), save: true, nickname: nick.trim() || nextManualName(p.db, r!.model ?? '', buildName) }
    : noSerial && isp.mode === 'pick' && known ? { serial: known.serial, save: true, nickname: nick, replace }
    : undefined;
  const hasSaved = !!r && !!id && (id.build ? !id.neverSaved : hasSavedSettings(p.maps, r));
  const noDbHint = !p.db && (
    <div class="inline gap wrap small">
      <span class="dim">No database is open, so the editor can't tell whether this light is already in yours.</span>
      {p.remembered && <button class="btn small primary" onClick={p.onReopenDb}>Reopen {p.remembered}</button>}
      <button class="btn small" onClick={p.onOpenDb}>Open DB</button>
      {(save || noSerial) && <span class="dim">Otherwise it goes into a new database, which is added to yours when you open it.</span>}
    </div>
  );
  const knownInfo = known && (
    <>
      <div><b>In the database</b> as {lightLabel(known)} · stored on {known.release}, {localDay(known.updated)}</div>
      <div class="small dim">{hasSaved
        ? 'The light has saved settings, so the editor opens with the light\'s settings. Update DB in the editor stores them.'
        : 'The light has no saved settings (just flashed?), so the editor opens with the settings stored in the database.'}</div>
      {hasSaved && (
        <label class="inline gap small longcheck"><input type="checkbox" checked={replace} onChange={(e) => setReplace((e.target as HTMLInputElement).checked)} />
          <span>Replace the stored settings with the light's own</span></label>
      )}
    </>
  );

  /** Keep this light in the database, start the widget over and read the next light. */
  const newRead = async () => {
    if (!r || !id) return;
    const done = p.onStore(r, id, light());
    setLog((l) => [...l, done]);
    if (!done.ok) return;      // keep it on screen, to open it and choose the release instead
    setRes(null);
    // a fresh read: the widget would reuse its last reading for "the same light", and lights without a
    // serial (ISP) all look the same to it
    await freshRead();
    await read();
  };
  const how = r?.evidence === 'identical' ? 'firmware identical to the official build'
    : r?.evidence === 'defaults' ? 'firmware recognized by its default settings'
    : 'firmware not in the flasher\'s catalog';
  return (
    <div class="page center">
      <div class="dialog wide">
        <h1>Read from light</h1>
        <p class="mobilenote">{PHONE ? 'On Android, use Chrome with a CH340-based UPDI adapter (USB ID 1A86:7523) on a USB OTG cable.' : 'Chrome for Android is supported.'}</p>
        <p class="dim">Connect the light with a UPDI programmer (Web Serial) or a USBasp programmer (WebUSB), then press <b>Read light</b>.<br />
          The flasher widget reads the light and makes a full backup; nothing is written.
          The model and build date the light reports pick the map.</p>
        <FirstUse interfaces />
        {!supported && <div class="banner">This browser has neither Web Serial nor WebUSB. Use Chrome or Edge (Firefox: UPDI only).</div>}
        <div ref={box} class="lightbox">{!ready && !err && <span class="dim small">Loading the flasher widget…</span>}</div>
        {err && <p class="error">{err}</p>}
        {r && id && (
          <div class={'lightresult' + (id.exact ? ' good' : '')}>
            <div><b>{r.model ?? 'Unknown model'}</b> {r.name ?? ''} · {r.mcu} · build {buildText(r.build)}</div>
            <div class="small dim">{how}{r.serial ? ` · serial ${r.serial}` : ''}{r.catalogError ? ` · catalog: ${r.catalogError}` : ''}</div>
            <div>{id.note}</div>
            <div class="small dim">Use <b>save ZIP</b> in the panel above to keep the full backup (firmware and settings).</div>
          </div>
        )}
        {r && id && (
          <div class="dbread">
            {noSerial ? (
              <>
                <div class="small">This light has no serial number (lights read over ISP with a USBasp, such as ATtiny1634 and ATtiny85 lights, have none),
                  so say which light it is:</div>
                <div class="stack ispchoice">
                  <label class="inline gap"><input type="radio" name="isp" checked={isp.mode === 'new'} onChange={() => setIsp({ ...isp, mode: 'new' })} />
                    <span>Save in database as a new light</span></label>
                  <label class="inline gap"><input type="radio" name="isp" checked={isp.mode === 'pick'} disabled={!choices.length}
                    onChange={() => setIsp({ ...isp, mode: 'pick' })} />
                    <span>This is</span>
                    <select value={isp.pick} disabled={!choices.length} aria-label="Which stored light this is"
                      onChange={(e) => setIsp({ ...isp, mode: 'pick', pick: (e.target as HTMLSelectElement).value })}>
                      <option value="">{choices.length ? 'choose a stored light…' : 'no stored lights without a serial'}</option>
                      {choices.map((l) => <option key={l.serial} value={l.serial}>{lightLabel(l)}{l.model !== r.model ? ` (${l.model})` : ''}</option>)}
                    </select></label>
                  <label class="inline gap"><input type="radio" name="isp" checked={isp.mode === 'none'} onChange={() => setIsp({ ...isp, mode: 'none' })} />
                    <span>Don't save</span></label>
                </div>
                {isp.mode === 'pick' && !known && <div class="small diffnote">Choose the stored light, or it isn't linked to the database.</div>}
                {knownInfo}
                {noDbHint}
              </>
            ) : known ? knownInfo : (
              <>
                <label class="inline gap"><input type="checkbox" checked={save} onChange={(e) => setSave((e.target as HTMLInputElement).checked)} />
                  <span>Save in database</span></label>
                {noDbHint}
              </>
            )}
            {(serial ? known || save : isp.mode === 'new' || (isp.mode === 'pick' && known)) && (
              <label class="inline gap nickrow"><span class="small">Nickname</span>
                <input type="text" value={nick} onInput={(e) => setNick((e.target as HTMLInputElement).value)}
                  placeholder={noSerial && isp.mode === 'new' ? nextManualName(p.db, r.model ?? '', buildName) : 'optional, e.g. Hank Emisar D4v2 Stonewashed Ti'} /></label>
            )}
          </div>
        )}
        <div class="actions">
          <button class={'btn' + (r ? '' : ' primary savegood')} disabled={!ready || !adapter || busy} title={adapter ? undefined : NO_ADAPTER} onClick={() => read()}>
            {busy ? 'Reading…' : r ? 'Read again' : 'Read light'}</button>
          {r && id && <button class="btn" disabled={!adapter || busy} onClick={newRead}
            title={adapter ? 'Keep this light in the database as shown above, then read the next light' : NO_ADAPTER}>New Read</button>}
          {r && id && <button class="btn primary" onClick={() => p.onOpen(r, id, light())}>
            {id.exact ? `Open in ${relShort(id.release!)}` : 'Choose the release…'}</button>}
        </div>
        {log.length > 0 && (
          <div class="readlog">
            <div class="inline between wrap gap">
              <b>Read this session: {log.length} light{log.length === 1 ? '' : 's'}</b>
              {p.dbDirty && <span class="inline gap small"><span class="unsaved">Not saved to {p.dbName ?? 'a file'} yet</span>
                <button class="btn small primary" onClick={p.onSaveDb}>Save DB</button></span>}
            </div>
            <ol class="small">{log.map((x, i) => <li key={i} class={x.ok ? '' : 'error'}>{x.text}</li>)}</ol>
          </div>
        )}
        <div class="actions backrow"><button class="btn" onClick={p.onCancel}>Back</button></div>
        <LightCredit />
      </div>
    </div>
  );
}

/** Start page: read a light, find it in the database by serial and write its stored settings to it. */
// ---------- Automatic Firmware Update ----------

/** The firmware Reforge's catalog can flash, from its release manifests (fetched once per session). */
let fwIndex: Promise<FirmwareIndex> | null = null;
async function fetchJson<T>(url: string): Promise<T> {
  let res: Response;
  try { res = await fetch(url, { cache: 'no-cache' }); } catch (e) { throw new Error(`${url}: ${(e as Error).message || 'no connection'}`); }
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  try { return await res.json() as T; } catch { throw new Error(`${url}: not JSON`); }
}
async function firmwareFrom(base: string): Promise<FirmwareIndex> {
  const idx = await fetchJson<{ releases: { tag: string; hexCount?: number; manifest?: string }[] }>(base + 'releases.json');
  const withHex = idx.releases.filter((r) => (r.hexCount ?? 0) > 0 && r.manifest);
  const manifests = await Promise.all(withHex.map(async (r) => ({ tag: r.tag, ...(await fetchJson<object>(base + r.manifest)) })));
  return firmwareIndex(manifests);
}
function loadFirmwareIndex(): Promise<FirmwareIndex> {
  fwIndex ??= (async () => {
    // the catalog the flasher widget uses; if that fails, the live site's (a page opened from an unexpected place)
    const bases = [...new Set([catalogBase(), SITE_URL + 'catalog/'])];
    const errors: string[] = [];
    for (const base of bases) {
      try { return await firmwareFrom(base); } catch (e) { errors.push((e as Error).message); }
    }
    throw new Error(errors.join('; '));
  })();
  fwIndex.catch(() => { fwIndex = null; });
  return fwIndex;
}

/** Loneoceans' published firmware as Reforge mirrors it (app/public/loneoceans/); null when it can't be read. */
let loMirror: Promise<{ base: string; mirror: LoMirror } | null> | null = null;
function loBases(): string[] {
  return [...new Set([...(__LO_MIRROR__ ? [__LO_MIRROR__] : []),
    ...(/^https?:$/.test(location.protocol) ? [new URL('loneoceans/', location.href).href] : []), SITE_URL + 'loneoceans/'])];
}
function loadLoMirror(): Promise<{ base: string; mirror: LoMirror } | null> {
  loMirror ??= (async () => {
    for (const base of loBases()) {
      try { return { base, mirror: await fetchJson<LoMirror>(base + 'index.json') }; } catch { /* next */ }
    }
    loMirror = null;   // try again next time
    return null;
  })();
  return loMirror;
}
/** A mirrored firmware file as text, checked against the SHA-256 the mirror recorded. */
async function loHex(base: string, file: string, sha256: string): Promise<string> {
  let res: Response;
  try { res = await fetch(base + encodeURIComponent(file), { cache: 'no-cache' }); }
  catch (e) { throw new Error(`Could not download ${file} from Reforge's Loneoceans mirror (${(e as Error).message || 'no connection'}).`); }
  if (!res.ok) throw new Error(`Could not download ${file} from Reforge's Loneoceans mirror (HTTP ${res.status}).`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (crypto.subtle) {
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (hash !== sha256) throw new Error(`${file} from Reforge's Loneoceans mirror is not the file that was mirrored (SHA-256 differs); nothing was flashed.`);
  }
  return new TextDecoder().decode(bytes);
}

// 'written': only the settings, on a light that already ran the firmware (Auto Preset); preset: what Auto Preset did
type UpdateRow = { light: string; serial: string | null; from: string; to: string; preset?: string;
  status: 'updated' | 'written' | 'current' | 'skipped' | 'cancelled' | 'failed'; note: string; backup?: { url: string; name: string } };

/**
 * Load in Editor on the custom firmware page (2.2.11): read the light again and open it in the editor, linked to its
 * database entry when it has one. The read goes through New Read's path (openRead), so an uncertain map is picked first.
 * (Automatic Firmware Update opens the settings it just wrote instead: openWritten.)
 */
function useLoadInEditor(maps: MapFile, db: LightDb | null, onEdit: (r: LightRead, id: Identified, light?: LightOpen) => void,
                         setErr: (s: string) => void) {
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setErr(''); setLoading(true);
    try {
      await freshRead();
      const r = await lightElement().read();
      const serial = lightSerial(r);
      const e = serial ? findLight(db, serial) : null;
      setLoading(false);
      onEdit(r, identify(maps, r), e ? { serial: e.serial, save: false, nickname: e.nickname ?? '' } : undefined);
    } catch (e) {
      setLoading(false);
      const x = e as { code?: string; message?: string };
      if (x.code !== 'cancelled' && x.code !== 'no-adapter') setErr(x.message || String(e));
    }
  };
  return { loading, load };
}

function FirmwareUpdate(p: { maps: MapFile; db: LightDb | null; onClose: () => void; onStore: (e: DbLight) => void;
  onEdit: (w: Written) => void;
  dbDirty: boolean; dbName: string | null; onSaveDb: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { ready, loadErr } = useLightWidget(box);
  const adapter = useAdapter();
  const [fw, setFw] = useState<FirmwareIndex | null>(null);
  const [fwErr, setFwErr] = useState('');
  const [step, setStep] = useState<'idle' | 'reading' | 'review' | 'flashing' | 'writing' | 'failed' | 'finish' | 'defaults'>('idle');
  // Auto Preset: put this preset on every light, on top of its own settings (can't change during a light)
  const [autoOn, setAutoOn] = useState(loadAutoPresetOn);
  const [preset, setPreset] = useState<AutoPreset | null>(loadAutoPreset);
  const [presetMsg, setPresetMsg] = useState('');
  const presetInput = useRef<HTMLInputElement>(null);
  // the preset is read from its file on every visit here and for every light; until it is, or when it can't be, no update starts
  const [presetFile, setPresetFile] = useState<'reading' | 'ok' | 'ask' | 'again'>(() => (!preset || preset.copy ? 'ok' : 'reading'));
  const [fileMsg, setFileMsg] = useState('');       // why the file can't be read; presetMsg: what's wrong with one just selected
  const auto = autoOn && presetFile === 'ok' ? preset : null;
  const live = useRef(auto);          // for update(): the preset it has just read, before the next render
  live.current = auto;
  const reloadPreset = async (ask: boolean) => {
    const x = await reloadAutoPreset(ask);
    if (x.ok) setPreset(x.preset);
    setPresetFile(x.ok ? 'ok' : x.why); setFileMsg(x.ok ? '' : x.message);
    return x;
  };
  // entering the screen: the click that led here lets the browser ask for permission, which only matters with the box checked
  useEffect(() => { void reloadPreset(autoOn && navigator.userActivation?.isActive !== false); }, []);
  const prep = (pl: UpdatePlan): UpdatePlan => pl.ok && live.current ? withAutoPreset(pl, live.current) : pl;
  const readPreset = (name: string, text: string, h: RememberedFile | null = null) => {
    try { setPreset(selectAutoPreset(name, text, h)); setPresetFile('ok'); setFileMsg(''); setPresetMsg(''); }
    catch (e) { setPresetMsg(`${name}: ${(e as Error).message}`); }
  };
  // the light being updated: its ToyKeeper plan and, for a Loneoceans light, the Loneoceans one; `choice` is the one to flash
  // pick: the maps offered for a light whose model has no release at its build date, the one in use, and the planner's inputs
  type Pick = { choices: MapChoice[]; i: number; err: string; fallback?: { build: Build; settings: Settings } };
  // fb: the planner's fallback settings (its database entry); as: the model to flash as (PARTNER_MODELS), '' = its own
  const [cur, setCur] = useState<{ r: LightRead; plan: Planned; tk: Planned | null; tkNote: string; lo: Planned | null; loNote: string; pick?: Pick;
    fb?: { build: Build; settings: Settings }; as?: string; asErr?: string } | null>(null);
  const [choice, setChoice] = useState<'tk' | 'lo'>('tk');
  // for the widget's state listener (set up once): the current step and light, and finish()
  const stepRef = useRef(step); stepRef.current = step;
  const curRef = useRef(cur); curRef.current = cur;
  const finishRef = useRef<(r: LightRead, plan: Planned) => void>(() => {});
  // updates that failed part-way (kept across reloads), and the one being finished
  const [interrupted, setInterrupted] = useState<Interrupted[]>(loadInterrupted);
  const [fin, setFin] = useState<{ r: LightRead; x: Interrupted } | null>(null);
  // a light whose saved settings fit no map: offered the newest firmware with its defaults (firmware only)
  const [dflt, setDflt] = useState<{ r: LightRead; to: Build; source: { build: string; model: string }; why: string; downgrade?: string;
    preset?: AutoResult } | null>(null);
  const [mirror, setMirror] = useState<{ base: string; mirror: LoMirror } | null>(null);
  // the ToyKeeper release every light of this session is updated to: '' = the newest (each light's newest with firmware)
  const [toRef, setToRef] = useState('');
  // the model of the light the widget last read (by Update this light or its own keys): Update to then lists only
  // the releases that have it, so a release without the light's model can't be chosen
  const [seenModel, setSeenModel] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [log, setLog] = useState<UpdateRow[]>([]);
  const [addDb, setAddDb] = useState(true);
  const backup = useRef<{ url: string; name: string } | null>(null);
  const supported = 'serial' in navigator || 'usb' in navigator;
  useClearOnReconnect(() => setErr(''), step === 'reading' || step === 'flashing' || step === 'writing');
  const [written, setWritten] = useState<Written | null>(null);   // for Load in Editor

  useEffect(() => {
    loadLoMirror().then(setMirror);
    loadFirmwareIndex().then(setFw, (e) => setFwErr(`Could not read Reforge's firmware catalog, so nothing can be updated (${(e as Error).message}). `
      + 'Check the connection and open this screen again.'));
    // keep every backup the flasher reads; the one taken before a flash goes into that light's log row.
    // Set once the widget is defined: set before, it would sit on the element and hide the widget's own setter.
    const el = lightElement();
    let live = true;
    let unsub: (() => void) | undefined;
    loadWidget().then(() => {
      if (!live) return;
      type St = { device: unknown; backup: { modelNumber: string | null } | null; phase: { name: string }; flashed: unknown; retry: unknown };
      const session = (el as unknown as { session?: { subscribe?: (fn: (st: St) => void) => () => void } }).session;
      unsub = session?.subscribe?.((st) => {
        setSeenModel(st.device ? st.backup?.modelNumber ?? null : null);
        // a failed update retried with the widget's own key, and done: finish it here too (else Retry/Stop stays up)
        const c = curRef.current;
        if (stepRef.current === 'failed' && c && st.phase.name === 'ready' && st.flashed && !st.retry) {
          setErr('');
          finishRef.current(c.r, c.plan);
        }
      });
      el.keepBackup = async ({ zip, zipName }) => {
        backup.current = { url: URL.createObjectURL(new Blob([zip() as Uint8Array<ArrayBuffer>], { type: 'application/zip' })), name: zipName };
        return 'kept by Reforge';
      };
    }, () => { /* the widget's own error shows */ });
    return () => { live = false; el.keepBackup = null; unsub?.(); };
  }, []);

  // a light read with another model's map is named by its own model (the target's)
  const lightName = (r: LightRead, plan?: Planned) =>
    (plan && plan.from.target.model !== r.model ? plan.to.target.name : plan?.from.target.name) ?? r.name ?? r.model ?? 'light';
  /** Where a plan goes, for the log: a release, or Loneoceans' published firmware. */
  const toText = (plan: Planned) => plan.loneoceans ? `Loneoceans ${plan.loneoceans.published}`
    : relShort(plan.to.release) + (plan.modelChange ? ` as ${plan.modelChange.to}` : '');
  const add = (row: UpdateRow) => setLog((l) => [...l, row]);
  /**
   * Keep a light in the database after a successful write, when asked to; null when not. A light without a serial number (ISP, USBasp) can't be
   * told from others, so it's added as a new light with a default name, like Read from light does.
   */
  const store = (r: LightRead, b: Build, settings: Settings): DbLight | null => {
    if (!addDb || !p.db) return null;
    const serial = lightSerial(r);
    const e = serial ? entryFor(b, settings, serial, findLight(p.db, serial)?.nickname)
      : entryFor(b, settings, newManualId(), nextManualName(p.db, b.target.model, b.target.name));
    p.onStore(e);
    return e;
  };
  const storedText = (e: DbLight | null) => !e ? '' : isManual(e.serial) ? `Saved in the database as a new light, ${e.nickname}.` : 'Saved in the database.';

  /** A light that already runs the target firmware: nothing is written, so the database isn't touched either. */
  const upToDate = (r: LightRead, plan: Planned) => add({ light: lightName(r, plan), serial: lightSerial(r),
    from: relShort(plan.from.release), to: toText(plan), status: 'current',
    preset: plan.preset ? `Preset ${plan.preset.name}: the light already has its settings.` : presetFailed(plan),
    note: (plan.loneoceans ? "Already on Loneoceans' newest published firmware; nothing flashed."
      : toRef && plan.to.release.ref === toRef ? `Already on ${toRef}, the chosen release; nothing flashed.`
      : 'Already on the newest official release; nothing flashed.')
      + (addDb && p.db ? ' Nothing was written, so the database is unchanged.' : '') });

  /** Why Auto Preset left this light alone, for the log. */
  const presetFailed = (plan: Planned) => plan.presetErr ? `Preset not applied: ${plan.presetErr}` : undefined;
  /** A light that already runs the target firmware: with Auto Preset its settings are still written, without a flash. */
  const current = async (r: LightRead, plan: Planned) => {
    const same = () => { upToDate(r, plan); setCur(null); setStep('idle'); };
    if (!plan.preset) return same();
    const serial = lightSerial(r);
    const row = { light: lightName(r, plan), serial, from: relShort(plan.from.release), to: '' };
    const pl = planLightWrite(p.maps, plan.to, plan.settings, r);
    const no = !pl.ok ? pl.reason : pl.problems.join('; ');
    if (!pl.ok || no) {
      add({ ...row, status: 'skipped', note: `Already on ${toText(plan)}; nothing flashed.`, preset: `Preset not applied: ${no}` });
      setCur(null); setStep('idle');
      return;
    }
    if (!pl.changes.length) return same();
    setStep('writing');
    try {
      const res = await lightElement().writeEeprom({ eeprom: pl.eeprom, madeFor: pl.madeFor, note: pl.note, version: 'strict',
        layoutMode: pl.layoutMode, ...(serial ? { require: { serial } } : {}) });
      if (res.bytes.length) {
        const stored = store(r, pl.build, pl.settings);
        setWritten({ build: pl.build, settings: pl.settings, name: lightName(r, plan), serial: serial ?? stored?.serial ?? null, blank: false });
        add({ ...row, status: 'written', preset: presetText(plan.preset), backup: backup.current ?? undefined,
          note: [`Already on ${toText(plan)}, so nothing was flashed.`,
            plan.fromFallback ? 'The light had no saved settings: its database entry was written.' : '', storedText(stored)].filter(Boolean).join(' ') });
      } else upToDate(r, plan);
    } catch (e) {
      const c = (e as { code?: string }).code ?? '';
      if (c === 'cancelled' || c === 'no-adapter') add({ ...row, status: 'cancelled', note: 'Cancelled in the flasher; nothing was changed.' });
      else {
        const why = ((e as Error).message || String(e)) + (c === 'light-changed' ? ' Nothing was written; press Update this light again.' : '');
        setErr(why);
        add({ ...row, status: 'failed', note: `The preset's settings were not written: ${why}`, backup: backup.current ?? undefined });
      }
    }
    setCur(null); setStep('idle');
  };

  /** Read the light in the adapter, plan its update, and flash it right away when there is nothing to accept first. */
  const update = async () => {
    if (!fw) return;
    setErr(''); setCur(null); setStep('reading');
    if (autoOn) {
      const x = await reloadPreset(true);
      if (!x.ok) { setStep('idle'); return; }
      live.current = x.preset;
    }
    let r: LightRead;
    try {
      // a fresh read for every light: the widget reuses its last reading for "the same light"
      await freshRead();
      backup.current = null;
      r = await lightElement().read();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'cancelled' && code !== 'no-adapter') setErr((e as Error).message || String(e));
      setStep('idle');
      return;
    }
    const serial = lightSerial(r);
    if (r.model) setSeenModel(r.model);
    // a chosen release without this light's model: choose again (the list now shows only the releases that have it)
    if (toRef && r.model && !updateChoicesFor(p.maps, fw, r.model).some((x) => x.ref === toRef)) {
      setErr(`${toRef} has no firmware for model ${r.model}${r.name ? ` (${r.name})` : ''}. Choose a release under Update to: it now lists only the releases that have this light.`);
      setStep('idle');
      return;
    }
    // an update of this light that failed after its firmware was flashed: only the settings are missing
    const x = interruptedFor(interrupted, r);
    if (x && runsTarget(p.maps, r, x) && interruptedTarget(p.maps, x)) {
      setFin({ r, x });
      setStep('finish');
      return;
    }
    // the old firmware is still there: the flash never happened, and a normal update follows. Any other firmware
    // (a flash cut off part-way) keeps the record, for when the new firmware is on the light.
    if (x && runsOld(p.maps, r, x)) setInterrupted((l) => forgetInterrupted(l, r));
    // a light that never saved settings takes its database entry, when the database knows it
    const e = serial ? findLight(p.db, serial) : null;
    const home = e && entryHome(p.maps, e);
    const fallback = home && e ? { build: home, settings: e.settings } : undefined;
    const plan = prep(planUpdate(p.maps, r, fw, fallback, undefined, toRef || undefined));
    // a light that runs Loneoceans firmware can also stay on it: his newest published firmware, mirrored by Reforge
    const lb = lightBuild(p.maps, r);
    const lo = mirror && lb.ok && isLoneoceans(lb.from) && mirror.mirror.firmware.some((f) => f.model === r.model)
      ? prep(planLoUpdate(p.maps, r, mirror.mirror, fallback)) : null;
    if (lo?.ok) {
      setCur({ r, plan: plan.ok ? plan : lo, tk: plan.ok ? plan : null, tkNote: plan.ok ? '' : plan.reason, lo, loNote: '', fb: fallback });
      setChoice(plan.ok ? 'tk' : 'lo');
      setStep('review');
      return;
    }
    // no release has the light's model at its build date: offer the maps that fit its settings, best first
    if (!plan.ok && !identify(p.maps, r).release) {
      const choices = mapChoices(p.maps, r);
      for (let i = 0; i < choices.length; i++) {
        const c = choices[i].build;
        const pp = prep(planUpdate(p.maps, r, fw, fallback, { ref: c.release.ref, model: c.target.model }, toRef || undefined));
        if (!pp.ok) continue;
        setCur({ r, plan: pp, tk: pp, tkNote: '', lo: null, loNote: '', pick: { choices, i, err: '', fallback } });
        setChoice('tk');
        setStep('review');
        return;
      }
    }
    // nothing fits its saved settings: offer the firmware alone, the light starting on the new firmware's defaults
    if (!plan.ok && !lb.ok && (() => { const id = identify(p.maps, r); return !id.release || (!id.exact && !id.bad); })()) {
      const d = planDefaultsUpdate(p.maps, r, fw, toRef || undefined);
      if (d.ok) { setDflt({ r, to: d.to, source: d.source, why: plan.reason, downgrade: d.downgrade,
        ...(live.current ? { preset: presetOnDefaults(d.to, live.current) } : {}) }); setErr(''); setStep('defaults'); return; }
    }
    if (!plan.ok) {
      add({ light: r.name ?? r.model ?? 'light', serial, from: buildText(r.build), to: '', status: 'skipped',
        note: plan.reason + (lo && !lo.ok ? ` Loneoceans: ${lo.reason}` : '') });
      setStep('idle');
      return;
    }
    // a light whose model has a partner (PARTNER_MODELS): always the review, to choose the model to flash it as
    if (plan.ok && r.model && PARTNER_MODELS[r.model]) {
      setCur({ r, plan, tk: plan, tkNote: '', lo: null, loNote: lo && !lo.ok ? lo.reason : '', fb: fallback, as: '' });
      setChoice('tk');
      setStep('review');
      return;
    }
    if (plan.upToDate) { await current(r, plan); return; }
    setCur({ r, plan, tk: plan, tkNote: '', lo: null, loNote: lo && !lo.ok ? lo.reason : '' });
    setChoice('tk');
    if (plan.confirm.length || plan.losses.length || plan.presetErr) { setStep('review'); return; }
    await flash(r, plan);
  };

  const finish = (r: LightRead, plan: Planned) => {
    stepRef.current = 'idle';   // at once: the widget's state may report the same success again before the render
    back.done();
    const serial = lightSerial(r);
    setInterrupted((l) => forgetInterrupted(l, r));
    const stored = store(r, plan.to, plan.settings);
    setWritten({ build: plan.to, settings: plan.settings, name: lightName(r, plan), serial: serial ?? stored?.serial ?? null,
      blank: plan.blank && !plan.fromFallback });
    const fresh = Object.values(plan.fresh).filter((f) => f.kind === 'new').length;
    add({ light: lightName(r, plan), serial, from: relShort(plan.from.release), to: toText(plan), status: 'updated',
      note: [plan.blank ? (plan.fromFallback ? 'The light had no saved settings: its database entry was written.' : 'The light had no saved settings: it starts on the defaults.')
          : plan.preset?.all ? 'Calibration carried over.' : 'Settings carried over.',
        fresh ? `${fresh} new setting${fresh === 1 ? '' : 's'} at the default.` : '',
        plan.repaired.length ? `Out of range on the light, reset to the default: ${badText(plan.repaired)}.` : '',
        plan.losses.length ? `${plan.losses.length} could not be carried over as they were.` : '',
        storedText(stored)].filter(Boolean).join(' '),
      preset: plan.preset ? presetText(plan.preset) : presetFailed(plan),
      backup: backup.current ?? undefined });
    setCur(null);
    setStep('idle');
  };
  finishRef.current = finish;
  const failed = (r: LightRead, plan: Planned, e: unknown) => {
    const x = e as { code?: string; message?: string; detail?: { retry?: boolean; stage?: string } };
    if (x.code === 'cancelled') {
      add({ light: lightName(r, plan), serial: lightSerial(r), from: relShort(plan.from.release), to: toText(plan), status: 'cancelled',
        note: 'Cancelled in the flasher; nothing was changed.' });
      setCur(null); setStep('idle');
      return;
    }
    setErr(x.message || String(e));
    // remembered in case the firmware got flashed: the next update of this light then writes the settings
    if (r.model) setInterrupted((l) => rememberInterrupted(l, { serial: lightSerial(r), model: r.model!, mcu: r.mcu ?? null,
      name: lightName(r, plan), from: relShort(plan.from.release), fromRef: plan.from.release.ref, to: toText(plan), toRef: plan.to.release.ref,
      ...(plan.modelChange ? { toModel: plan.modelChange.to } : {}),
      ...(plan.loneoceans ? { lo: plan.loneoceans } : {}), ...(plan.preset ? { preset: plan.preset } : {}), settings: plan.settings, at: new Date().toISOString() }));
    if (x.detail?.retry) { setStep('failed'); return; }   // the light is half-way: retry on the same light
    add({ light: lightName(r, plan), serial: lightSerial(r), from: relShort(plan.from.release), to: toText(plan), status: 'failed',
      note: x.message || String(e), backup: backup.current ?? undefined });
    setCur(null); setStep('idle');
  };
  const flash = async (r: LightRead, plan: Planned) => {
    setStep('flashing');
    const serial = lightSerial(r);
    try {
      const f = plan.loneoceans;
      const source = 'file' in plan.source
        ? { hex: await loHex(mirror!.base, plan.source.file, f!.sha256) }
        : plan.source;
      // another model's firmware (PARTNER_MODELS, checked by the planner): the widget warns instead of refusing
      await lightElement().flash({ source, hexMode: plan.modelChange ? 'advise' : 'enforce',
        eeprom: { bytes: plan.eeprom, layoutMode: plan.layoutMode }, ...(serial ? { require: { serial } } : {}) });
      finish(r, plan);
    } catch (e) { failed(r, plan, e); }
  };
  const retry = async () => {
    if (!cur && !dflt) return;
    const before = err;
    setErr(''); setStep('flashing');
    try { await lightElement().retry(); } catch (e) {
      const again = retryAgain(e, before);
      if (again !== null) { setErr(again); setStep('failed'); }           // cancelled, or failed again: still half-way
      else if ((e as { code?: string }).code === 'cancelled') giveUp();   // cancelled by "start over"
      else if (cur) failed(cur.r, cur.plan, e);
      else defaultsFailed(e);
      return;
    }
    if (cur) finish(cur.r, cur.plan); else defaultsDone();
  };
  /** Firmware only, for a light whose settings fit no map: it starts on the new firmware's defaults. */
  const flashDefaults = async () => {
    if (!dflt) return;
    const { r, to, source, preset: x } = dflt;
    const serial = lightSerial(r);
    // with Auto Preset the defaults are written with the preset on top; otherwise the light is left without saved settings
    const eeprom = x?.ok && x.use.changes ? { bytes: settingsHex(to, x.settings), layoutMode: 'enforce' as const } : undefined;
    setErr(''); setStep('flashing');
    try { await lightElement().flash({ source, hexMode: 'enforce', ...(eeprom ? { eeprom } : {}), ...(serial ? { require: { serial } } : {}) }); } catch (e) {
      const x = e as { code?: string; message?: string; detail?: { retry?: boolean } };
      if (x.code === 'cancelled') setStep('defaults');
      else if (x.detail?.retry) { setErr(x.message || String(e)); setStep('failed'); }   // half-way: retry on the same light
      else defaultsFailed(e);
      return;
    }
    defaultsDone();
  };
  const defaultsDone = () => {
    if (!dflt) return;
    back.done();
    const { r, to, preset: x } = dflt, serial = lightSerial(r), name = to.target.name;
    const settings = x?.ok ? x.settings : defaultSettings(to);
    const stored = store(r, to, settings);
    setWritten({ build: to, settings, name, serial: serial ?? stored?.serial ?? null, blank: !(x?.ok && x.use.changes) });
    add({ light: name, serial, from: buildText(r.build), to: relShort(to.release), status: 'updated',
      note: (x?.ok && x.use.changes ? 'Its settings fit no map, so it starts on the new firmware\'s defaults.'
        : 'Firmware only: its settings fit no map, so the light starts on the new firmware\'s defaults.')
        + (stored ? ' ' + storedText(stored) : ''),
      preset: x && (x.ok ? presetText(x.use) : `Preset not applied: ${x.reason}`), backup: backup.current ?? undefined });
    setDflt(null); setErr(''); setStep('idle');
  };
  const defaultsFailed = (e: unknown) => {
    if (!dflt) return;
    add({ light: dflt.to.target.name, serial: lightSerial(dflt.r), from: buildText(dflt.r.build), to: relShort(dflt.to.release), status: 'failed',
      note: ((e as Error).message || String(e)) + (/restore/.test((e as Error).message ?? '') ? '' : ' If the light stays dark, restore its backup ZIP on the flasher page.'),
      backup: backup.current ?? undefined });
    setDflt(null); setErr(''); setStep('idle');
  };
  const cancelDefaults = () => {
    if (!dflt) return;
    add({ light: dflt.to.target.name, serial: lightSerial(dflt.r), from: buildText(dflt.r.build), to: '', status: 'skipped',
      note: 'Its settings fit no map; not updated.' });
    setDflt(null); setStep('idle');
  };
  /** Finish an interrupted update: the light runs the new firmware, write the settings that were carried over. */
  const finishInterrupted = async () => {
    if (!fin) return;
    const { r, x } = fin;
    const serial = lightSerial(r);
    const to = interruptedTarget(p.maps, x)!;
    // the kept settings have the preset of that time; one selected now goes on top (it changes nothing when it's the same)
    const ap = auto ? applyAutoPreset(to, x.settings, auto) : null;
    const used = ap?.ok ? (ap.use.changes || x.preset?.name !== ap.use.name ? ap.use : x.preset) : x.preset;
    const pl = planLightWrite(p.maps, to, ap?.ok ? ap.settings : x.settings, r);
    if (!pl.ok) { setErr(pl.reason); return; }
    setErr(''); setStep('flashing');
    try {
      const res = await lightElement().writeEeprom({ eeprom: pl.eeprom, madeFor: pl.madeFor, note: pl.note, version: 'strict',
        layoutMode: pl.layoutMode, ...(serial ? { require: { serial } } : {}) });
      setInterrupted((l) => forgetInterrupted(l, r));
      const stored = store(r, pl.build, pl.settings);
      setWritten({ build: pl.build, settings: pl.settings, name: x.name, serial: serial ?? stored?.serial ?? null, blank: false });
      add({ light: x.name, serial, from: x.from, to: x.to, status: 'updated',
        note: (res.bytes.length ? 'Finished the interrupted update: the settings were written.'
          : 'Finished the interrupted update: the light already had the settings.') + (stored ? ' ' + storedText(stored) : ''),
        preset: ap && !ap.ok ? `Preset not applied: ${ap.reason}` : used && presetText(used),
        backup: backup.current ?? undefined });
      setFin(null); setStep('idle');
    } catch (e) {
      const c = (e as { code?: string }).code;
      if (c !== 'cancelled') setErr((e as Error).message || String(e));
      setStep('finish');
    }
  };
  const discardInterrupted = () => {
    if (!fin) return;
    setInterrupted((l) => forgetInterrupted(l, fin.r));
    add({ light: fin.x.name, serial: lightSerial(fin.r), from: fin.x.from, to: fin.x.to, status: 'skipped',
      note: 'The interrupted update was discarded: the light keeps the settings it has now.' });
    setFin(null); setErr(''); setStep('idle');
  };
  const giveUp = () => {
    if (dflt) { defaultsFailed(new Error('Not retried.')); return; }
    if (!cur) return;
    add({ light: lightName(cur.r, cur.plan), serial: lightSerial(cur.r), from: relShort(cur.plan.from.release), to: toText(cur.plan),
      status: 'failed', note: 'Not retried. Reforge kept the settings: if the new firmware got flashed, the next update of this light writes them. '
        + 'If the light stays dark, restore its backup ZIP on the flasher page.',
      backup: backup.current ?? undefined });
    setCur(null); setErr(''); setStep('idle');
  };
  useOwnRetry(step, giveUp);
  const back = useLeave(step, () => cur ? lightName(cur.r, cur.plan) : dflt?.to.target.name ?? 'the light', backup, p.onClose);

  const busy = step === 'reading' || step === 'flashing' || step === 'writing';
  // Load in Editor: once the last light in the log was updated, and nothing else is going on
  const canEdit = !!written && step === 'idle' && log.length > 0 && ['updated', 'written'].includes(log[log.length - 1].status);
  const cal = preset ? presetCalibration(preset.file) : [];
  const plan = cur?.plan;
  const STATUS: Record<UpdateRow['status'], string> = { updated: '✓ updated', written: '✓ settings written', current: '✓ up to date', skipped: '– skipped', cancelled: '– cancelled', failed: '✗ failed' };
  return (
    <div class="page center">
      <div class="dialog wide">
        <h1>Automatic Firmware Update</h1>
        <p class="mobilenote">{PHONE ? 'On Android, use Chrome with a CH340-based UPDI adapter (USB ID 1A86:7523) on a USB OTG cable.' : 'Chrome for Android is supported.'}</p>
        <p class="dim">Connect a light and press <b>Update this light</b>. Reforge reads it, picks ToyKeeper's newest official release
          for it, or the release chosen under <b>Update to</b>, and carries its settings over to that release, calibration included; settings new in that release start at their
          defaults. A light that runs Loneoceans firmware can instead stay on Loneoceans: his newest published firmware for it,
          which Reforge keeps a copy of. The flasher then asks once: press its <b>flash</b> key, and it flashes the firmware, writes the settings and checks
          both. Then connect the next light and press <b>Update this light</b> again.</p>
        <FirstUse interfaces />
        {!supported && <div class="banner">This browser has neither Web Serial nor WebUSB. Use Chrome or Edge.</div>}
        {fwErr && <p class="error">{fwErr}</p>}
        <div class="inline gap wrap autopreset">
          <label class="check" title="When checked, the selected preset will be applied automatically during firmware update">
            <input type="checkbox" checked={autoOn} disabled={step !== 'idle'}
              onChange={(e) => {
                const v = (e.target as HTMLInputElement).checked;
                saveAutoPresetOn(v); setAutoOn(v);
                if (v && presetFile !== 'ok') void reloadPreset(true);
              }} />Auto Preset</label>
          <button class={'btn small' + (preset ? '' : ' none')} disabled={step !== 'idle'} onClick={() => askPresetFile(presetInput.current, readPreset)}
            title={preset ? `${preset.name}: ${preset.file.items.length} settings${preset.file.defaults ? ', saved in Template mode' : ''}${preset.file.source
              ? `, from ${preset.file.source.name} ${preset.file.source.release}` : ''}. Press to select another preset file.` : 'Select a preset file'}>
            {preset ? preset.name : 'not selected'}</button>
          <PresetInput input={presetInput} read={readPreset} />
          {presetMsg ? <span class="ferr">{presetMsg}</span>
            : autoOn && fileMsg ? <>
            <span class="ferr">{fileMsg} Or uncheck Auto Preset to update without it.</span>
            {presetFile === 'ask' && <button class="btn small" disabled={step !== 'idle'} onClick={() => void reloadPreset(true)}>Allow</button>}
          </>
            : autoOn && !preset ? <span class="dim small">No preset selected, so none will be applied.</span>
            : autoOn && cal.length > 0 && <span class="dim small">Its {cal.map((x) => x.toLowerCase()).join(' and ')} won't be applied: every light keeps its own.</span>}
          {autoOn && !presetMsg && preset?.copy && <span class="dim small">This browser can't read the file again by itself: select it again if it changed.</span>}
        </div>
        <div ref={box} class="lightbox">{!ready && !loadErr && <span class="dim small">Loading the flasher widget…</span>}</div>
        {(loadErr || err) && <p class="error">{loadErr || err}</p>}

        {step === 'review' && plan && cur && (
          <div class="banner fwreview">
            <b>{lightName(cur.r, plan)}: {relShort(plan.from.release)} → {toText(plan)}</b>
            {cur.lo && <p>This light runs Loneoceans firmware. It can move to ToyKeeper's newest official release, or stay on Loneoceans
              with his newest published firmware for it.</p>}
            {cur.lo && (
              <label class="inline gap fwchoice">{toRef ? 'Continue with' : 'Continue with latest'}
                <select value={choice} onChange={(e) => {
                  const c = (e.target as HTMLSelectElement).value as 'tk' | 'lo';
                  setChoice(c); setCur({ ...cur, plan: c === 'lo' ? cur.lo! : cur.tk! });
                }}>
                  <option value="tk" disabled={!cur.tk}>ToyKeeper{cur.tk ? ` (${relShort(cur.tk.to.release)})` : ' (not available)'}</option>
                  <option value="lo">Loneoceans ({cur.lo.loneoceans!.published}{cur.lo.upToDate ? ', already on it' : ''})</option>
                </select></label>
            )}
            {choice === 'tk' && cur.r.model && PARTNER_MODELS[cur.r.model] && !cur.pick && (() => {
              const mine = cur.r.model!, others = PARTNER_MODELS[mine];
              // the model's name from the target release, else from any release that has it
              const name = (m: string) => (cur.plan.to.release.targets.find((t) => t.model === m)
                ?? p.maps.releases.flatMap((r) => r.targets).find((t) => t.model === m) ?? cur.plan.from.target).name;
              return (
                <label class="inline gap fwchoice">Flash as
                  <select value={cur.as ?? ''} onChange={(e) => {
                    const v = (e.target as HTMLSelectElement).value;
                    const pp = prep(planUpdate(p.maps, cur.r, fw!, cur.fb, undefined, toRef || undefined, v || undefined));
                    setCur(pp.ok ? { ...cur, plan: pp, tk: pp, as: v, asErr: '' } : { ...cur, as: v, asErr: pp.reason });
                  }}>
                    <option value="">{mine} {name(mine)} (this light's model)</option>
                    {others.map((other) => {
                      // greyed out where the chosen release has no firmware for that model
                      const there = updateTarget(p.maps, other, fw!, toRef || undefined);
                      const ok = !!there && (!toRef || there.release.ref === toRef);
                      return <option key={other} value={other} disabled={!ok}>{other} {name(other)}{ok ? '' : ` (not in ${toRef})`}</option>;
                    })}
                  </select></label>);
            })()}
            {cur.asErr && <p class="error">{cur.asErr}</p>}
            {choice === 'tk' && (!cur.lo || !!toRef || !!plan.modelChange) && plan.confirm.map((c) => c.startsWith('WARNING! ')
              ? <p key={c} class="danger"><b>WARNING!</b> {c.endsWith(KEEP_MODEL_NOTE)
                  ? <>{c.slice('WARNING! '.length, -KEEP_MODEL_NOTE.length)}<b>{KEEP_MODEL_NOTE}</b></> : c.slice('WARNING! '.length)}</p>
              : <p key={c} class={/downgrade|^Caution: /i.test(c) ? 'warn' : undefined}>{c}</p>)}
            {cur.pick && (
              <label class="inline gap fwchoice">Read the light's settings with
                <select value={cur.pick.i} onChange={(e) => {
                  const i = +(e.target as HTMLSelectElement).value;
                  const c = cur.pick!.choices[i].build;
                  const pp = prep(planUpdate(p.maps, cur.r, fw!, cur.pick!.fallback, { ref: c.release.ref, model: c.target.model }, toRef || undefined));
                  setCur(pp.ok ? { ...cur, plan: pp, tk: pp, pick: { ...cur.pick!, i, err: '' } }
                    : { ...cur, pick: { ...cur.pick!, i, err: pp.reason } });
                }}>
                  {cur.pick.choices.map((c, i) => <option key={i} value={i}>{c.label}</option>)}
                </select></label>
            )}
            {cur.pick?.err && <p class="error">{cur.pick.err}</p>}
            {choice === 'tk' && cur.lo && <p>ToyKeeper: its settings are carried over, but features only Loneoceans firmware has go away.</p>}
            {cur.lo && !cur.tk && <p class="dim small">ToyKeeper: {cur.tkNote}</p>}
            {choice === 'lo' && plan.loneoceans && (plan.upToDate
              ? <p>The light already runs Loneoceans' newest published firmware for it (build {plan.loneoceans.version.slice(2)}); nothing will be flashed.</p>
              : <p>Loneoceans: Reforge flashes his newest published firmware for this light (build {plan.loneoceans.version.slice(2)}, published {plan.loneoceans.published}),
                  a copy Reforge keeps of the file on his page, and carries the settings over.</p>)}
            {cur.loNote && <p class="dim small">Loneoceans firmware is not offered: {cur.loNote}</p>}
            {(() => {
              // settings the target release doesn't have at all (a downgrade, or another light's release) are dropped
              const gone = plan.losses.filter((l) => l.kind === 'gone');
              const rest = plan.losses.filter((l) => !gone.includes(l));
              const name = (k: string) => metaFor(k)?.label ?? k;
              return <>
                {gone.length > 0 && <p>Not in {toText(plan)}, so dropped: {gone.map((l) => name(l.key)).join(', ')}.</p>}
                {rest.length > 0 && <>
                  <p>These settings could not be carried over as they were; the new release's defaults are used for them unless noted:</p>
                  <ul class="small">{rest.map((l) => <li key={l.key + l.message}>{name(l.key)}: {l.message}</li>)}</ul>
                </>}
              </>;
            })()}
            {plan.preset && <p>Preset <b>{plan.preset.name}</b> will be applied: {plan.preset.changes || 'no'} change{plan.preset.changes === 1 ? '' : 's'}.</p>}
            {plan.presetErr && <p class="warn">Preset <b>{auto?.name}</b> can't be applied to this light: {plan.presetErr}. <b>Continue</b> updates
              the light without it.</p>}
            <div class="actions fwbtns">
              <button class="btn primary" disabled={!!cur.pick?.err || !!cur.asErr || (!adapter && !(plan.upToDate && !plan.preset))}
                title={adapter || (plan.upToDate && !plan.preset) ? undefined : NO_ADAPTER}
                onClick={() => void (plan.upToDate ? current(cur.r, plan) : flash(cur.r, plan))}>Continue</button>
              <button class="btn" onClick={() => { add({ light: lightName(cur.r, plan), serial: lightSerial(cur.r), from: relShort(plan.from.release),
                to: toText(plan), status: 'cancelled', note: 'Cancelled before flashing; nothing was changed.' }); setCur(null); setStep('idle'); }}>Cancel</button>
            </div>
          </div>
        )}
        {step === 'defaults' && dflt && (
          <div class="banner fwreview">
            <b>{dflt.to.target.name}: {buildText(dflt.r.build)} → {relShort(dflt.to.release)}, with the default settings</b>
            <p>{olderThanMaps(p.maps, dflt.r)
              ? <>This light's firmware ({dflt.r.model} {buildText(dflt.r.build)}) is older than the oldest release Reforge knows, and keeps its
                  settings in another layout, so they can't be carried over.</>
              : <>Reforge doesn't know this light's firmware ({dflt.r.model} {buildText(dflt.r.build)}), and none of its maps fits the
                  light's saved settings, so they can't be carried over.</>}</p>
            {dflt.downgrade && <p class="warn"><b>{dflt.downgrade}</b></p>}
            <p class="warn"><b>The light's settings will be lost.</b> Reforge can still {dflt.downgrade ? 'do it' : 'update it'}: it flashes {relShort(dflt.to.release)} for
              model {dflt.r.model}{dflt.preset?.ok && dflt.preset.use.changes ? <>, and the light starts on that firmware's default settings with
              preset <b>{dflt.preset.use.name}</b> on top ({dflt.preset.use.changes} change{dflt.preset.use.changes === 1 ? '' : 's'}).</>
              : <>, firmware only, and the light starts on that firmware's default settings. Set it up again afterwards,
              or write saved settings from the database.</>}</p>
            {dflt.preset && !dflt.preset.ok && <p class="warn">Preset <b>{auto?.name}</b> can't be applied to this light: {dflt.preset.reason}.</p>}
            <p class="small">The backup ZIP of this read keeps the old firmware and settings.{!olderThanMaps(p.maps, dflt.r)
              && ' Read from light can still open those settings with a build you choose.'}</p>
            <div class="actions fwbtns">
              <button class="btn primary" disabled={!adapter} title={adapter ? undefined : NO_ADAPTER} onClick={flashDefaults}>Update with default settings</button>
              <button class="btn" onClick={cancelDefaults}>Cancel</button>
            </div>
          </div>
        )}
        {step === 'finish' && fin && (
          <div class="banner fwreview">
            <b>{fin.x.name}: finish the interrupted update ({fin.x.from} → {fin.x.to})</b>
            <p>An update of this light stopped after its firmware was flashed: it runs {fin.x.to}, but the settings carried over from
              {' '}{fin.x.from}{fin.x.preset ? ` and preset ${fin.x.preset.name}` : ''} were not written{fin.r.eeprom.every((v) => v === 0xff) ? ', so it runs on the firmware\'s defaults' : ''}.
              Reforge kept them: press <b>Write settings</b> to write them now.</p>
            {!lightSerial(fin.r) && <p class="small">This light has no serial number, so Reforge can't be sure it is the same{' '}
              {fin.x.model} it was updating ({new Date(fin.x.at).toLocaleString()}). Write only if it is.</p>}
            <div class="actions fwbtns">
              <button class="btn primary" disabled={!adapter} title={adapter ? undefined : NO_ADAPTER} onClick={finishInterrupted}>Write settings</button>
              <button class="btn" onClick={discardInterrupted}>Discard</button>
            </div>
          </div>
        )}
        {step === 'failed' && (cur || dflt) && (
          <div class="banner">
            <p>The update of {cur ? lightName(cur.r, cur.plan) : dflt!.to.target.name} did not finish. Reconnect the same light if needed and press <b>Retry</b>.
              {cur && <> After <b>Stop</b>, Reforge keeps the settings: if the new firmware got flashed, the next update of this light writes them.</>}
              {' '}If the light stays dark, restore its backup ZIP on <FlasherLink />.</p>
            <div class="actions fwbtns">
              <button class="btn primary" onClick={retry}>Retry</button>
              <button class="btn" onClick={giveUp}>Stop</button>
            </div>
          </div>
        )}

        {fw && (() => {
          const all = updateChoices(p.maps, fw);
          const rels = seenModel ? updateChoicesFor(p.maps, fw, seenModel) : all;
          const missing = !!toRef && !rels.some((r) => r.ref === toRef);
          return all.length > 1 && rels.length > 0 && (
            <label class="inline gap fwchoice fwto">Update to
              <select value={toRef} disabled={busy || step !== 'idle'} onChange={(e) => { setToRef((e.target as HTMLSelectElement).value); setErr(''); }}>
                <option value="">Latest ({relShort(rels[0])})</option>
                {rels.slice(1).map((r) => <option key={r.ref} value={r.ref}>{relShort(r)}</option>)}
                {missing && <option value={toRef} disabled>{toRef} (no model {seenModel})</option>}
              </select>
              {seenModel && <span class="dim small fwtonote">Releases with model {seenModel}, the light on the adapter.</span>}
              {toRef && !missing && <span class="dim small fwtonote">Every light of this session goes to {toRef}, a downgrade for lights on a newer
                release (each one asks first).</span>}
            </label>);
        })()}
        <div class="inline gap wrap fwactions">
          <button class="btn primary savegood" disabled={!fw || !ready || !adapter || busy || (autoOn && presetFile !== 'ok') || step === 'review' || step === 'failed' || step === 'finish' || step === 'defaults'}
            title={adapter ? undefined : NO_ADAPTER} onClick={update}>
            {step === 'reading' ? 'Reading…' : step === 'flashing' ? 'Flashing…' : step === 'writing' ? 'Writing…' : 'Update this light'}</button>
          <label class="check small"><input type="checkbox" checked={addDb && !!p.db} disabled={!p.db} onChange={(e) => setAddDb((e.target as HTMLInputElement).checked)} />
            {p.db ? `Keep each updated light in the database (${p.dbName ?? 'open database'})` : 'Open a database on the start page to keep updated lights in it'}</label>
          {p.db && p.dbDirty && <button class="btn primary" onClick={p.onSaveDb}>Save DB</button>}
        </div>

        {log.length > 0 && (
          <table class="fwlog small">
            <thead><tr><th>Light</th><th>From → to</th><th>Result</th><th></th></tr></thead>
            <tbody>{log.map((x, i) => (
              <tr key={i} class={x.status}>
                <td>{x.light}{x.serial && <div class="dim mono">{x.serial}</div>}</td>
                <td class="mono">{x.from}{x.to && ` → ${x.to}`}</td>
                <td><b>{STATUS[x.status]}</b><div class="dim">{x.note}</div>{x.preset && <div class="fwpreset">{x.preset}</div>}</td>
                <td>{x.backup && <a href={x.backup.url} download={x.backup.name}>backup ZIP</a>}</td>
              </tr>))}
            </tbody>
          </table>
        )}
        <div class="actions backrow">
          <button class="btn" disabled={!canEdit || busy} onClick={() => written && p.onEdit(written)}
            title="Open the settings just written to the light in the editor">Load in Editor</button>
          <button class="btn" disabled={busy} onClick={back.leave}>Back</button>
          {back.question}
        </div>
        <LightCredit />
      </div>
    </div>
  );
}

function DbWrite(p: { maps: MapFile; db: LightDb; onClose: () => void; onOpen: (d: Doc) => void;
  onStore: (e: DbLight) => void; dbDirty: boolean; dbName: string; onSaveDb: () => void }) {
  // after a successful write the light's entry follows it: what the light now holds, in the release it runs
  const [synced, setSynced] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const { ready, loadErr } = useLightWidget(box);
  const adapter = useAdapter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useClearOnReconnect(() => setErr(''), busy);
  const [found, setFound] = useState<{ r: LightRead; e: DbLight; plan: Extract<LightWritePlan, { ok: true }>; fresh: string[] } | null>(null);
  const [done, setDone] = useState<EepromWriteResult | null>(null);
  const supported = 'serial' in navigator || 'usb' in navigator;
  // a light without a serial, read and waiting for the person to say which stored light it is
  const [pending, setPending] = useState<LightRead | null>(null);
  const [pick, setPick] = useState('');

  /**
   * The stored settings in a build the write can start from: the entry's own (or where its map went,
   * by meaning); or, when the driver was reflashed with another build target, the light's own build.
   * planLightWrite then carries them over to the exact firmware the light runs.
   */
  const source = (e: DbLight, r: LightRead): { b: Build; s: Settings; fresh: string[] } | string => {
    const home = r.model === e.model ? entryHome(p.maps, e) : identify(p.maps, r).build;
    if (!home) return r.model === e.model ? `No release in the maps has model ${e.model}.`
      : `The light now runs model ${r.model} (stored as ${e.model}), which the editor can't place in a release. Read it with Read from light instead.`;
    const conv = entryIn(p.maps, e, home);
    if (!conv) return `The stored settings for ${lightLabel(e)} can't be read.`;
    return { b: home, s: conv.settings, fresh: Object.keys(conv.fresh).filter((k) => conv.fresh[k].kind === 'new') };
  };

  const go = async () => {
    setErr(''); setFound(null); setDone(null); setPending(null); setSynced(''); setBusy(true);
    try {
      const el = lightElement();
      const r = await el.read();
      const serial = lightSerial(r);
      if (!serial) {
        // no serial number (ISP light): the person says which stored light it is, then presses Write
        const choices = manualLights(p.db, r.model);
        if (!choices.length) { setErr('This light has no serial number (an ISP light) and the database has no lights without one. Use Read from light to add it.'); return; }
        const same = choices.filter((l) => l.model === r.model);
        setPick(same.length === 1 ? same[0].serial : '');
        setPending(r);
        return;
      }
      const e = findLight(p.db, serial);
      if (!e) { setErr(`This light (serial ${serial}, model ${r.model ?? '?'}) isn't in the database. Use Read from light to add it.`); return; }
      await writeFor(e, r, serial);
    } catch (e) {
      failed(e);
    } finally {
      setBusy(false);
    }
  };
  const failed = (e: unknown) => {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'cancelled' || code === 'no-adapter') setErr('');
    else setErr(((e as Error).message || String(e)) + (WRITE_HINTS[code] ? ' ' + WRITE_HINTS[code] : ''));
  };
  /** Write the stored settings of `e` to the light `r` (just read). `serial`: the widget refuses any other light. */
  const writeFor = async (e: DbLight, r: LightRead, serial: string | null) => {
    const el = lightElement();
    const src = source(e, r);
    if (typeof src === 'string') { setErr(src); return; }
    const pl = planLightWrite(p.maps, src.b, src.s, r);
    if (!pl.ok) { setErr(pl.reason); return; }
    // settings the light's release has that the stored release didn't: they stay as the light has them
    const later = pl.convertedFrom ? freshSettings(src.b, pl.build, toSemantic(src.b, src.s), []) : {};
    const fresh = [...src.fresh, ...Object.keys(later).filter((k) => later[k].kind === 'new')];
    setFound({ r, e, plan: pl, fresh: [...new Set(fresh)] });
    if (pl.problems.length) { setErr(`Not written: ${pl.problems.join('; ')}.`); return; }
    // the widget compares every byte and writes nothing when the light already has them;
    // and it refuses if another light was connected between the read and the write
    const res = await el.writeEeprom({ eeprom: pl.eeprom, madeFor: pl.madeFor, note: pl.note, version: 'strict', layoutMode: pl.layoutMode,
                                        ...(serial ? { require: { serial } } : {}) });
    setDone(res);
    // the light now holds these settings (written and verified, or already had them): store them for it,
    // in its release, so the entry matches the light. Nothing changes when it already does.
    if (entryElsewhere(e, pl.build) || diffFromEntry(p.maps, e, pl.build, pl.settings).length) {
      p.onStore(entryFor(pl.build, pl.settings, e.serial, e.nickname));
      setSynced(entryElsewhere(e, pl.build)
        ? `Database updated: ${lightLabel(e)} is now stored for ${relShort(pl.build.release)}${e.model !== pl.build.target.model ? ` (model ${pl.build.target.model})` : ''}, as written (was ${e.release}).`
        : `Database updated with the settings written to ${lightLabel(e)}.`);
    }
  };
  const writeChosen = async () => {
    const e = findLight(p.db, pick);
    if (!pending || !e) return;
    setErr(''); setBusy(true);
    try { await writeFor(e, pending, null); setPending(null); }
    catch (x) { failed(x); }
    finally { setBusy(false); }
  };

  const openInEditor = () => {
    if (!found) return;
    const { r, e, plan } = found;
    p.onOpen({ build: plan.build, settings: plan.settings, image: r.eeprom, recordLength: 32, serial: e.serial, extra: null,
      fileName: [r.model, r.name, buildText(r.build)].filter(Boolean).join('-') + '.eep.hex',
      blankLight: r.eeprom[plan.build.base - 1] !== 0xa5 || undefined,
      note: `Loaded from the database: ${lightLabel(e)}, stored on ${e.release}${plan.convertedFrom ? `, carried over to ${relShort(plan.build.release)}` : ''}. Write To Light to put these on it.` });
  };

  const f = found;
  const already = !!done && !done.bytes.length;
  return (
    <div class="page center">
      <div class="dialog wide">
        <h1>Update EEPROM from DB</h1>
        <p class="mobilenote">{PHONE ? 'On Android, use Chrome with a CH340-based UPDI adapter (USB ID 1A86:7523) on a USB OTG cable.' : 'Chrome for Android is supported.'}</p>
        <p class="dim">Connect the light, then press <b>Read and update</b>. The light is read, found in the database by its serial number
          (for a light without one, you choose which stored light it is), and its stored settings are carried over to the firmware it runs now. The widget lists every change and waits for you to press <b>write</b> in its panel.</p>
        <FirstUse />
        {!supported && <div class="banner">This browser has neither Web Serial nor WebUSB. Use Chrome or Edge (Firefox: UPDI only).</div>}
        <div ref={box} class="lightbox">{!ready && !loadErr && <span class="dim small">Loading the flasher widget…</span>}</div>
        {(loadErr || err) && <p class="error">{loadErr || err}</p>}
        {pending && (
          <div class="dbread">
            <div>This light ({pending.model} {pending.name ?? ''}, build {buildText(pending.build)}) has no serial number, so say which stored light it is.
              Its stored settings, calibration included, are written to it.</div>
            <div class="inline gap wrap">
              <select value={pick} aria-label="Which stored light this is" onChange={(e) => setPick((e.target as HTMLSelectElement).value)}>
                <option value="">choose a stored light…</option>
                {manualLights(p.db, pending.model).map((l) => (
                  <option key={l.serial} value={l.serial}>{lightLabel(l)}{l.model !== pending.model ? ` (model ${l.model})` : ''}</option>))}
              </select>
              <button class="btn primary" disabled={!pick || !adapter || busy} title={adapter ? undefined : NO_ADAPTER} onClick={writeChosen}>
                {busy ? 'Writing…' : pick ? `Write ${lightLabel(findLight(p.db, pick)!)}` : 'Write'}</button>
            </div>
          </div>
        )}
        {f && (
          <div class={'lightresult' + (done || already ? ' good' : '')}>
            <div><b>{lightLabel(f.e)}</b> · stored on {f.e.release} → light runs {relShort(f.plan.build.release)} ({f.r.model} · build {buildText(f.r.build)})</div>
            {already ? <div><b>The light already has these settings.</b> Nothing was written.</div>
              : <div>{f.plan.changes.length} setting{f.plan.changes.length === 1 ? '' : 's'} change{f.plan.changes.length === 1 ? 's' : ''}
                  {f.r.eeprom[f.plan.build.base - 1] !== 0xa5 ? ' (the light had no saved settings)' : ''}.</div>}
            {f.fresh.length > 0 && <div class="small">New in {relShort(f.plan.build.release)}, not in the stored settings (left as the light has them):{' '}
              {f.fresh.map((k) => metaFor(k).label).join(', ')}.</div>}
            {f.plan.lost.length > 0 && <div class="small">Couldn't be carried over: {f.plan.lost.join('; ')}.</div>}
            {done && done.bytes.length > 0 && <div><b>Written and verified.</b>
              <span class="small dim"> The light starts with the new settings once it is disconnected from the adapter.</span></div>}
          </div>
        )}
        {synced && (
          <div class="dbread small inline gap wrap">
            <span>{synced}</span>
            {p.dbDirty && <span class="inline gap"><span class="unsaved">Not saved to {p.dbName} yet</span>
              <button class="btn small primary" onClick={p.onSaveDb}>Save DB</button></span>}
          </div>
        )}
        <div class="actions">
          {f && <button class="btn" onClick={openInEditor} title="Open the stored settings in the editor instead, to look at them or change them first">Open in editor</button>}
          <button class="btn primary savegood" disabled={!ready || !adapter || busy} title={adapter ? undefined : NO_ADAPTER} onClick={go}>{busy ? 'Working…' : f ? 'Read and update again' : 'Read and update'}</button>
        </div>
        <div class="actions backrow"><button class="btn" onClick={p.onClose}>Back</button></div>
        <LightCredit />
      </div>
    </div>
  );
}

/** Put the shared widget element into a box while the component is shown. */
/**
 * Clears a dialog's error from an earlier attempt once the person starts over in the widget itself
 * (Connect after a lost connection, or a read from its own buttons): the old message is stale then.
 * Phases of the editor's own read/write (busy) don't count, so their errors stay until the next attempt.
 */
/** A firmware .hex to open is at most this much text: a 32 KB firmware in 16-byte records is about 90 KB. */
const MAX_FIRMWARE_TEXT = 1 << 20;

/** Flash firmware (2.2.9): a local .hex as firmware. The light starts on the firmware's defaults. */
function CustomFlash(p: { maps: MapFile; db: LightDb | null; onClose: () => void; onEdit: (r: LightRead, id: Identified, light?: LightOpen) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { ready, loadErr } = useLightWidget(box);
  const adapter = useAdapter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; text: string; size: number; versions: string[] } | null>(null);
  const [step, setStep] = useState<'idle' | 'reading' | 'flashing' | 'failed'>('idle');
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const [analyzed, setAnalyzed] = useState(false);
  const [flashedOk, setFlashedOk] = useState(false);
  const backup = useRef<{ url: string; name: string } | null>(null);
  const [kept, setKept] = useState<{ url: string; name: string } | null>(null);
  const supported = 'serial' in navigator || 'usb' in navigator;
  useClearOnReconnect(() => setErr(''), step === 'flashing' || step === 'reading');
  const editor = useLoadInEditor(p.maps, p.db, p.onEdit, setErr);

  useEffect(() => {
    // the backup the flasher takes before erasing, offered as a ZIP (set once the widget is defined, as in FirmwareUpdate)
    const el = lightElement();
    let live = true;
    loadWidget().then(() => {
      if (!live) return;
      el.keepBackup = async ({ zip, zipName }) => {
        backup.current = { url: URL.createObjectURL(new Blob([zip() as Uint8Array<ArrayBuffer>], { type: 'application/zip' })), name: zipName };
        return 'kept by Reforge';
      };
    }, () => { /* the widget's own error shows */ });
    return () => { live = false; el.keepBackup = null; };
  }, []);

  const open = async (f: File | undefined) => {
    setErr(''); setDone('');
    if (!f) return;
    if (f.size > MAX_FIRMWARE_TEXT) { setFile(null); setErr(`${f.name} is too big for a firmware .hex (${Math.round(f.size / 1024)} KB).`); return; }
    const text = await f.text();
    try {
      const img = parseHex(text);
      setFile({ name: f.name, text, size: img.bytes.length, versions: firmwareVersions(img.bytes) });
    } catch (e) {
      setFile(null);
      setErr(`${f.name} is not an Intel HEX file${e instanceof HexError ? `: ${e.message}` : ''}.`);
    }
  };
  const flashed = (r: FlashResult & { hexWarnings?: string[] }) => {
    setStep('idle'); setFlashedOk(true);
    back.done();
    setKept(backup.current);
    const what = r.model ? ` (model ${r.model}${r.build ? `, ${buildText(r.build)}` : ''})` : '';
    setDone(`Flashed ${file?.name ?? 'the firmware'}${what}${r.flashVerified ? ' and verified it' : ''}. `
      + 'The light starts on the firmware\'s default settings.'
      + (r.hexWarnings?.length ? ` Warnings you confirmed: ${r.hexWarnings.join(' ')}` : ''));
  };
  const failed = (e: unknown) => {
    const x = e as { code?: string; message?: string; detail?: { retry?: boolean } };
    setKept(backup.current);
    if (x.code === 'cancelled' || x.code === 'no-adapter') { setStep('idle'); return; }
    setErr((x.message || String(e)) + (x.detail?.retry ? '' : ' If the light stays dark, restore its backup ZIP on the flasher page.'));
    setStep(x.detail?.retry ? 'failed' : 'idle');
  };
  // Analyze and Backup: the widget reads the light (nothing is written) and shows what it found, with its save ZIP key
  const analyze = async () => {
    setErr(''); setDone(''); setAnalyzed(false); setFlashedOk(false); setKept(null); backup.current = null; setStep('reading');
    try {
      await freshRead();
      await lightElement().read();
      setAnalyzed(true);
      setKept(backup.current);
    } catch (e) {
      const x = e as { code?: string; message?: string };
      if (x.code !== 'cancelled' && x.code !== 'no-adapter') setErr(x.message || String(e));
    } finally { setStep('idle'); }
  };
  const flash = async () => {
    if (!file) return;
    setAnalyzed(false); setFlashedOk(false);
    setErr(''); setDone(''); setKept(null); backup.current = null; setStep('flashing');
    try { flashed(await lightElement().flash({ source: { hex: file.text }, hexMode: 'advise' })); } catch (e) { failed(e); }
  };
  const retry = async () => {
    const before = err;
    setErr(''); setStep('flashing');
    try { flashed(await lightElement().retry()); } catch (e) {
      const again = retryAgain(e, before);
      if (again !== null) { setErr(again); setStep('failed'); }           // cancelled, or failed again: still half-way
      else if ((e as { code?: string }).code === 'cancelled') dropped();  // cancelled by "start over"
      else failed(e);
    }
  };
  const dropped = () => {
    setStep('idle');
    setErr('The flash did not finish and is no longer retried. If the light stays dark, restore its backup ZIP on the flasher page.');
  };
  useOwnRetry(step, dropped);
  const back = useLeave(step, () => file?.name ?? 'the firmware', backup, p.onClose);

  const busy = step === 'flashing' || step === 'reading' || editor.loading;
  return (
    <div class="page center">
      <div class="dialog wide">
        <h1>Flash firmware</h1>
        <p class="dim">This feature can be used to flash a custom firmware based on a local hex file. The light's settings are
          not carried over: it starts on the new firmware's default settings.</p>
        <p class="danger"><b>WARNING!</b> Anything done with this feature is at your own risk!</p>
        <FirstUse />
        {!supported && <div class="banner">This browser has neither Web Serial nor WebUSB. Use Chrome or Edge.</div>}
        <div ref={box} class="lightbox">{!ready && !loadErr && <span class="dim small">Loading the flasher widget…</span>}</div>
        <div class="inline gap wrap fwactions">
          <button class="btn" disabled={busy} onClick={() => input.current?.click()}>Choose hex file…</button>
          {file
            ? <span class="small"><b class="mono">{file.name}</b>
                <span class="dim"> · {file.versions.length === 1 ? `version ${file.versions[0]}`
                  : file.versions.length ? `versions ${file.versions.join(', ')}` : 'no Anduril version string found'}</span></span>
            : <span class="dim small">No file chosen</span>}
        </div>
        {(loadErr || err) && <p class="error">{loadErr || err}</p>}
        {analyzed && <p class="small">The widget shows the light it read. Keep its backup with <b>save ZIP</b> in the widget{kept
          ? <>, or download the <a href={kept.url} download={kept.name}>Backup ZIP</a> here</> : ''}.</p>}
        {done && <p class="flashok">{done}</p>}
        {kept && !analyzed && <p class="small"><a href={kept.url} download={kept.name}>Backup ZIP</a> of the light, taken before it was erased.</p>}
        <div class="actions fwbtns">
          {step === 'failed'
            ? <button class="btn primary" onClick={retry}>Retry</button>
            : <button class="btn primary" disabled={!file || !ready || !adapter || busy} title={adapter ? undefined : NO_ADAPTER} onClick={flash}>{step === 'flashing' ? 'Flashing…' : 'Flash Firmware'}</button>}
          {/* .fwbtns is row-reverse: this sits to the left of Flash Firmware */}
          <button class="btn" disabled={!ready || !adapter || busy} title={adapter ? undefined : NO_ADAPTER} onClick={analyze}>{step === 'reading' ? 'Reading…' : 'Analyze and Backup'}</button>
        </div>
        <input ref={input} type="file" accept={acceptFor('.hex')} hidden
          onChange={(e) => { const el = e.target as HTMLInputElement; const f = el.files?.[0]; el.value = ''; void open(f); }} />
        <div class="actions backrow">
          <button class="btn" disabled={!flashedOk || !adapter || busy} onClick={editor.load}
            title={flashedOk && !adapter ? NO_ADAPTER : 'Read the light just flashed and open its settings in the editor'}>{editor.loading ? 'Reading…' : 'Load in Editor'}</button>
          <button class="btn" disabled={busy} onClick={back.leave}>Back</button>
          {back.question}
        </div>
        <LightCredit />
      </div>
    </div>
  );
}

function useClearOnReconnect(clear: () => void, busy: boolean) {
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const clearRef = useRef(clear);
  clearRef.current = clear;
  useEffect(() => {
    const el = lightElement() as unknown as EventTarget;
    const on = (e: Event) => {
      const ph = (e as CustomEvent<{ phase?: string }>).detail?.phase;
      if (!busyRef.current && (ph === 'connecting' || ph === 'reading')) clearRef.current();
    };
    el.addEventListener('state', on);
    return () => el.removeEventListener('state', on);
  }, []);
}

/**
 * Whether the widget has an adapter to work with. Every button that makes it do something waits for one, except the
 * Retry of a failed flash: reconnecting the adapter is part of that, and it must never be out of reach.
 */
function useAdapter(): boolean {
  const [on, setOn] = useState(() => !!lightEl?.adapterSelected);
  useEffect(() => {
    let live = true;
    const el = lightElement();
    const update = () => { if (live) setOn(!!el.adapterSelected); };
    el.addEventListener('adapter', update);
    loadWidget().then(update, () => { /* the widget's own error shows */ });
    return () => { live = false; el.removeEventListener('adapter', update); };
  }, []);
  return on;
}
const NO_ADAPTER = 'No adapter is selected: choose it in the widget panel first';

/**
 * Reforge's own Retry for a failed flash. While it's up (and while flashing, so the two never show together) the widget
 * leaves its retry key out. After Stop its key is there again, so a failed flash always has exactly one.
 * `dropped`: the widget let go of the failed flash ("start over"), so there is nothing left to retry.
 */
function useOwnRetry(step: string, dropped: () => void) {
  const own = step === 'flashing' || step === 'failed';
  const ref = useRef(dropped);
  ref.current = dropped;
  useEffect(() => {
    if (!own) return;
    const el = lightElement();
    el.setAttribute('host-retry', '');
    return () => el.removeAttribute('host-retry');
  }, [own]);
  useEffect(() => {
    if (step !== 'failed') return;
    const el = lightElement();
    let live = true;
    const check = () => {
      if (!live || el.state?.retry || el.state?.flashed) return;
      live = false;
      ref.current();
    };
    check();
    const unsub = (el as unknown as { session?: { subscribe?: (fn: () => void) => () => void } }).session?.subscribe?.(check);
    return () => { live = false; unsub?.(); };
  }, [step]);
}
/** The backup ZIP the widget took before a flash. */
interface BackupZip { url: string; name: string }
/**
 * Back on a screen that flashes. Leaving drops a failed flash and its backup, so it asks when the last flash failed and
 * hasn't gone through since (also after Stop); otherwise it just leaves. `name`: the light, or the file.
 */
function useLeave(step: string, name: () => string, backup: { current: BackupZip | null }, onClose: () => void) {
  const [failed, setFailed] = useState<{ name: string; zip: BackupZip | null } | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => { if (step === 'failed') setFailed({ name: name(), zip: backup.current }); }, [step]);
  return {
    /** The last flash went through. */
    done: () => setFailed(null),
    // (`flashed`: retried with the widget's own key after Stop, and done)
    leave: () => { if (failed && !lightElement().state?.flashed) setAsking(true); else onClose(); },
    question: asking && failed && (
      <Modal title="The last flash didn't finish" onClose={() => setAsking(false)}>
        <p>The flash of <b>{failed.name}</b> failed and hasn't been completed. If you go back now, it can no longer be retried here
          {failed.zip ? <>, and Reforge's copy of the light's backup ZIP is gone.</> : '.'}</p>
        {failed.zip && <p>Save the backup ZIP first: if the light stays dark, it can be restored on <FlasherLink />.</p>}
        <div class="actions">
          <button class="btn" onClick={() => setAsking(false)}>Stay here</button>
          <button class="btn" onClick={onClose}>{failed.zip ? 'Go back without saving' : 'Go back'}</button>
          {failed.zip && <button class="btn primary" onClick={() => { downloadUrl(failed.zip!.url, failed.zip!.name); onClose(); }}>Save ZIP and go back</button>}
        </div>
      </Modal>
    ),
  };
}
/** After a retry that didn't go through: the message to show when it can be tried again, null when it can't. */
function retryAgain(e: unknown, before: string): string | null {
  const x = e as { code?: string; message?: string };
  if (!lightElement().state?.retry) return null;
  return x.code === 'cancelled' || x.code === 'no-adapter' ? before : x.message || String(e);
}

function useLightWidget(box: { current: HTMLDivElement | null }) {
  const [ready, setReady] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  useEffect(() => {
    let live = true;
    const el = lightElement();
    loadWidget().then(() => {
      if (!live) return;
      box.current?.appendChild(el);
      setReady(true);
      el.preload?.();
    }).catch(() => live && setLoadErr('Could not load the flasher widget.'));
    return () => {
      live = false;
      document.getElementById('light-holder')?.appendChild(el);
    };
  }, []);
  return { ready, loadErr };
}

const LightCredit = () => (
  <p class="dim small lightcredit">Reading and writing the light's EEPROM is provided by zeroflow's{' '}
    <a href="https://github.com/zeroflow/anduril-webflasher" target="_blank" rel="noopener noreferrer">anduril-webflasher</a>{' '}
    widget (MIT licence), built into this editor.<br />
    This editor only shows and edits the settings it returns.</p>
);

const WRITE_HINTS: Record<string, string> = {
  'unknown-build': 'Use the avrdude command in Save… to write it instead.',
  mismatch: 'The light runs a different build than this file was made for. Switch to the light\'s release first (Read from light shows which one), or use avrdude.',
  'light-changed': 'The light\'s settings changed after it was read. Nothing was written; press Write again.',
};

function WriteLight(p: { maps: MapFile; doc: Doc; onClose: () => void; onWritten?: () => void;
  db: LightDb | null; onStore: (e: DbLight) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { ready, loadErr } = useLightWidget(box);
  const adapter = useAdapter();
  const b = p.doc.build;
  const probs = validate(b, p.doc.settings);
  const marker = markerOk(p.doc);
  const bad = !marker || probs.length > 0;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<EepromWriteResult | null>(null);
  const [plan, setPlan] = useState<Extract<LightWritePlan, { ok: true }> | null>(null);
  const [report, setReport] = useState('');
  useClearOnReconnect(() => { setErr(''); setReport(''); }, busy);
  const supported = 'serial' in navigator || 'usb' in navigator;
  // a document linked to a stored light without a serial (ISP): the person says whether it is the light connected
  const manualDoc = isManual(p.doc.serial);
  const docEntry = findLight(p.db, p.doc.serial);
  const [ispSame, setIspSame] = useState(true);
  // write the document's calibration even to a light it didn't come from (to reset that light's own); off by default
  const [writeCal, setWriteCal] = useState(false);
  // the calibration settings that replaced the light's own on the last write
  const [calReplaced, setCalReplaced] = useState<string[]>([]);
  // the light written to, for Store in DB / Add to DB afterwards: its serial, or the stored light it was confirmed to be
  const [target, setTarget] = useState<{ id: string | null; model: string } | null>(null);
  const [stored, setStored] = useState('');
  const [addNick, setAddNick] = useState('');

  const write = async () => {
    setErr(''); setReport(''); setDone(null); setPlan(null); setTarget(null); setStored(''); setBusy(true);
    try {
      const el = lightElement();
      // the image is made for the firmware the light runs, so read it first (reused by the write)
      const r = await el.read();
      const serial = lightSerial(r);
      const same = serial ? !!p.doc.serial && serial === p.doc.serial.toUpperCase() : manualDoc && ispSame;
      setTarget({ id: serial ?? (same ? p.doc.serial! : null), model: r.model ?? b.target.model });
      // settings read from (or stored for) another light: this light keeps its own voltage and thermal calibration
      const other = !!p.doc.serial && !same;
      const cr = customRange(p.doc);
      const custom = cr && { ...cr, bytes: docImage(p.doc) };
      let pl = planLightWrite(p.maps, b, p.doc.settings, r, { keep: other ? CALIBRATION : [], custom });
      // asked to write the calibration anyway: the settings it would have kept are replaced instead
      const replaced = other && writeCal && pl.ok ? pl.kept : [];
      if (replaced.length) pl = planLightWrite(p.maps, b, p.doc.settings, r, { custom });
      setCalReplaced(replaced);
      if (!pl.ok) { setErr(pl.reason); setReport(pl.report ?? ''); return; }
      setPlan(pl);
      if (pl.problems.length) { setErr(`Not written: ${pl.problems.join('; ')}.`); return; }
      const res = await el.writeEeprom({ eeprom: pl.eeprom, madeFor: pl.madeFor, note: pl.note,
                                          version: 'strict', layoutMode: pl.layoutMode });
      setDone(res);
      if (res.bytes.length) p.onWritten?.();
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (code === 'cancelled' || code === 'no-adapter') setErr('');
      else setErr(((e as Error).message || String(e)) + (WRITE_HINTS[code] ? ' ' + WRITE_HINTS[code] : ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={p.onClose} title="Write to light">
      <p class="mobilenote">{PHONE ? 'On Android, use Chrome with a CH340-based UPDI adapter (USB ID 1A86:7523) on a USB OTG cable.' : 'Chrome for Android is supported.'}</p>
      <p class="dim">Writes these settings ({b.target.model} {b.target.name} · {relLabel(b.release)}) to the connected light.
        The flasher widget reads the light first and keeps a backup. The editor then makes the image for the exact firmware
        the light runs (carrying the settings over by meaning if it runs another release), the widget lists every change
        and waits for you to press <b>write</b> in its panel. Afterwards it reads the settings back to verify them.</p>
        <FirstUse interfaces />
      {!supported && <div class="banner">This browser has neither Web Serial nor WebUSB. Use Chrome or Edge (Firefox: UPDI only).</div>}
      {manualDoc && (
        <label class="inline gap small longcheck ispsame"><input type="checkbox" checked={ispSame} onChange={(e) => setIspSame((e.target as HTMLInputElement).checked)} />
          <span>The connected light is <b>{docEntry ? lightLabel(docEntry) : 'the stored light these settings belong to'}</b> (it has no serial number to check):
            write its voltage and thermal calibration too. Untick for another light, which then keeps its own.</span></label>
      )}
      {p.doc.serial && (
        <label class="inline gap small longcheck ispsame"><input type="checkbox" checked={writeCal} onChange={(e) => setWriteCal((e.target as HTMLInputElement).checked)} />
          <span>Also write voltage and thermal calibration (replaces this light's own){manualDoc ? ', also when it is another light' : ''}.
            Normally a light these settings didn't come from keeps its own.</span></label>
      )}
      <ul class="checks">
        <li class={marker ? 'ok' : 'bad'}>{marker ? '✓' : '✗'} Marker byte is 0xA5{marker ? '' : ` (it is 0x${(p.doc.marker ?? 0).toString(16).toUpperCase().padStart(2, '0')}: the light would ignore these settings; fix it on the Hex Editor tab)`}</li>
        <li class={probs.length ? 'bad' : 'ok'}>{probs.length ? `✗ ${probs.length} value${probs.length === 1 ? '' : 's'} out of range: ${probs.map((x) => metaFor(x.key).label).join(', ')}` : '✓ All values in range'}</li>
        {(() => { const cr = customRange(p.doc); return cr && (
          <li class="warn">! Custom length: {cr.to - cr.from} byte{cr.to - cr.from === 1 ? '' : 's'} past the map (0x{cr.from.toString(16).toUpperCase()}–0x{(cr.to - 1).toString(16).toUpperCase()}) are written as they are, without checks</li>); })()}
      </ul>
      {bad && <div class="banner">Some checks failed. The flasher widget refuses images like this, so fix them first.</div>}
      <div ref={box} class="lightbox">{!ready && !loadErr && <span class="dim small">Loading the flasher widget…</span>}</div>
      {(loadErr || err) && <p class="error">{loadErr || err}
        {report && <> <a href={report} target="_blank" rel="noopener noreferrer">Report this build</a> so the editor can learn it.</>}</p>}
      {plan && (plan.convertedFrom || plan.layoutMode === 'advise' || plan.kept.length > 0 || calReplaced.length > 0 || plan.custom) && (
        <div class="banner">
          {plan.custom?.dropped && <>The custom-length bytes were not written: the light runs another release, where those bytes would mean something else.<br /></>}
          {plan.custom && !plan.custom.dropped && <>{plan.custom.changed
            ? `${plan.custom.changed} of the custom-length bytes differ from the light's; the flasher lists them for you to confirm.`
            : 'The custom-length bytes are the same as on the light.'}<br /></>}
          {plan.kept.length > 0 && <>These settings didn't come from this light, so it keeps its own {plan.kept.map((k) => metaFor(k).label.toLowerCase()).join(' and ')}.<br /></>}
          {calReplaced.length > 0 && <>As asked, this light's own {calReplaced.map((k) => metaFor(k).label.toLowerCase()).join(' and ')}
            {calReplaced.length === 1 ? ' was' : ' were'} replaced with the values from these settings.<br /></>}
          {plan.convertedFrom && <>The light runs {relLabel(plan.build.release)}, so the settings were carried over from {relLabel(plan.convertedFrom.release)} by meaning
            {plan.lost.length ? `; ${plan.lost.length} could not be carried over as they were and stay as the light has them unless noted: ${plan.lost.join('; ')}` : ''}.<br /></>}
          {plan.layoutMode === 'advise' && !plan.custom?.changed && <>The flasher doesn't know this firmware's settings ({plan.madeFor.model} {buildText(plan.madeFor.build)}), so it writes
            the bytes the editor made with its {relLabel(plan.build.release)} map and asks you to confirm them. The editor checked the marker and every value.</>}
        </div>
      )}
      {done && (() => {
        const list = done.layoutChecked ? done.changes : plan?.changes ?? [];
        return (
          <div class="lightresult good">
            <div><b>{!done.bytes.length ? 'Nothing to write: the light already has these settings'
              : `Written and verified: ${list.length} setting${list.length === 1 ? '' : 's'} changed`}</b></div>
            {done.bytes.length > 0 && list.slice(0, 40).map((c, i) => <div key={i} class="small">{c.label}: {c.from} → {c.to}</div>)}
            {done.layoutWarnings.map((w, i) => <div key={'w' + i} class="small dim">{w}</div>)}
            {done.bytes.length > 0 && <div class="small dim">The light starts with the new settings once it is disconnected from the adapter.</div>}
          </div>
        );
      })()}
      {done && plan && target && (() => {
        // keep the database in step with what is now on the light
        const entry = findLight(p.db, target.id);
        if (stored) return <div class="dbread small"><span>{stored}</span></div>;
        if (entry) {
          const diff = diffFromEntry(p.maps, entry, plan.build, plan.settings);
          const elsewhere = entryElsewhere(entry, plan.build);
          if (!diff.length && !elsewhere) return <div class="dbread small"><span class="dim">The database already has these settings for {lightLabel(entry)}.</span></div>;
          return (
            <div class="dbread small inline gap wrap">
              <span>This light is in the database as <b>{lightLabel(entry)}</b>, {diff.length
                ? `with ${diff.length} setting${diff.length === 1 ? '' : 's'} different from what's on it now`
                : `stored for ${entry.release}; it now runs ${relShort(plan.build.release)}`}.</span>
              <button class="btn small primary" onClick={() => {
                p.onStore(entryFor(plan.build, plan.settings, entry.serial, entry.nickname));
                setStored(`Stored in the database for ${lightLabel(entry)}. Save DB to keep it in the file.`);
              }}>Store in DB</button>
            </div>
          );
        }
        const name = addNick.trim() || (target.id ? '' : nextManualName(p.db, plan.build.target.model, plan.build.target.name));
        return (
          <div class="dbread small inline gap wrap">
            <span>{target.id ? 'This light isn\'t in the database.' : 'This light has no serial number and isn\'t linked to a stored light.'}</span>
            <input type="text" value={addNick} onInput={(e) => setAddNick((e.target as HTMLInputElement).value)} aria-label="Nickname"
              placeholder={target.id ? 'nickname (optional)' : nextManualName(p.db, plan.build.target.model, plan.build.target.name)} />
            <button class="btn small" onClick={() => {
              const e = entryFor(plan.build, plan.settings, target.id ?? newManualId(), name);
              p.onStore(e);
              setStored(`Added to the database as ${lightLabel(e)}. Save DB to keep it in the file.`);
            }}>{target.id ? 'Add to DB' : 'Add to DB as a new light'}</button>
          </div>
        );
      })()}
      <div class="actions">
        <button class={'btn primary ' + (bad ? 'savebad' : 'savegood')} disabled={!ready || !adapter || busy} onClick={write}
          title={!adapter ? NO_ADAPTER : bad ? 'Some checks failed: the flasher widget will refuse this image' : 'All checks passed'}>
          {busy ? 'Writing…' : done ? 'Write again' : 'Write to light'}</button>
      </div>
      <div class="actions backrow"><button class="btn" onClick={p.onClose}>Close</button></div>
      <LightCredit />
    </Modal>
  );
}

function PickBuild(p: { maps: MapFile; img: Uint8Array; fileName: string; preset?: PickSel; fromLight?: boolean; old?: boolean;
  onCancel: () => void; onOpen: (b: Build, upgradeTo: string | null, exactFit: boolean, sel: PickSel) => void }) {
  const cands = useMemo(() => candidatesFor(p.maps, p.img, (b, s) => countInvalid(b, s)), [p.img]);
  const good = cands.filter((c) => c.exact && c.invalid === 0);
  // a release date in the file name, e.g. 250707 / 2025-07-07 / 070725
  const hinted = p.maps.releases.find((r) => {
    const [y, m, d] = r.date.split('-');
    const n = p.fileName.replace(/[-_.]/g, '');
    return n.includes(y + m + d) || n.includes(y.slice(2) + m + d) || n.includes(m + d + y.slice(2));
  });

  // step 1: every light that exists in any release; the ones the file fits first
  const lights = useMemo(() => {
    const all = new Map<string, Target>();
    for (const r of p.maps.releases) for (const t of r.targets) if (!all.has(t.model)) all.set(t.model, t);
    const fitRefs = new Map<string, string[]>();
    for (const c of good) fitRefs.set(c.target.model, [...(fitRefs.get(c.target.model) ?? []), c.release.ref]);
    return { all: [...all.values()].sort((a, b) => a.model.localeCompare(b.model)), fitRefs };
  }, [good]);
  const [showAll, setShowAll] = useState(!good.length);
  let usedBytes = p.img.length;
  while (usedBytes > 0 && p.img[usedBytes - 1] === 0xff) usedBytes--;
  usedBytes = Math.max(0, usedBytes - 1);
  // when nothing fits exactly: same-size layouts first, then fewest bad values, newest release
  const near = useMemo(() => {
    if (good.length) return [];
    const seen = new Set<string>();
    return [...cands].sort((a, b) => Math.abs(a.sizeDiff) - Math.abs(b.sizeDiff) || a.invalid - b.invalid ||
      b.release.date.localeCompare(a.release.date))
      .filter((c) => { const k = c.layoutKey + c.target.model; if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 8);
  }, [cands]);
  const fitting = lights.all.filter((t) => lights.fitRefs.has(t.model));
  const listed = showAll ? [...fitting, ...lights.all.filter((x) => !lights.fitRefs.has(x.model))] : fitting;
  const [model, setModel] = useState<string | null>(null);

  // step 2: the release that wrote the file, for that light
  const groups = useMemo(() => model ? compatGroups(p.maps, model, meaningSignature, (gb) =>
    good.some((c) => c.target.model === model && c.release.ref === gb.release.ref)) : [], [model, good]);
  const fitGroups = groups.filter((g) => g.fits);
  // a file that fits no release for this light starts as "Unknown": it is then
  // read straight into the release chosen in step 3
  const UNKNOWN = '__unknown__';
  const modelFits = (m: string | null) => !!m && (lights.fitRefs.get(m) ?? []).length > 0;
  const releasesFor = (m: string | null) => p.maps.releases.filter((r) => r.targets.some((x) => x.model === m));
  const newestFor = (m: string | null) => (releasesFor(m).find((r) => !r.unreleased && !r.unofficial) ?? releasesFor(m)[0])?.ref ?? '';
  const pickDefault = (m: string | null) => {
    if (!m) return null;
    const refs = lights.fitRefs.get(m) ?? [];
    if (!refs.length) return UNKNOWN;
    if (hinted && refs.includes(hinted.ref)) return hinted.ref;
    // the same bytes fit an official release and a fork: start with the official one
    const isFork = (r: string) => !!p.maps.releases.find((x) => x.ref === r)?.unofficial;
    return refs.find((r) => !isFork(r)) ?? refs[0];
  };
  const [ref, setRef] = useState<string | null>(null);
  const [into, setInto] = useState('');
  const chooseLight = (m: string) => { setModel(m); setRef(pickDefault(m)); setTarget(''); setInto(newestFor(m)); };
  const unknown = ref === UNKNOWN;
  const rel = unknown ? p.maps.releases.find((r) => r.ref === into) : ref ? p.maps.releases.find((r) => r.ref === ref) : undefined;
  const t = rel?.targets.find((x) => x.model === model);
  const b = rel && t ? makeBuild(p.maps, rel, t) : null;
  const probs = b ? validate(b, decodeConfig(b, configFromImage(b, p.img))) : [];
  const wl = b ? readWearLevel(b, p.img) : null;
  const mine = unknown ? undefined : groups.find((g) => g.releases.some((r) => r.ref === ref));
  const otherFits = fitGroups.filter((g) => g !== mine);

  // step 3 (optional): move the settings to another release after opening
  const [target, setTarget] = useState('');
  // reopening a recent file: start with what was picked last time, if it still applies
  useLayoutEffect(() => {
    const ps = p.preset;
    if (!ps || !lights.all.some((x) => x.model === ps.model)) return;
    const rels = releasesFor(ps.model).map((r) => r.ref);
    const okRef = ps.ref === UNKNOWN ? !modelFits(ps.model) : rels.includes(ps.ref);
    if (!lights.fitRefs.has(ps.model)) setShowAll(true);
    setModel(ps.model);
    setRef(okRef ? ps.ref : pickDefault(ps.model));
    setInto(rels.includes(ps.into) ? ps.into : newestFor(ps.model));
    setTarget(okRef && rels.includes(ps.target) ? ps.target : '');
  }, []);
  const newer = b ? p.maps.releases.filter((r) => r.targets.some((x) => x.model === b.target.model)
    && !mine?.releases.includes(r)) : [];
  const lightName = (m: string) => lights.all.find((x) => x.model === m)?.name ?? m;

  return (
    <div class="page center">
      <div class="dialog wide">
        <h1>Open {p.fileName}</h1>
        <p class="dim">The EEPROM doesn't store which light or release wrote it. Pick the light, check the release it came from,
          and optionally move the settings to another release.</p>

        <div class="inline between">
          <span class="sub">1. Light</span>
          <label class="check small"><input type="checkbox" checked={showAll}
            onChange={(e) => setShowAll((e.target as HTMLInputElement).checked)} />Show all lights</label>
        </div>
        {!good.length && (
          <div class="lossbox">
            <b>No release layout fits this file exactly.</b> {p.old
              ? 'The light\'s firmware is older than the oldest release Reforge knows, and kept its settings in another layout.'
              : 'It was probably written by a custom or unofficial build.'}
            {' '}The file uses {usedBytes} bytes of settings after the marker.
            {/* only where Automatic Firmware Update does offer it: it skips a light whose model Reforge doesn't know (no preset) */}
            {p.fromLight && p.preset && <div class="small" style={{ marginTop: '6px' }}>To bring this light to the newest firmware anyway,
              {' '}<b>Automatic Firmware Update</b> can flash it with the new firmware's default settings (its current settings
              {' '}are not carried over).{!p.old && ' You can still open them here first, with the build you choose.'}</div>}
            {near.length > 0 && <>
              <div class="small" style={{ margin: '8px 0 4px' }}>Closest builds (fewest values out of range):</div>
              <div class="stack" style={{ gap: '4px' }}>
                {near.map((c) => (
                  <button key={c.release.ref + c.target.model} class="nearrow"
                    onClick={() => { setShowAll(true); setModel(c.target.model); setRef(c.release.ref); setTarget(''); setInto(newestFor(c.target.model)); }}>
                    <span class="mono">{c.target.model}</span> {c.target.name} · {relShort(c.release)}
                    <span class="dim"> · {c.invalid ? `${c.invalid} out of range` : 'all values in range'}
                      {c.sizeDiff ? ` · layout ${Math.abs(c.sizeDiff)} byte${Math.abs(c.sizeDiff) === 1 ? '' : 's'} ${c.sizeDiff > 0 ? 'longer' : 'shorter'}` : ' · same size'}</span>
                  </button>
                ))}
              </div>
              <div class="small" style={{ marginTop: '6px' }}>Same size with all values in range is usually a safe guess. Check every tab before saving.</div>
            </>}
          </div>
        )}
        <LightList targets={listed} value={model} onChange={chooseLight}
          note={(x) => {
            const r = lights.fitRefs.get(x.model);
            return r ? `fits ${r.length} release${r.length > 1 ? 's' : ''}` : "doesn't fit";
          }} />

        {model && (
          <>
            <label class="stack">
              <span class="sub">2. Release that wrote this file</span>
              <select value={ref ?? ''} onChange={(e) => { setRef((e.target as HTMLSelectElement).value); setTarget(''); }}>
                {!modelFits(model) && <option value={UNKNOWN}>Unknown (doesn't match any release)</option>}
                {releasesFor(model).map((r) => (
                  <option key={r.ref} value={r.ref}>{relLabel(r)}{(lights.fitRefs.get(model) ?? []).includes(r.ref) ? ' · fits' : ''}</option>
                ))}
              </select>
            </label>
            {b && mine && (
              <div class="compat">
                {mine.fits
                  ? <Check ok>Compatible with <b>{describeReleases(mine.releases, p.maps.releases)}</b> for {model} {lightName(model)}: same layout and meanings.</Check>
                  : <Check>This file doesn't fit {relLabel(rel!)} for {model}.</Check>}
                {otherFits.map((g) => (
                  <div key={g.build.release.ref} class="compatrow">
                    <Check warn>{mine.fits ? 'Also fits' : 'Fits'} <b>{describeReleases(g.releases, p.maps.releases)}</b>
                      {mine.fits ? (() => { const d = meaningDiff(mine.build, g.build);
                        if (!d.length) return <>, with the same layout and meanings.</>;
                        return <>, but the {d.join(' and ')} {d.length > 1 ? 'differ' : 'differs'} there, so the same bytes mean something else. Check the version on the light with 15C.</>; })() : '.'}</Check>
                    <button class="btn small" onClick={() => setRef(g.releases[0].ref)}>Use {relShort(g.releases[0])}</button>
                  </div>
                ))}
                {!mine.fits && !otherFits.length && <span class="dim small">No release fits this file for this light. Try another light, or check the values carefully.</span>}
              </div>
            )}
            {unknown && (
              <label class="stack">
                <span class="sub">3. Release to load the settings into</span>
                <select value={into} onChange={(e) => setInto((e.target as HTMLSelectElement).value)}>
                  {releasesFor(model).map((r) => <option key={r.ref} value={r.ref}>{relLabel(r)}</option>)}
                </select>
              </label>
            )}
            {b && !mine?.fits && (() => {
              const missing = b.fields.filter((f) => f.offset + f.size > usedBytes).length;
              const extraN = usedBytes - b.configSize;
              return (
                <div class="lossbox" style={{ background: '#FFF7ED', color: '#7C2D12' }}>
                  <b>{unknown ? <>Unknown origin: loading into {b.target.model} {b.target.name} · {relLabel(rel!)}:</>
                    : <>Opening as {b.target.model} {b.target.name} · {relLabel(rel!)} anyway:</>}</b>
                  <ul>
                    <li>Settings are read from the file using this build's layout.</li>
                    {missing > 0 && <li>{missing} setting{missing === 1 ? '' : 's'} past the end of the file will use the default from the newest release with this light, marked in blue.</li>}
                    {extraN > 0 && <li>The file has {extraN} more byte{extraN === 1 ? '' : 's'} than this layout. {extraN === 1 ? 'It is' : 'They are'} kept unchanged at the end and flagged.</li>}
                    <li>Check every tab before saving.</li>
                  </ul>
                </div>
              );
            })()}
            {b && (
              <p class={'summary' + (probs.length ? ' warn' : '')}>
                {probs.length ? `${probs.length} value(s) look wrong for this build: ` +
                  probs.slice(0, 4).map((x) => metaFor(x.key).label).join(', ') : 'All values are in range for this build.'}
                {wl !== null ? ` Memorized level ${wl}.` : ''}
              </p>
            )}
            {b && !unknown && newer.length > 0 && (
              <label class="stack">
                <span class="sub">3. Move the settings to another release <span class="dim">(optional, e.g. after a firmware upgrade)</span></span>
                <select value={target} onChange={(e) => setTarget((e.target as HTMLSelectElement).value)}>
                  <option value="">{rel!.unofficial ? `Stay on ${relShort(rel!)}`
                    : `No, keep ${mine && mine.releases.length > 1 ? 'this release group' : relLabel(rel!)}`}</option>
                  {newer.map((r) => <option key={r.ref} value={r.ref}>{relLabel(r)}</option>)}
                </select>
                {target && <span class="dim small">Opens the file, then shows what changes in {target} before applying. New settings are marked for review.</span>}
              </label>
            )}
          </>
        )}
        <div class="actions">
          <button class="btn" onClick={p.onCancel}>Cancel</button>
          <button class="btn primary" disabled={!b} onClick={() => b && p.onOpen(b, unknown ? null : target || null, !!mine?.fits,
            { model: model!, ref: ref!, into, target: unknown ? '' : target })}>
            {unknown ? `Open into ${into.startsWith('trunk') ? 'trunk' : into}`
              : target ? `Open and move to ${target.startsWith('trunk') ? 'trunk' : target}` : 'Open'}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- editor ----------

type Tab = TabId | 'raw';
type LoadedPreset = { file: PresetFile; name: string };

/** Ask for a preset file: the browser's own picker where there is one, else the hidden file input. */
async function askPresetFile(input: HTMLInputElement | null, read: (name: string, text: string, h?: RememberedFile) => void) {
  const w = window as unknown as { showOpenFilePicker?: (o: unknown) => Promise<RememberedFile[]> };
  if (!w.showOpenFilePicker || PHONE) return input?.click();
  try {
    const [h] = await w.showOpenFilePicker({ id: 'anduril-preset', excludeAcceptAllOption: false,
      types: [{ description: `Anduril preset (*${PRESET_EXT})`, accept: { 'application/json': [PRESET_EXT] } }] });
    const f = await h.getFile();
    read(f.name, await f.text(), h);
  } catch (e) {
    if ((e as Error).name !== 'AbortError') input?.click();
  }
}
/** The hidden input askPresetFile falls back to. */
function PresetInput(p: { input: { current: HTMLInputElement | null }; read: (name: string, text: string) => void }) {
  return (
    <input ref={p.input} type="file" accept={acceptFor(PRESET_EXT)} hidden
      onChange={async (e) => {
        const el = e.target as HTMLInputElement;
        const f = el.files?.[0];
        el.value = '';
        if (f) p.read(ownName(f.name), await f.text());
      }} />
  );
}

function Editor(p: { maps: MapFile; doc: Doc; setDoc: (d: Doc) => void; onHome: () => void;
  preset: LoadedPreset | null; setPreset: (x: LoadedPreset) => void;
  switchTo?: string | null; onSwitchShown?: () => void;
  db: DbState | null; dbMsg: string; onUpdateDb: (e: DbLight) => void; onSaveDb: () => void }) {
  const { doc } = p;
  const b = doc.build;
  const entry = findLight(p.db?.data, doc.serial);
  const [addNick, setAddNick] = useState('');
  // a document not from a light (New from release, a file): kept in the database under a tag, as a configuration
  const [tag, setTag] = useState('');
  const storeTagged = () => {
    const t = tag.trim();
    if (!t || !p.db) return;
    const e = entryFor(b, doc.settings, newConfigId(), t);
    p.onUpdateDb(e);
    p.setDoc({ ...doc, serial: e.serial });     // linked from now on: Update DB and Load from DB work as for a light
    setTag('');
  };
  const dbDiff = useMemo(() => entry ? diffFromEntry(p.maps, entry, b, doc.settings) : [], [entry, b, doc.settings]);
  // stored for another release (e.g. after switching to the one the light will be updated to): Update DB stores it for this one
  const dbElsewhere = !!entry && entryElsewhere(entry, b);
  const loadFromDb = () => {
    const conv = entry && entryIn(p.maps, entry, b);
    if (!conv) return;
    p.setDoc({ ...doc, settings: conv.settings, fresh: { ...conv.fresh }, marker: undefined });
  };
  const [tab, setTab] = useState<Tab>('ramp');
  const [uiCmds, setUiCmds] = useState(uiCommandsOn);   // the hover popups with the light's button commands
  const [dialog, setDialog] = useState<'' | 'export' | 'switch' | 'presetSave' | 'write'>(p.switchTo ? 'switch' : '');
  const { preset } = p;
  const [applying, setApplying] = useState<'' | 'load' | 'again'>('');
  const presetInput = useRef<HTMLInputElement>(null);
  const readPreset = (name: string, text: string) => {
    try { p.setPreset({ file: parsePreset(text), name }); setApplying('load'); }
    catch (e) { alert(`${name}: ${(e as Error).message}`); }
  };
  const openPreset = () => askPresetFile(presetInput.current, readPreset);
  const [switchRef] = useState(p.switchTo ?? null);
  useEffect(() => { if (p.switchTo) p.onSwitchShown?.(); }, []);
  const def = useMemo(() => defaultSettings(b), [b]);
  const changed = changedKeys(doc);
  const memOff = b.byKey.has('manual_memory') && doc.settings.manual_memory === 0;
  const tabsHere = TABS.filter((t) => b.fields.some((f) => metaFor(f.key).tab === t.id));
  const cur = tabsHere.some((t) => t.id === tab) || tab === 'raw' ? tab : tabsHere[0]?.id ?? 'raw';
  const fresh = doc.fresh ?? {};
  const set = (k: string, v: Value) => {
    const f = { ...fresh };
    delete f[k];
    p.setDoc({ ...doc, settings: { ...doc.settings, [k]: v }, fresh: f });
  };
  const review = (k: string) => { const f = { ...fresh }; delete f[k]; p.setDoc({ ...doc, fresh: f }); };
  const freshKeys = Object.keys(fresh).filter((k) => b.byKey.has(k));
  const toReview = freshKeys.filter((k) => fresh[k].kind !== 'options');
  const problems = validate(b, doc.settings);

  return (
    <div class="page">
      <header class="top two">
        <div class="hdrgrid">
        <div class="toprow hleft">
          <button class="brand homebtn" onClick={p.onHome} title="Back to the start screen">Kotarak's Anduril Config Reforge</button>
          <button class="btn buildbtn" onClick={() => setDialog('switch')} title="Change light or release">
            {b.target.name} - {b.release.unofficial ? relLabel(b.release) : b.release.unreleased ? `trunk ${b.release.commit} · ${b.release.date}` : b.release.ref}
          </button>
          {b.release.unreleased && <span class="pill warnpill">Unreleased</span>}
          {b.release.unofficial && <span class="pill warnpill">Unofficial</span>}
        </div>
          <div class="hdractions">
          <button class="btn hreset" onClick={() => { if (confirm('Reset every setting to this build\'s defaults?')) p.setDoc({ ...doc, settings: def, fresh: {} }); }} title="Reset every setting to this build's defaults">Reset All</button>
          <button class={'btn primary hwrite' + (!markerOk(doc) || problems.length ? ' savebad' : '')} onClick={() => setDialog('write')}
            title={!markerOk(doc) || problems.length ? 'Some checks failed (marker or values out of range): the light will refuse this image'
              : 'Write these settings to a light over UPDI or USBasp'}>Write To Light</button>
          <button class="btn primary hsave" onClick={() => setDialog('export')}
            title="Save these settings as an EEPROM .hex, a .bin or a settings profile (.json)">Save…</button>
          <span class={'presetbox' + (preset ? '' : ' none')} title={preset?.name}>
            {preset ? preset.name.replace(/\.prst$/i, '') : 'No Preset Loaded'}</span>
          <button class="btn applybtn" disabled={!preset} onClick={() => setApplying('again')}
            title={preset ? `Apply ${preset.name} to this file again` : 'Load a preset first'}>Apply Preset</button>
          <button class="btn" onClick={openPreset}
            title="Load a preset file and apply it to this file">Load Preset</button>
          <button class="btn" onClick={() => setDialog('presetSave')}
            title="Save some of these settings as a preset you can apply to any light">Save Preset</button>
          </div>
          <PresetInput input={presetInput} read={readPreset} />
        <div class="toprow second">
          <span class="modeltag">Model: <b class="mono">{b.target.model}</b></span>
          <label class="fnamewrap"><span class="sub dim">EEPROM File</span>
            <input class="fname" value={doc.fileName} aria-label="EEPROM file name" title={doc.fileName}
              style={{ '--fn': Math.max(doc.fileName.length, 12) } as Record<string, number>}
              onInput={(e) => p.setDoc({ ...doc, fileName: (e.target as HTMLInputElement).value })} /></label>
          {toReview.length > 0 && (
            <button class="pill newpill" onClick={() => setTab(metaFor(toReview[0]).tab)}
              title="Settings that didn't get a value from the file or preset">{toReview.length} new to review</button>
          )}
          {problems.length > 0 && <span class="pill errpill" title={problems.map((x) => metaFor(x.key).label).join(', ')}>{problems.length} out of range</span>}
          {doc.extra && <span class="pill warnpill">{doc.extra.to - doc.extra.from + 1} extra byte{doc.extra.to === doc.extra.from ? '' : 's'} kept</span>}
        </div>
        </div>
      </header>
      {(p.db || doc.serial) && (
        <div class="dbstrip">
          <span class="small">
            <b>Database</b> {p.db ? <><span class="mono">{p.db.name}</span>{p.db.dirty && <span class="unsaved"> · unsaved</span>}</>
              : <span class="dim">none open</span>}
            {' · '}{!doc.serial ? <span class="dim">this file wasn't read from a light</span>
              : !entry ? <span class="dim">{isConfig(doc.serial) ? 'this configuration' : `this light (${isManual(doc.serial) ? 'no serial' : `serial ${doc.serial}`})`} isn't in the database</span>
              : <>{lightLabel(entry)}: {dbDiff.length
                  ? <span class="diffnote">differs from the database in {dbDiff.length} setting{dbDiff.length === 1 ? '' : 's'}</span>
                  : <span class="dim">matches the database</span>}
                {dbElsewhere && <span class="diffnote"> · stored for {entry.release}{entry.model !== b.target.model ? ` (model ${entry.model})` : ''},
                  this is {relShort(b.release)}{entry.model !== b.target.model ? ` (model ${b.target.model})` : ''}</span>}</>}
          </span>
          <span class="inline gap dbbtns">
            {p.db && !doc.serial && <>
              <input type="text" class="dbnick" value={tag} placeholder="enter DB tag" aria-label="DB tag"
                onInput={(e) => setTag((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => { if (e.key === 'Enter') storeTagged(); }} />
              <button class="btn small primary" disabled={!tag.trim()} onClick={storeTagged}
                title={tag.trim() ? `Keep these settings in the database as "${tag.trim()}", a configuration not tied to a light`
                  : 'Enter a tag (name) for these settings first'}>Store in DB</button>
            </>}
            {doc.serial && !entry && <>
              <input type="text" class="dbnick" value={addNick} placeholder="nickname (optional)" aria-label="Nickname"
                onInput={(e) => setAddNick((e.target as HTMLInputElement).value)} />
              <button class="btn small primary" title="Keep this light and these settings in the database"
                onClick={() => { p.onUpdateDb(entryFor(b, doc.settings, doc.serial!, addNick.trim()
                  || (isManual(doc.serial) ? nextManualName(p.db?.data ?? null, b.target.model, b.target.name) : undefined))); setAddNick(''); }}>Add to DB</button>
            </>}
            {entry && dbDiff.length > 0 && <button class="btn small" onClick={loadFromDb}
              title={`Replace these settings with the ones stored for ${lightLabel(entry)} (${entry.release})`}>Load from DB</button>}
            {p.db && <button class="btn small primary" disabled={!entry || (!dbDiff.length && !dbElsewhere)}
              onClick={() => entry && p.onUpdateDb(entryFor(b, doc.settings, entry.serial, entry.nickname))}
              title={!doc.serial ? 'For settings in the database: enter a DB tag and press Store in DB, or read a light'
                : !entry ? 'Only for a light read with Read from light and saved in the database'
                : dbElsewhere ? `Store these settings for ${lightLabel(entry)} as ${relShort(b.release)}, the release open here`
                : dbDiff.length ? `Store these settings for ${lightLabel(entry)}` : 'The database already has these settings'}>Update DB</button>}
            {p.db && <button class={'btn small' + (p.db.dirty ? ' primary' : '')} disabled={!p.db.dirty} onClick={p.onSaveDb}
              title={p.db.dirty ? 'Save the database to its file' : 'No changes since the last save'}>Save DB</button>}
          </span>
          {p.dbMsg && <span class="error small dbstripmsg">{p.dbMsg}</span>}
        </div>
      )}
      {doc.note && <div class="banner">{doc.note}</div>}
      {b.release.unofficial && (
        <div class="banner">Unofficial firmware: map from the {relShort(b.release).replace(/ \d{4}$/, '')} fork of Anduril, commit {b.release.commit} ({b.release.date}){b.release.label?.includes('before') ? ', the layout of lights built before February 2026' : ''}.
          To move these settings to an official ToyKeeper release after a firmware upgrade, click <b>{b.target.name} - {relLabel(b.release)}</b> above.</div>
      )}
      {b.release.unreleased && (
        <div class="banner">Unreleased map, generated from trunk commit {b.release.commit} ({b.release.date}).
          It will be replaced when the next release is tagged.</div>
      )}
      {!markerOk(doc) && (
        <div class="banner errbanner">The EEPROM marker isn't 0xA5, so the light will ignore every setting below and use its factory defaults.
          Fix it on the Hex Editor tab.</div>
      )}
      {doc.extra && (
        <div class="banner">The file has {doc.extra.to - doc.extra.from + 1} byte{doc.extra.to === doc.extra.from ? '' : 's'} after the settings this layout knows
          (0x{doc.extra.from.toString(16).toUpperCase()}–0x{doc.extra.to.toString(16).toUpperCase()}). {doc.extra.to === doc.extra.from ? 'It is' : 'They are'} kept unchanged when saving. To edit {doc.extra.to === doc.extra.from ? 'it' : 'them'}, tick Allow custom length on the Hex Editor tab.
          Switching release or light drops them.</div>
      )}
      {freshKeys.length > 0 && (
        <div class="banner newbanner">
          <span><span class="dotn" /> {toReview.length} new setting{toReview.length === 1 ? '' : 's'} to review
            {freshKeys.length > toReview.length ? <> · <span class="doto" /> {freshKeys.length - toReview.length} have new choices</> : null}.
            Editing a setting, or marking it reviewed, clears its mark.</span>
          <button class="btn small" onClick={() => p.setDoc({ ...doc, fresh: {} })}>Mark all reviewed</button>
        </div>
      )}
      <div class="body">
        <nav class="tabs" aria-label="Setting groups">
          {tabsHere.map((t) => {
            const n = changed.filter((k) => metaFor(k).tab === t.id).length;
            const nn = toReview.filter((k) => metaFor(k).tab === t.id).length;
            const np = problems.filter((x) => metaFor(x.key).tab === t.id).length;
            return (
              <button key={t.id} class={'tab' + (cur === t.id ? ' on' : '')} aria-current={cur === t.id ? 'page' : undefined}
                onClick={() => setTab(t.id)}><span class="tablabel"><TabIcon id={t.id} />{t.label}</span>
                <span>{np > 0 && <span class="badge errb" title="values out of range">!</span>}{nn > 0 && <span class="badge newb" title="new settings to review">{nn}</span>}{n > 0 && <span class="badge">{n}</span>}</span></button>
            );
          })}
          {(() => {
            // total of the per-tab counts above
            const total = changed.filter((k) => tabsHere.some((t) => t.id === metaFor(k).tab)).length;
            return (
              <>
              <button class={'tab raw' + (cur === 'raw' ? ' on' : '')} onClick={() => setTab('raw')}><span class="tablabel"><TabIcon id="raw" />Hex Editor</span>
                <span>{!markerOk(doc) && <span class="badge errb" title="marker byte isn't 0xA5: the light would ignore these settings">!</span>}
                <span class="badge rawbadge">{total > 0 ? total : ''}</span></span></button>
              {/* not part of the tab, so it isn't highlighted with it */}
              <div class="rawline"><span class="rawchanged">changed from default</span>
                <span class="badge" title="settings changed from default, all tabs">{total}</span></div>
              <label class="uicmds" title="Resting the mouse on a setting shows how to set it with the light's button">
                <span>Show Anduril UI Commands</span>
                <span class="uicmdbox"><input type="checkbox" checked={uiCmds} onChange={(e) => {
                  const on = (e.target as HTMLInputElement).checked; setUiCommands(on); setUiCmds(on);
                }} /></span></label>
              </>
            );
          })()}
        </nav>
        <main class="content">
          {cur === 'raw' ? <RawView doc={doc} setDoc={p.setDoc} /> : (
            <section class="panel">
              {tabRows(b, cur).map((key) => {
                const g = RAMP_GROUPS[key];
                if (g) {
                  const ks = ['ramp_floors', 'ramp_ceils', 'ramp_stepss'];
                  const isChanged = ks.some((k) => (doc.settings[k] as number[])[g.idx] !== (def[k] as number[])[g.idx]);
                  const fl = (doc.settings.ramp_floors as number[])[g.idx], ce = (doc.settings.ramp_ceils as number[])[g.idx];
                  const addr = (k: string) => '0x' + (b.base + b.byKey.get(k)!.offset + g.idx).toString(16).toUpperCase().padStart(2, '0');
                  const fr = ks.map((k) => fresh[k]).find(Boolean);
                  return (
                    <div key={key} class="field">
                      <div class="flabel">
                        <div class="fname2">{g.label} {isChanged && <span class="dotc" title="changed from default" />}
                          {fr && <span class={{ new: 'dotn', lost: 'dotl', options: 'doto' }[fr.kind]} title={fr.note} />}</div>
                        <div class="fmeta mono">floor {addr('ramp_floors')} · ceiling {addr('ramp_ceils')} · steps {addr('ramp_stepss')}</div>
                        <div class="fhelp">{g.help}</div>
                        {fl > ce && <div class="ferr">Floor is above the ceiling</div>}
                      </div>
                      <div class="fctl">
                        {(fl > ce || [fl, ce].some((x) => x < 1 || x > rampSize(b))) &&
                          <span class="bang" title="Out of range: change floor/ceiling to valid levels" aria-label="Needs a valid value">!</span>}
                        <RampGroup build={b} idx={g.idx} all={doc.settings} def={def} set={set} />
                        {isChanged && <button class="reset" onClick={() => {
                          const ns = { ...doc.settings };
                          for (const k of ks) ns[k] = (ns[k] as number[]).map((y, j) => (j === g.idx ? (def[k] as number[])[j] : y));
                          p.setDoc({ ...doc, settings: ns });
                        }}>Reset</button>}
                      </div>
                    </div>
                  );
                }
                const f = b.byKey.get(key)!;
                const m = metaFor(f.key);
                const isChanged = !same(doc.settings[f.key], def[f.key]);
                const prob = problems.find((x) => x.key === f.key);
                const unused = memOff && f.key.startsWith('manual_memory_');
                return (
                  <div key={f.key} class={'field' + (unused ? ' unused' : '')}>
                    <div class="flabel">
                      <div class="fname2">{m.label} {isChanged && <span class="dotc" title="changed from default" />}
                        {fresh[f.key] && <span class={{ new: 'dotn', lost: 'dotl', options: 'doto' }[fresh[f.key].kind]} title={fresh[f.key].note} />}</div>
                      <div class="fmeta mono">{f.raw} · 0x{(b.base + f.offset).toString(16).toUpperCase().padStart(2, '0')}
                        {f.count > 1 ? `–0x${(b.base + f.offset + f.size - 1).toString(16).toUpperCase().padStart(2, '0')}` : ''}</div>
                      {m.help && <div class="fhelp">{m.help}</div>}
                      {unused && <div class="fhelp unusednote">Not in use while manual memory is off (Ramp tab). Still saved.<br />Takes effect once a manual memory level is set.</div>}
                      {prob && <div class="ferr">{prob.message}</div>}
                      {fresh[f.key] && (
                        <div class={'fnew ' + fresh[f.key].kind}>{fresh[f.key].note}
                          <button class="linkbtn" onClick={() => review(f.key)}>{fresh[f.key].kind === 'options' ? 'Got it' : JSON.stringify(doc.settings[f.key]) === JSON.stringify(def[f.key]) ? 'Keep default' : 'Keep'}</button></div>
                      )}
                    </div>
                    <div class="fctl">
                      {prob && <span class="bang" title={`Out of range: ${prob.message}. Change it to a valid value.`} aria-label="Needs a valid value">!</span>}
                      <HowTip text={howTo(f.key, b)} class="howwrap">
                        <FieldEditor build={b} meta={m} raw={f.raw} value={doc.settings[f.key]} def={def[f.key]}
                          all={doc.settings} set={(v) => set(f.key, v)} />
                      </HowTip>
                      {isChanged && <button class="reset" onClick={() => set(f.key, def[f.key])}>Reset</button>}
                    </div>
                  </div>
                );
              })}
            </section>
          )}
          {cur !== 'raw' && <Legend changed={changed.length > 0}
            kinds={new Set(freshKeys.map((k) => fresh[k].kind))} />}
        </main>
      </div>
      {dialog === 'export' && <ExportDialog doc={doc} onClose={() => setDialog('')} />}
      {dialog === 'presetSave' && <SavePresetDialog doc={doc} loaded={preset} onSaved={p.setPreset} onClose={() => setDialog('')} />}
      {dialog === 'write' && <WriteLight maps={p.maps} doc={doc} onClose={() => setDialog('')} db={p.db?.data ?? null} onStore={p.onUpdateDb}
        onWritten={() => { if (doc.blankLight) p.setDoc({ ...doc, note: undefined, blankLight: undefined }); }} />}
      {applying && preset && <ApplyPresetDialog maps={p.maps} doc={doc} preset={preset.file} fileName={preset.name} again={applying === 'again'}
        onClose={() => setApplying('')}
        onApply={(next, marks) => {
          // the preset's values count as reviewed, like an edit; settings it lacks get marked
          const fresh = { ...marks, ...doc.fresh };
          for (const k of Object.keys(fresh))
            if (JSON.stringify(next[k]) !== JSON.stringify(doc.settings[k])) delete fresh[k];
          p.setDoc({ ...doc, settings: next, fresh }); setApplying('');
        }} />}
      {dialog === 'switch' && <SwitchDialog maps={p.maps} doc={doc} initialRef={switchRef} onClose={() => setDialog('')}
        onApply={(d) => { p.setDoc(d); setDialog(''); }} />}
    </div>
  );
}

// ---------- raw bytes ----------

function RawView(p: { doc: Doc; setDoc: (d: Doc) => void }) {
  const b = p.doc.build;
  const img = docImage(p.doc);
  const defImg = imageFromSettings(b, defaultSettings(b));
  const dead = !markerOk(p.doc);
  const [sel, setSel] = useState(b.base);
  const fieldAt = (a: number) => b.fields.find((f) => a >= b.base + f.offset && a < b.base + f.offset + f.size);
  const sf = fieldAt(sel);
  const rows = [];
  const cust = p.doc.custom;
  const start = b.base - 1, cfgEnd = b.base + b.configSize;
  const maxLen = img.length - start;
  const editEnd = start + (cust?.len ?? mapLen(b));   // first byte that can't be edited
  for (let r = 0; r < img.length; r += 16) {
    rows.push(
      <tr key={r}>
        <th scope="row">0x{r.toString(16).toUpperCase().padStart(3, '0')}</th>
        {Array.from({ length: 16 }, (_, c) => {
          const a = r + c;
          const inCfg = a >= start && a < cfgEnd;
          const inCust = !inCfg && a >= cfgEnd && a < editEnd;
          const isMarker = a === start;
          const changed = inCfg ? img[a] !== defImg[a] : inCust && img[a] !== cust!.orig[a];
          const cls = [a === sel ? 'sel' : '', changed ? 'chg' : '', inCust ? 'cust' : '', !inCfg && !inCust ? 'out' : '',
                       sf && fieldAt(a) === sf ? 'grp' : '', dead && !isMarker ? 'dead' : '', dead && isMarker ? 'badmarker' : ''].join(' ');
          return <td key={c} class={cls} onClick={inCfg || inCust ? () => setSel(a) : undefined}>{img[a].toString(16).toUpperCase().padStart(2, '0')}</td>;
        })}
      </tr>,
    );
  }
  const setCustom = (on: boolean) => {
    if (!on) { p.setDoc(dropCustom(p.doc)); setSel((s) => (s >= cfgEnd ? b.base : s)); return; }
    p.setDoc({ ...p.doc, image: img, custom: { len: mapLen(b), orig: img.slice() } });
  };
  const setLen = (v: number) => {
    if (!cust || Number.isNaN(v)) return;
    const len = Math.max(mapLen(b), Math.min(maxLen, Math.round(v)));
    // bytes no longer in reach go back to what they were
    const n = img.slice();
    for (let a = start + len; a < n.length; a++) n[a] = cust.orig[a];
    p.setDoc({ ...p.doc, image: n, custom: { ...cust, len } });
    if (sel >= start + len) setSel(b.base);
  };
  const hx = (a: number) => '0x' + a.toString(16).toUpperCase().padStart(2, '0');
  const setByte = (v: number) => {
    if (sel === b.base - 1) {   // the marker: kept separately so it isn't forced back to 0xA5
      p.setDoc({ ...p.doc, marker: v & 0xff });
      return;
    }
    const n = img.slice();
    n[sel] = v & 0xff;
    p.setDoc({ ...p.doc, image: n, settings: decodeConfig(b, configFromImage(b, n)) });
  };
  return (
    <section class="panel">
      <div class="inline between">
        <h2>EEPROM Image<span class="dim small mcutag">{mcuName(b.target.mcu)}</span></h2>
        <span class="dim small">0x{(b.base - 1).toString(16).padStart(2, '0')} = 0xA5 marker · settings 0x{b.base.toString(16).padStart(2, '0')}–0x{(b.base + b.configSize - 1).toString(16).padStart(2, '0')} · highlighted = changed</span>
      </div>
      <div class="scrollx">
        <table class="hex">
          <thead><tr><th scope="col" style={{ width: '10%' }}>addr</th>{Array.from({ length: 16 }, (_, c) => <th key={c} scope="col" style={{ width: '5.6%' }}>{c.toString(16).toUpperCase()}</th>)}</tr></thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
      <div class="inline gapl wrap">
        <div class="stack">
          <span class="dim small">Selected byte</span>
          <b class="mono">0x{sel.toString(16).toUpperCase().padStart(2, '0')} · {sel === b.base - 1 ? 'marker' : sf ? sf.raw : 'custom length · outside the map, not checked'}</b>
          {sf && <span class="dim small">{metaFor(sf.key).label} · default {JSON.stringify(defaultSettings(b)[sf.key])}</span>}
        </div>
        <label class="stack small">Hex
          <input class="mono num" value={img[sel].toString(16).toUpperCase().padStart(2, '0')} maxLength={2}
            onChange={(e) => { const v = parseInt((e.target as HTMLInputElement).value, 16); if (!Number.isNaN(v)) setByte(v); }} />
        </label>
        <label class="stack small">Decimal
          <input class="num" type="number" min={0} max={255} value={img[sel]}
            onChange={(e) => { const v = parseInt((e.target as HTMLInputElement).value, 10); if (!Number.isNaN(v)) setByte(v); }} />
        </label>
      </div>
      {dead ? (
        <div class="lossbox">
          <b>The marker at 0x{(b.base - 1).toString(16).padStart(2, '0').toUpperCase()} is 0x{img[b.base - 1].toString(16).padStart(2, '0').toUpperCase()}, not 0xA5.</b>{' '}
          The light will treat the EEPROM as empty: it ignores every other byte, runs on its built-in factory defaults,
          and writes those defaults to the EEPROM the next time a setting is saved. Changes to the other bytes have no effect.
          <div style={{ marginTop: '6px' }}><button class="btn small" onClick={() => p.setDoc({ ...p.doc, marker: undefined })}>Restore 0xA5</button></div>
        </div>
      ) : <p class="dim small">Raw edits skip range checks. Values outside a setting's range are flagged when saving.</p>}
      <div class="inline gap wrap customlen">
        <label class="inline gap small"><input type="checkbox" checked={!!cust} onChange={(e) => setCustom((e.target as HTMLInputElement).checked)} />
          Allow custom length</label>
        <input class="num" type="number" min={mapLen(b)} max={maxLen} step={1} disabled={!cust} value={cust?.len ?? mapLen(b)}
          aria-label="Editable length in bytes, from the marker"
          onChange={(e) => setLen(parseInt((e.target as HTMLInputElement).value, 10))} />
        <span class="dim small">bytes from the marker ({hx(start)}–{hx(editEnd - 1)}) · map {mapLen(b)}, up to {maxLen}
          {cust && cust.len > mapLen(b) ? <> · {hx(cfgEnd)}–{hx(editEnd - 1)} are outside the map: the firmware doesn't read them, nothing checks them, and they are written to the light as they are</> : ''}</span>
      </div>
      <p class="hexwarn">Proceed with caution! Changes here could cause erratic behavior and need for factory reset!</p>
    </section>
  );
}

// ---------- save ----------

const AVRDUDE_PART: Record<string, string> = { attiny85: 't85', attiny1634: 't1634', attiny1616: 't1616', avr32dd20: 'avr32dd20' };

function ExportDialog(p: { doc: Doc; onClose: () => void }) {
  const { doc } = p;
  const b = doc.build;
  // the Save dialog always offers <model>-<build>-<release>.eep.hex (e.g. 0132-hank-emisar-d4s-219-r2026-12-11.eep.hex),
  // whatever the editor's file name field says; it can still be changed here
  const [name, setName] = useState(`${b.target.model}-${b.target.name}-${b.release.ref}.eep.hex`);
  const [fmt, setFmt] = useState<'hex' | 'bin' | 'json'>('hex');
  const [recLen, setRecLen] = useState(32);   // avrdude's own format
  const [copied, setCopied] = useState(false);
  const [helper, setHelper] = useState(false);
  const updi = b.target.mcu === 'attiny1616' || b.target.mcu.startsWith('avr');
  const [prog, setProg] = useState(updi ? 'serialupdi' : 'usbasp');
  const img = docImage(doc);
  const hex = writeHex(img, recLen);
  const probs = validate(b, doc.settings);
  const ext = fmt === 'hex' ? (name.match(/\.(hex|eep)$/i) ? '' : '.hex') : fmt === 'bin' ? '.bin' : '.json';
  const base = name.replace(/(\.eep)?\.(hex|eep|bin|json)$/i, '');
  const fileName = fmt === 'hex' && ext === '' ? name : base + (fmt === 'hex' ? '.hex' : ext);
  const profile = () => JSON.stringify({ format: 'anduril-eeprom-profile', version: 1,
    source: { release: b.release.ref, model: b.target.model, name: b.target.name },
    settings: toSemantic(b, doc.settings) }, null, 1);
  const save = async () => {
    const data: string | ArrayBuffer = fmt === 'hex' ? hex : fmt === 'bin' ? img.slice().buffer as ArrayBuffer : profile();
    const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable(): Promise<{ write(d: unknown): Promise<void>; close(): Promise<void> }> }> };
    if (w.showSaveFilePicker) {
      try {
        const h = await w.showSaveFilePicker({ suggestedName: fileName });
        const s = await h.createWritable();
        await s.write(data);
        await s.close();
        p.onClose();
        return;
      } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    download(fileName, data);
    p.onClose();
  };
  const cmd = prog === 'usbasp'
    ? `avrdude -c usbasp -p ${AVRDUDE_PART[b.target.mcu] ?? b.target.mcu} -U eeprom:w:${fileName}:i`
    : `avrdude -c serialupdi -P COM3 -b 115200 -p ${AVRDUDE_PART[b.target.mcu] ?? b.target.mcu} -U eeprom:w:${fileName}:i`;
  return (
    <Modal onClose={p.onClose} title="Save EEPROM image">
      <p class="dim">{b.release.ref} · {b.target.model} {b.target.name} · {changedKeys(doc).length} settings changed from default</p>
      <div class="cols">
        <div class="stack gap">
          <label class="stack"><span class="sub">File name</span>
            <input class="mono" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></label>
          <fieldset class="stack">
            <legend class="sub">Format</legend>
            <label class="check"><input type="radio" checked={fmt === 'hex'} onChange={() => setFmt('hex')} />Intel HEX, full {b.target.eepromSize}-byte EEPROM</label>
            <label class="check"><input type="radio" checked={fmt === 'bin'} onChange={() => setFmt('bin')} />Raw binary (.bin)</label>
            <label class="check"><input type="radio" checked={fmt === 'json'} onChange={() => setFmt('json')} />Settings profile (.json, by name, opens on any release)</label>
          </fieldset>
          {fmt === 'hex' && <label class="inline"><span class="sub">Bytes per line</span>
            <select value={recLen} onChange={(e) => setRecLen(+(e.target as HTMLSelectElement).value)}>
              <option value={16}>16</option><option value={32}>32 (avrdude)</option></select></label>}
          <div class="stack">
            <span class="sub">Checks</span>
            {markerOk(doc)
              ? <Check ok>Marker 0xA5 at 0x{(b.base - 1).toString(16).padStart(2, '0')}</Check>
              : <Check>Marker is 0x{img[b.base - 1].toString(16).padStart(2, '0').toUpperCase()}, not 0xA5: the light will ignore these settings and use its factory defaults.</Check>}
            <Check ok={!probs.length}>{probs.length ? `${probs.length} setting(s) out of range: ${probs.map((x) => metaFor(x.key).label).join(', ')}` : `All ${b.fields.length} settings in range for this build`}</Check>
            {doc.extra && <Check warn>{doc.extra.to - doc.extra.from + 1} extra byte(s) from the original file are kept at 0x{doc.extra.from.toString(16).toUpperCase()}–0x{doc.extra.to.toString(16).toUpperCase()}.</Check>}
            <Check warn>Only valid on firmware built from <b>{b.release.ref}</b> for <b>{b.target.model}</b>. Check with 15C first.</Check>
          </div>
          <div class="actions left">
            <button class={'btn primary ' + (!markerOk(doc) || probs.length ? 'savebad' : 'savegood')} onClick={save}
              title={!markerOk(doc) || probs.length ? 'Some checks failed. You can still save.' : 'All checks passed'}>
              Save {fmt === 'json' ? 'profile' : fmt === 'bin' ? '.bin' : '.hex'}</button>
            {fmt === 'hex' && <button class="btn" onClick={() => navigator.clipboard?.writeText(hex)}>Copy hex</button>}
          </div>
        </div>
        <div class="stack gap">
          <div class="code"><div class="dim small">Preview</div><pre>{fmt === 'json' ? profile().slice(0, 900) + '\n…' : hex.split('\n').slice(0, 10).join('\n') + (hex.split('\n').length > 11 ? '\n…' : '')}</pre></div>
          <div>
            <button type="button" class="btn" aria-expanded={helper} title="Copy and paste command line for Avrdude"
              onClick={() => setHelper(!helper)}>AVRdude syntax helper</button>
          </div>
          {helper && <div class="panel tight">
            <div class="inline between"><b>Flash it</b>
              <select value={prog} onChange={(e) => setProg((e.target as HTMLSelectElement).value)} aria-label="Programmer">
                <option value="usbasp">USBasp</option><option value="serialupdi">SerialUPDI</option></select></div>
            <div class="cmdwrap">
              <pre class="cmd">{cmd}</pre>
              <button type="button" class="copybtn" aria-label="Copy command" title={copied ? 'Copied' : 'Copy command'}
                onClick={() => { navigator.clipboard?.writeText(cmd).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}>
                {copied
                  ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#15803D" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                  : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>}
              </button>
            </div>
            <p class="dim small">Flash the firmware first. A chip erase clears the EEPROM unless the EESAVE fuse is set.
              {prog === 'serialupdi' ? ' Replace COM3 with your serial port.' : ''}</p>
          </div>}
        </div>
      </div>
    </Modal>
  );
}

/** What to do with the widget's own buttons; `interfaces`: also what they are for. */
function FirstUse(p: { interfaces?: boolean }) {
  return (
    <p class="dim firstuse">When using the feature for the first time in a session, use the buttons inside the widget first, to select device and port.
      {p.interfaces && <><br />The programmer interface buttons in the widget panel only select the interface type to use. SerialUPDI is normally
        automatically selected when plugged in, USBasp has to be selected manually with the button.</>}</p>
  );
}

function Check(p: { ok?: boolean; warn?: boolean; children: ComponentChildren }) {
  const color = p.warn ? '#B45309' : p.ok ? '#15803D' : '#B91C1C';
  return (
    <div class="checkrow">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        {p.warn ? <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
          : p.ok ? <path d="M20 6 9 17l-5-5" /> : <path d="M18 6 6 18M6 6l12 12" />}
      </svg>
      <span>{p.children}</span>
    </div>
  );
}

// ---------- switch release / light ----------

function SwitchDialog(p: { maps: MapFile; doc: Doc; initialRef?: string | null; onClose: () => void; onApply: (d: Doc) => void }) {
  const from = p.doc.build;
  const [ref, setRef] = useState(p.initialRef ?? from.release.ref);
  const rel = p.maps.releases.find((r) => r.ref === ref)!;
  const [model, setModel] = useState<string | null>(rel.targets.some((t) => t.model === from.target.model) ? from.target.model : null);
  const t = rel.targets.find((x) => x.model === model);
  const to = t ? makeBuild(p.maps, rel, t) : null;
  const [mode, setMode] = useState<'meaning' | 'bytes'>('meaning');
  const conv = useMemo(() => {
    if (!to) return null;
    const sem = toSemantic(from, p.doc.settings);
    const r = fromSemantic(to, sem, defaultSettings(to), from);
    const fresh = freshSettings(from, to, sem, r.losses);
    const rows: { key: string; before: Value; after: Value }[] = [];
    for (const f of to.fields) {
      const ff = from.byKey.get(f.key);
      if (ff && !same(p.doc.settings[f.key], r.settings[f.key]))
        rows.push({ key: f.key, before: p.doc.settings[f.key], after: r.settings[f.key] });
    }
    return { ...r, rows, fresh };
  }, [to, p.doc]);
  const sameLayout = to?.layoutKey === from.layoutKey && to.base === from.base;
  const apply = () => {
    if (!to || !conv) return;
    if (mode === 'bytes' && sameLayout) {
      p.onApply({ ...dropCustom(p.doc), build: to, note: undefined, blankLight: undefined });
    } else {
      const same = meaningSignature(from) === meaningSignature(to) && from.target.model === to.target.model;
      p.onApply({ ...p.doc, custom: undefined, build: to, note: undefined, blankLight: undefined, settings: conv.settings, image: null, extra: null,
                  fresh: same ? p.doc.fresh : { ...conv.fresh } });
    }
  };
  const fmt = (v: Value) => Array.isArray(v) ? '' : typeof v === 'number' ? `0x${v.toString(16).toUpperCase().padStart(2, '0')}` : String(v);
  return (
    <Modal onClose={p.onClose} title="Switch release or light">
      <p class="dim">Now: {relLabel(from.release)} · {from.target.model} {from.target.name}</p>
      <label class="stack"><span class="sub">Target release</span>
        <select value={ref} onChange={(e) => { const r = (e.target as HTMLSelectElement).value; setRef(r);
          const nr = p.maps.releases.find((x) => x.ref === r)!; setModel(nr.targets.some((x) => x.model === from.target.model) ? from.target.model : null); }}>
          {p.maps.releases.map((r) => <option key={r.ref} value={r.ref}>{relLabel(r)}</option>)}
        </select></label>
      <span class="sub">Target light</span>
      <LightList targets={rel.targets} value={model} onChange={setModel} />
      {to && conv && (
        <div class="stack gap">
          {meaningSignature(from) === meaningSignature(to) && from.target.model === to.target.model
            ? <Check ok>Compatible: same layout and meanings, so the file doesn't change.</Check>
            : <Check ok={sameLayout} warn={!sameLayout}>{sameLayout ? `Same layout: ${to.configSize} bytes, every setting at the same address.` : `Different layout: ${from.configSize} → ${to.configSize} bytes. Settings are carried over by name.`}</Check>}
          {conv.rows.length > 0 && (
            <div class="scrollx">
              <table class="list">
                <thead><tr><th scope="col" style={{ width: '30%' }}>Setting</th><th scope="col" style={{ width: '35%' }}>Now</th><th scope="col" style={{ width: '35%' }}>On target</th></tr></thead>
                <tbody>{conv.rows.map((r) => <tr key={r.key}><th scope="row">{metaFor(r.key).label}</th>
                  <td>{describeValue(from, r.key, r.before)} <span class="mono dim small">{fmt(r.before)}</span></td>
                  <td>{describeValue(to, r.key, r.after)} <span class="mono dim small">{fmt(r.after)}</span></td></tr>)}</tbody>
              </table>
            </div>
          )}
          {conv.losses.length > 0 && <Losses losses={conv.losses} />}
          {Object.values(conv.fresh).some((f) => f.kind === 'new') && (
            <div class="newbox">
              <b>New in {relShort(to.release)} ({Object.values(conv.fresh).filter((f) => f.kind === 'new').length})</b>
              <span class="dim small"> These don't exist in the current file. They start at the defaults and are marked for review.</span>
              <ul>{Object.entries(conv.fresh).filter(([, f]) => f.kind === 'new').map(([k]) => <li key={k}>{metaFor(k).label}: {describeValue(to, k, defaultSettings(to)[k])}</li>)}</ul>
            </div>
          )}
          {sameLayout && conv.rows.length > 0 && (
            <fieldset class="stack">
              <legend class="sub">How to convert</legend>
              <label class={'opt' + (mode === 'meaning' ? ' on' : '')}><input type="radio" checked={mode === 'meaning'} onChange={() => setMode('meaning')} />
                <span><b>Keep the settings</b> (recommended). Same colors, patterns and channels on the light; the stored numbers change.</span></label>
              <label class={'opt' + (mode === 'bytes' ? ' on' : '')}><input type="radio" checked={mode === 'bytes'} onChange={() => setMode('bytes')} />
                <span><b>Keep the bytes.</b> Only if the file was really read from this target and was opened with the wrong release.</span></label>
            </fieldset>
          )}
        </div>
      )}
      <div class="actions">
        <button class="btn" onClick={p.onClose}>Cancel</button>
        <button class="btn primary" disabled={!to} onClick={apply}>Switch</button>
      </div>
    </Modal>
  );
}

function Legend(p: { changed: boolean; kinds: Set<string> }) {
  if (!p.changed && !p.kinds.size) return null;
  return (
    <div class="legend" aria-label="Legend">
      {p.changed && <span><span class="dotc" /> Changed from default</span>}
      {p.kinds.has('new') && <span><span class="dotn" /> New in this release, set to default</span>}
      {p.kinds.has('lost') && <span><span class="dotl" /> Couldn't be carried over as it was</span>}
      {p.kinds.has('options') && <span><span class="doto" /> Kept your value, new choices available</span>}
    </div>
  );
}

function Losses({ losses }: { losses: Loss[] }) {
  const of = (kind: Loss['kind']) => losses.filter((l) => l.kind === kind);
  const list = (ls: Loss[]) => <ul>{ls.map((l) => <li key={l.key + l.message}>{metaFor(l.key).label}: {l.message}</li>)}</ul>;
  const def = of('default'), noted = of('noted'), gone = of('gone');
  return (
    <div class="lossbox">
      <b>Not carried over ({new Set(losses.map((l) => l.key)).size})</b>
      {def.length > 0 && <div><p>The target's default is used for these:</p>{list(def)}</div>}
      {noted.length > 0 && <div><p>Carried over with a change:</p>{list(noted)}</div>}
      {gone.length > 0 && <div><p>The target doesn't have these settings, so they are dropped:</p>
        <ul>{gone.map((l) => <li key={l.key}>{metaFor(l.key).label}</li>)}</ul></div>}
    </div>
  );
}

/** Saves a text file; returns the name it was saved under (the one picked in the save dialog), or false if cancelled. */
async function saveText(fileName: string, text: string, type: string, desc: string, ext: string): Promise<string | false> {
  const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ name?: string; createWritable(): Promise<{ write(d: unknown): Promise<void>; close(): Promise<void> }> }> };
  if (w.showSaveFilePicker) {
    try {
      // on Android a type here would add its own ending to the name (see saveType)
      const h = await w.showSaveFilePicker({ suggestedName: fileName, ...(PHONE ? {} : { types: [{ description: desc, accept: { [type]: [ext] } }] }) });
      const s = await h.createWritable();
      await s.write(text);
      await s.close();
      return h.name || fileName;
    } catch (e) { if ((e as Error).name === 'AbortError') return false; }
  }
  download(fileName, text);
  return fileName;
}

function SavePresetDialog(p: { doc: Doc; loaded: LoadedPreset | null; onSaved: (x: LoadedPreset) => void; onClose: () => void }) {
  const b = p.doc.build;
  const items = useMemo(() => presetItems(b), [b]);
  const changed = useMemo(() => changedItems(b, p.doc.settings), [b, p.doc.settings]);
  const changedNoCal = items.filter((i) => changed.has(i.id) && !i.calibration).map((i) => i.id);
  // with a preset loaded, start from it: its name and the settings it holds (that this build has), to save it again
  const [sel, setSel] = useState<Set<string>>(() => new Set(p.loaded
    ? p.loaded.file.items.map((x) => x.id).filter((id) => items.some((i) => i.id === id)) : []));
  const [name, setName] = useState(p.loaded?.name || 'my-preset' + PRESET_EXT);
  // unchanged settings are saved as "default"; off, unless the loaded preset was saved that way
  const [asDefault, setAsDefault] = useState(!!p.loaded?.file.defaults);
  const nDefault = [...sel].filter((id) => !changed.has(id)).length;
  const toggle = (id: string) => setSel((old) => { const n = new Set(old); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const fileName = ownName(name.trim()).replace(/\.(prst|json)$/i, '') + PRESET_EXT;
  const save = async () => {
    const preset = makePreset(b, p.doc.settings, sel, fileName.replace(/\.prst$/i, ''), asDefault);
    const saved = await saveText(fileName, JSON.stringify(preset, null, 1), 'application/json', `Anduril preset (*${PRESET_EXT})`, PRESET_EXT);
    if (!saved) return;
    // the saved preset is the loaded one from now on, so Apply Preset applies what was just saved
    p.onSaved({ file: { ...preset, name: saved.replace(/\.(prst|json)$/i, '') }, name: saved });
    presetSaved(saved, preset);
    p.onClose();
  };
  return (
    <Modal onClose={p.onClose} title="Save preset">
      <p class="dim">Tick the settings to keep in this preset. They are saved by meaning (for example "Low · Green"),
        so the preset can be applied to any light and release. Settings that light doesn't have are skipped.</p>
      <label class="check presetdef" title={'Ticked settings you haven\'t changed are saved as "default": the light and release the preset is applied to set them to their own default. '
        + 'With everything except calibration ticked, settings this light doesn\'t have are reset too.'}>
        <input type="checkbox" checked={asDefault} onChange={(e) => setAsDefault((e.target as HTMLInputElement).checked)} />Apply defaults to unchanged settings (Template mode)</label>
      <div class="inline gap">
        <button class="btn small" onClick={() => setSel(new Set(changedNoCal))} disabled={!changedNoCal.length}
          title="Calibration values are left out; tick them yourself if you want them">Changed from default ({changedNoCal.length})</button>
        <button class="btn small" onClick={() => setSel(new Set(items.filter((i) => !i.calibration).map((i) => i.id)))}>All except calibration</button>
        <button class="btn small" onClick={() => setSel(new Set())}>None</button>
        <span class="dim small">{sel.size} selected{asDefault && `, ${nDefault} as default`}</span>
      </div>
      <div class="presetlist">
        {TABS.map((t) => {
          const here = items.filter((i) => i.tab === t.id);
          if (!here.length) return null;
          return (
            <div key={t.id}>
              <div class="presethead">{t.label}</div>
              {here.map((it) => (
                <label key={it.id} class={'presetrow' + (sel.has(it.id) ? ' on' : '')}>
                  <input type="checkbox" checked={sel.has(it.id)} onChange={() => toggle(it.id)} />
                  <span class="plabel">{it.label}{it.calibration && <span class="dim small"> (calibration, this light only)</span>}</span>
                  <span class="pval">{changed.has(it.id) && <span class="dotc" title="changed from default" />}{asDefault && !changed.has(it.id)
                    ? <span class="pdef" title={`Here: ${describeItem(b, it, p.doc.settings)}`}>default</span> : describeItem(b, it, p.doc.settings)}</span>
                </label>
              ))}
            </div>
          );
        })}
      </div>
      <div class="inline gap presetfoot">
        <label class="stack grow"><span class="sub">File name</span>
          <input class="mono" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></label>
        <button class="btn primary" disabled={!sel.size || !name.trim()} onClick={save}>Save {fileName}</button>
      </div>
    </Modal>
  );
}

function ApplyPresetDialog(p: { maps: MapFile; doc: Doc; preset: PresetFile; fileName: string; again?: boolean; onClose: () => void;
  onApply: (next: Settings, marks: Record<string, Fresh>) => void }) {
  const b = p.doc.build;
  const plan = useMemo(() => planPreset(b, p.doc.settings, p.preset), [b, p.doc.settings, p.preset]);
  const marks = useMemo(() => presetFresh(p.maps, b, p.preset), [b, p.preset]);
  const nNew = Object.values(marks).filter((f) => f.kind === 'new').length;
  const nOpt = Object.keys(marks).length - nNew;
  const nDef = p.preset.items.filter((x) => x.default).length;
  const src = p.preset.source as PresetFile['source'] | undefined;
  const row = (r: PlanRow) => (
    <div key={r.item.id} class={'presetrow plan' + (r.same ? ' same' : '')} title={r.wanted ? `Preset: ${r.wanted}` : undefined}>
      <span>{r.problem ? <span class="bang" title={r.problem}>!</span> : r.same ? '' : '→'}</span>
      <span class="plabel">{r.item.label}{r.problem && <div class="ferr">{r.problem}</div>}</span>
      <span class="pval">{r.before}</span>
      <span class="pval">{r.status === 'not' && !r.def ? <span class="dim">not applied</span>
        : r.same ? <span class="dim">{r.def ? 'already default' : 'already set'}</span> : <><b>{r.after}</b>{r.def && <span class="dim">(default)</span>}</>}</span>
    </div>
  );
  const extra = plan.rows.filter((r) => r.extra);
  return (
    <Modal onClose={p.onClose} title={`${p.again ? 'Apply' : 'Load'} preset ${p.fileName}`}>
      <p class="dim">{src ? `Saved ${p.preset.saved ?? ''} from ${src.model} ${src.name} · ${src.release}. ` : ''}{p.preset.items.length} settings in the preset{nDef > 0 && `, ${nDef} of them as default`}.
        Applying it to {b.target.name} - {relLabel(b.release)} changes <b>{plan.changes}</b> {plan.changes === 1 ? 'setting' : 'settings'}; {p.preset.defaults === 'all'
          ? 'every setting without a value in the preset gets this release\'s default, except calibration.' : 'everything else stays as it is.'}</p>
      <div class="presetlist">
        {plan.rows.length > 0 && <div class="presetrow phdr"><span /><span class="plabel">Setting</span><span class="pval">Now</span><span class="pval">Preset</span></div>}
        {plan.rows.filter((r) => !r.extra).map(row)}
        {extra.length > 0 && (
          <>
            <div class="presethead">Not in the preset (reset to default)</div>
            {extra.map(row)}
          </>
        )}
        {plan.skipped.length > 0 && (
          <>
            <div class="presethead">Not on this light or release (skipped)</div>
            {plan.skipped.map((x) => <div key={x.id} class="presetrow plan same"><span /><span class="plabel">{x.label}</span><span /><span /></div>)}
          </>
        )}
      </div>
      {(nNew > 0 || nOpt > 0) && (
        <p class="dim small"><span class="dotn" /> {nNew > 0 ? `${nNew} setting${nNew === 1 ? ' is' : 's are'} new since ${p.preset.source.release} and not in the preset` : ''}
          {nNew > 0 && nOpt > 0 ? '; ' : ''}{nOpt > 0 ? `${nOpt} gained new choices` : ''}. {nNew + nOpt === 1 ? 'It' : 'They'} will be marked for review.</p>
      )}
      <div class="inline gap presetfoot">
        <div class="grow" />
        <button class="btn" onClick={p.onClose}>Cancel</button>
        <button class="btn primary" disabled={!plan.changes && !nNew && !nOpt} onClick={() => p.onApply(plan.next, marks)}>
          {plan.changes ? `Apply ${plan.changes} ${plan.changes === 1 ? 'change' : 'changes'}` : 'Nothing to change'}</button>
      </div>
    </Modal>
  );
}

function Modal(p: { title: string; onClose: () => void; children: ComponentChildren; cls?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') p.onClose(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  return (
    <div class="scrim" onClick={(e) => { if (e.target === e.currentTarget) p.onClose(); }}>
      <div class={'dialog wide' + (p.cls ? ' ' + p.cls : '')} role="dialog" aria-label={p.title}>
        <div class="inline between"><h1>{p.title}</h1><button class="x" aria-label="Close" onClick={p.onClose}>×</button></div>
        {p.children}
      </div>
    </div>
  );
}
