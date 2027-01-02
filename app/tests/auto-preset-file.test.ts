// Auto Preset reads its file again every time: a file changed on disk is what gets applied, never an older copy.
import { beforeEach, describe, expect, it, vi } from 'vitest';

let samplePreset: (limit: number) => string;
type Mod = typeof import('../src/core/auto-preset');

/** A file on disk and the browser's handle to it. */
class Handle {
  constructor(public name: string, public content: string, public perm: PermissionState = 'granted', public err = '') {}
  asked = 0; answer: PermissionState = 'granted'; reads = 0;
  async queryPermission(o: { mode: string }) { expect(o.mode).toBe('read'); return this.perm; }
  async requestPermission(o: { mode: string }) { expect(o.mode).toBe('read'); this.asked++; return (this.perm = this.answer); }
  async getFile() { this.reads++; if (this.err) { const n = this.err; if (n === 'NotReadableError') this.err = ''; throw new DOMException('x', n); } return new File([this.content], this.name); }
}
/** Just enough IndexedDB for handle-store.ts; `files` is what stays after a reload. */
let files: Map<string, unknown>;
const idb = { open() {
  const req = (v: unknown) => { const r: Record<string, unknown> = { result: v }; queueMicrotask(() => (r.onsuccess as () => void)?.()); return r; };
  return req({ close() {}, transaction: () => ({ objectStore: () => ({
    put: (v: unknown, k: string) => { files.set(k, v); return req(k); }, get: (k: string) => req(files.get(k)), delete: (k: string) => { files.delete(k); return req(undefined); } }) }) });
} };
/** The page opened again: nothing left in memory. */
const visit = async (): Promise<Mod> => { vi.resetModules(); return import('../src/core/auto-preset'); };
const low = (r: Awaited<ReturnType<Mod['reloadAutoPreset']>>) => r.ok ? (r.preset?.file.items[0] as { value: unknown } | undefined)?.value : r.why;

const browser = (remembers: boolean) => {
  const ls = new Map<string, string>(); files = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v) });
  vi.stubGlobal('indexedDB', idb);
  vi.stubGlobal('window', remembers ? { showOpenFilePicker() {} } : {});
  vi.stubGlobal('FileSystemHandle', Handle);
  return ls;
};

