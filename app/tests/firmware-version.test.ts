import { describe, expect, it } from 'vitest';
import { firmwareVersions } from '../src/core/hex';

const img = (...parts: (string | number[])[]) => {
  const out: number[] = [];
  for (const p of parts) out.push(...(typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p));
  return new Uint8Array(out);
};

describe('firmwareVersions', () => {
  it('finds an official version string', () => {
    expect(firmwareVersions(img([0x0c, 0x94, 0xff], '0135.2026-12-11', [0, 0x12, 0x34]))).toEqual(['0135.2026-12-11']);
  });
  it('finds a fork build and a dirty trunk build', () => {
    expect(firmwareVersions(img([1], '0461.0.7b19a51', [0]))).toEqual(['0461.0.7b19a51']);
    expect(firmwareVersions(img([1], '0135.2026-12-11+5#1', [0]))).toEqual(['0135.2026-12-11+5#1']);
  });
  it('ignores text without a terminating zero, or glued to other text', () => {
    expect(firmwareVersions(img('0135.2026-12-11', [0x41]))).toEqual([]);
    expect(firmwareVersions(img('x0135.2026-12-11', [0]))).toEqual([]);
  });
  it('lists each string once', () => {
    expect(firmwareVersions(img('0135.2026-12-11', [0], '0136.2026-12-11', [0], '0135.2026-12-11', [0])))
      .toEqual(['0135.2026-12-11', '0136.2026-12-11']);
  });
});
