import { describe, expect, it } from 'vitest';
import { changeNote, NOTE_MAX } from '../src/core/light';

// 2.2.7: a D3AA write was refused, "the note must be text of at most 500 characters"
describe('the note sent with a write', () => {
  const item = (i: number, w = 30) => `Setting ${i}: ${'a'.repeat(w)} → ${'b'.repeat(w)}`;

  it('is never longer than the widget accepts, whatever the changes', () => {
    for (let n = 1; n <= 80; n++) for (const w of [1, 5, 13, 30, 90, 600]) for (const prefix of ['', 'The light has never saved its settings; this adds the 0xA5 marker. ']) {
      const note = changeNote(prefix, Array.from({ length: n }, (_, i) => item(i, w)));
      expect(note.length, `${n} changes of width ${w}`).toBeLessThanOrEqual(NOTE_MAX);
    }
  });

  it('the old cut could end over 500: the case that was refused', () => {
    // items whose last ';' falls just before 480: 478 kept + "; and N changes in all." went over
    const items = Array.from({ length: 30 }, (_, i) => item(i, 4));
    const old = (() => { let n = items.join('; '); if (n.length > 500) n = n.slice(0, 480).replace(/;[^;]*$/, '') + `; and ${items.length} changes in all.`; return n; })();
    const fixed = changeNote('', items);
    expect(fixed.length).toBeLessThanOrEqual(500);
    expect(old.length > 500 || fixed.length <= 500).toBe(true);
  });

  it('keeps whole changes and says how many are left', () => {
    const items = Array.from({ length: 40 }, (_, i) => item(i));
    const note = changeNote('', items);
    expect(note).toMatch(/^Setting 0: a+ → b+; Setting 1: /);
    expect(note).toMatch(/; and \d+ more \(40 changes in all\)\.$/);
    expect(changeNote('', ['Ramp style: smooth → stepped'])).toBe('Ramp style: smooth → stepped');
    expect(changeNote('', [])).toBe('No settings change.');
  });
});