describe('the preset file is read again', () => {
  let ls: Map<string, string>;
  beforeEach(async () => {
    ls = browser(true);
    const { makePreset, parsePreset } = await import('../src/core/preset');
    const { defaultSettings, findBuild } = await import('../src/core/maps');
    const { readFileSync } = await import('node:fs');
    const b = findBuild(JSON.parse(readFileSync('src/data/maps.json', 'utf8')), 'r2026-12-11', '0113')!;
    samplePreset = (n) => { const s = defaultSettings(b); s.therm_ceil = n; const t = JSON.stringify(makePreset(b, s, new Set(['therm_ceil']), 'mine')); parsePreset(t); return t; };
  });

  it('a file changed after it was selected', async () => {
    const m = await visit(), h = new Handle('a.prst', samplePreset(50));
    expect(m.selectAutoPreset(h.name, h.content, h as never).copy).toBeUndefined();
    const before = low(await m.reloadAutoPreset(true));
    h.content = samplePreset(60);
    const after = low(await m.reloadAutoPreset(true));
    expect(before).not.toEqual(after);
    expect(JSON.stringify(m.loadAutoPreset()!.file)).toContain('60');
    expect(h.asked).toBe(0);
  });
  it('a file changed while the page was closed, once the browser allows reading it', async () => {
    const h = new Handle('a.prst', samplePreset(50));
    (await visit()).selectAutoPreset(h.name, h.content, h as never);
    await new Promise((r) => setTimeout(r, 5));
    h.content = samplePreset(60); h.perm = 'prompt';
    const m = await visit();
    expect(m.loadAutoPreset()!.name).toBe('a.prst');
    expect(low(await m.reloadAutoPreset(false))).toBe('ask');         // without a click it doesn't ask, and doesn't use the old content
    expect(h.asked).toBe(0);
    const r = await m.reloadAutoPreset(true);
    expect(h.asked).toBe(1);
    expect(JSON.stringify(r)).toContain('60');
  });
  it('permission refused', async () => {
    const m = await visit(), h = new Handle('a.prst', samplePreset(50), 'prompt');
    h.answer = 'denied';
    m.selectAutoPreset(h.name, h.content, h as never);
    expect(await m.reloadAutoPreset(true)).toMatchObject({ ok: false, why: 'ask' });
    expect(h.reads).toBe(0);
  });
  it('a file that is gone, or no preset any more', async () => {
    const m = await visit(), h = new Handle('a.prst', samplePreset(50));
    m.selectAutoPreset(h.name, h.content, h as never);
    h.err = 'NotFoundError';
    expect(await m.reloadAutoPreset(true)).toMatchObject({ ok: false, why: 'again', message: expect.stringContaining('no longer where it was') });
    h.err = ''; h.content = 'not a preset';
    expect(await m.reloadAutoPreset(true)).toMatchObject({ ok: false, why: 'again', message: expect.stringContaining("a.prst can't be used") });
    h.content = samplePreset(55);                                      // put right: works again without selecting it
    expect((await m.reloadAutoPreset(true)).ok).toBe(true);
  });
  it('a file being saved at that moment is tried once more', async () => {
    const m = await visit(), h = new Handle('a.prst', samplePreset(50), 'granted', 'NotReadableError');
    m.selectAutoPreset(h.name, h.content, h as never);
    expect((await m.reloadAutoPreset(true)).ok).toBe(true);
    expect(h.reads).toBe(2);
  });
  it('a copy kept by the first 2.13.0 is not applied', async () => {
    ls.set('reforge.autoPresetFile', JSON.stringify({ name: 'old.prst', file: JSON.parse(samplePreset(50)) }));
    const m = await visit();
    expect(await m.reloadAutoPreset(true)).toMatchObject({ ok: false, why: 'again', message: expect.stringContaining('Select old.prst again') });
  });
  it('a wrong file leaves the selected one', async () => {
    const m = await visit(), h = new Handle('a.prst', samplePreset(50));
    m.selectAutoPreset(h.name, h.content, h as never);
    expect(() => m.selectAutoPreset('b.prst', 'nothing', new Handle('b.prst', 'nothing') as never)).toThrow();
    const r = await m.reloadAutoPreset(true);
    expect(r.ok && r.preset?.name).toBe('a.prst');
  });
  it('nothing selected', async () => { expect(await (await visit()).reloadAutoPreset(true)).toEqual({ ok: true, preset: null }); });

  it('where a page can\'t read a file again, the copy is used and follows the editor', async () => {
    browser(false);
    let m = await visit();
    const { parsePreset } = await import('../src/core/preset');
    expect(m.selectAutoPreset('a.prst', samplePreset(50), null).copy).toBe(true);
    m = await visit();
    expect(await m.reloadAutoPreset(true)).toMatchObject({ ok: true, preset: { name: 'a.prst', copy: true } });
    m.presetSaved('other.prst', parsePreset(samplePreset(60)));
    expect(JSON.stringify(m.loadAutoPreset())).not.toContain('60');
    m.presetSaved('a.prst', parsePreset(samplePreset(60)));
    m = await visit();
    expect(JSON.stringify(await m.reloadAutoPreset(true))).toContain('60');
  });
  it('a copy selected as mine.prst.json (an older save on Android) follows mine.prst', async () => {
    browser(false);
    const m = await visit();
    const { parsePreset } = await import('../src/core/preset');
    m.selectAutoPreset('mine.prst.json', samplePreset(50), null);
    m.presetSaved('mine.prst', parsePreset(samplePreset(60)));
    expect(m.loadAutoPreset()!.name).toBe('mine.prst');
    expect(JSON.stringify(m.loadAutoPreset())).toContain('60');
  });
  it('the editor never changes the copy of a file that can be read again', async () => {
    const m = await visit(), h = new Handle('a.prst', samplePreset(50));
    const { parsePreset } = await import('../src/core/preset');
    m.selectAutoPreset(h.name, h.content, h as never);
    m.presetSaved('a.prst', parsePreset(samplePreset(60)));          // saved elsewhere under the same name
    expect(JSON.stringify(await m.reloadAutoPreset(true))).not.toContain('60');
  });
});
