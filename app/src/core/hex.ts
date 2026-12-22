// Intel HEX reading and writing for EEPROM images.

export interface HexImage {
  bytes: Uint8Array;      // full image, unused bytes are 0xFF
  recordLength: number;   // data bytes per line in the source file
}

export class HexError extends Error {}

export function parseHex(text: string, size = 0): HexImage {
  const mem = new Map<number, number>();
  let upper = 0;
  let recordLength = 0;
  let sawEof = false;
  const lines = text.split(/\r?\n/);
  for (let ln = 0; ln < lines.length; ln++) {
    const line = lines[ln].trim();
    if (!line) continue;
    if (line[0] !== ':') throw new HexError(`line ${ln + 1}: missing ':'`);
    const hex = line.slice(1);
    if (hex.length % 2 || !/^[0-9a-fA-F]+$/.test(hex))
      throw new HexError(`line ${ln + 1}: not hexadecimal`);
    const b = new Uint8Array(hex.length / 2);
    for (let i = 0; i < b.length; i++) b[i] = parseInt(hex.substr(i * 2, 2), 16);
    const n = b[0];
    if (b.length !== n + 5) throw new HexError(`line ${ln + 1}: wrong length`);
    let sum = 0;
    for (const x of b) sum = (sum + x) & 0xff;
    if (sum !== 0) throw new HexError(`line ${ln + 1}: bad checksum`);
    const addr = (b[1] << 8) | b[2];
    const type = b[3];
    if (type === 0) {
      recordLength = Math.max(recordLength, n);
      for (let i = 0; i < n; i++) mem.set(upper + addr + i, b[4 + i]);
    } else if (type === 1) {
      sawEof = true;
      break;
    } else if (type === 2) {
      upper = ((b[4] << 8) | b[5]) << 4;
    } else if (type === 4) {
      upper = ((b[4] << 8) | b[5]) << 16;
    }
    // types 3 and 5 (start address) carry nothing for EEPROM
  }
  if (!sawEof && mem.size === 0) throw new HexError('no data records');
  // avrdude may offset EEPROM by 0x810000 in some formats
  let base = Infinity;
  for (const a of mem.keys()) base = Math.min(base, a);
  const offset = base >= 0x810000 ? 0x810000 : 0;
  let top = 0;
  for (const a of mem.keys()) top = Math.max(top, a - offset + 1);
  const len = Math.max(size, top);
  const bytes = new Uint8Array(len).fill(0xff);
  for (const [a, v] of mem) bytes[a - offset] = v;
  return { bytes, recordLength: recordLength || 16 };
}

function hex2(n: number) {
  return n.toString(16).toUpperCase().padStart(2, '0');
}

export function writeHex(bytes: Uint8Array, recordLength = 16): string {
  const out: string[] = [];
  for (let a = 0; a < bytes.length; a += recordLength) {
    const chunk = bytes.subarray(a, Math.min(a + recordLength, bytes.length));
    const rec = [chunk.length, (a >> 8) & 0xff, a & 0xff, 0, ...chunk];
    let sum = 0;
    for (const x of rec) sum = (sum + x) & 0xff;
    out.push(':' + rec.map(hex2).join('') + hex2((-sum) & 0xff));
  }
  out.push(':00000001FF');
  return out.join('\n') + '\n';
}

/** The Anduril version strings ("0135.2026-12-11", "0461.0.7b19a51") stored in a firmware image. */
export function firmwareVersions(bytes: Uint8Array): string[] {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  const out = new Set<string>();
  for (const m of text.matchAll(/(?<![0-9A-Za-z])(\d{4}\.\d[0-9A-Za-z+#.-]{3,40})\0/g)) out.add(m[1]);
  return [...out];
}
