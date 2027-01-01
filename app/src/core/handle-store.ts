// SPDX-License-Identifier: GPL-3.0-or-later
// Remembers the light database file and the Auto Preset file between visits, where the browser can: Chrome and Edge on
// a computer give the page a file handle (File System Access API) that can be kept in IndexedDB.
// Browsers paths are never visible to a page, so nothing else could do this. Every call here is
// safe everywhere else: without the API or storage (Firefox, Safari, phones, private windows,
// some file: pages) the functions do nothing and return null or false.

export interface RememberedFile {
  name: string;
  getFile(): Promise<File>;
  queryPermission?(o: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission?(o: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
}

const DB = 'anduril-eeprom-reforge';
const STORE = 'files';
const KEY = 'light-db';
export const PRESET_KEY = 'auto-preset';

/** Whether this browser can keep a file handle at all. */
export function canRemember(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && 'showOpenFilePicker' in window
      && typeof (globalThis as { FileSystemHandle?: { prototype: object } }).FileSystemHandle?.prototype === 'object'
      && 'queryPermission' in (globalThis as unknown as { FileSystemHandle: { prototype: object } }).FileSystemHandle.prototype;
  } catch { return false; }
}

/** IndexedDB in a promise, giving up after `ms` (some browsers never answer in private windows). */
function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>, ms = 2000): Promise<T | null> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: T | null) => { if (!done) { done = true; resolve(v); } };
    setTimeout(() => finish(null), ms);
    try {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => { try { open.result.createObjectStore(STORE); } catch { /* exists */ } };
      open.onerror = () => finish(null);
      open.onblocked = () => finish(null);
      open.onsuccess = () => {
        try {
          const db = open.result;
          const tx = db.transaction(STORE, mode);
          const req = run(tx.objectStore(STORE));
          req.onsuccess = () => finish(req.result ?? null);
          req.onerror = () => finish(null);
          tx.oncomplete = () => db.close();
          tx.onabort = () => { db.close(); finish(null); };
        } catch { finish(null); }
      };
    } catch { finish(null); }
  });
}

export async function rememberFile(h: RememberedFile, key = KEY): Promise<void> {
  if (!canRemember()) return;
  await withStore('readwrite', (s) => s.put(h, key));
}

export async function rememberedFile(key = KEY): Promise<RememberedFile | null> {
  if (!canRemember()) return null;
  const h = await withStore<RememberedFile>('readonly', (s) => s.get(key));
  return h && typeof h.getFile === 'function' && typeof h.name === 'string' ? h : null;
}

export async function forgetFile(key = KEY): Promise<void> {
  if (!canRemember()) return;
  await withStore('readwrite', (s) => s.delete(key));
}

/** The browser's current answer for reading (and writing) the file, without asking. */
export async function filePermission(h: RememberedFile, mode: 'read' | 'readwrite' = 'readwrite'): Promise<PermissionState | 'unknown'> {
  try { return h.queryPermission ? await h.queryPermission({ mode }) : 'unknown'; }
  catch { return 'unknown'; }
}

/** Ask for access (needs a click): true when granted. */
export async function askFilePermission(h: RememberedFile, mode: 'read' | 'readwrite' = 'readwrite'): Promise<boolean> {
  try {
    if (!h.requestPermission) return true;
    return (await h.requestPermission({ mode })) === 'granted';
  } catch { return false; }
}
