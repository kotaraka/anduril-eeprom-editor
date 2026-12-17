#!/usr/bin/env python3
"""Compare Loneoceans' published .hex files with our builds, byte for byte."""
import os, re, sys, glob

def load(path):
    mem, base = {}, 0
    for line in open(path):
        line = line.strip()
        if not line.startswith(':'): continue
        b = bytes.fromhex(line[1:]); n, addr, typ = b[0], (b[1] << 8) | b[2], b[3]
        data = b[4:4 + n]
        if typ == 0:
            for i, v in enumerate(data): mem[base + addr + i] = v
        elif typ == 2: base = int.from_bytes(data, 'big') << 4
        elif typ == 4: base = int.from_bytes(data, 'big') << 16
    return mem

def blob(mem):
    if not mem: return b''
    top = max(mem) + 1
    return bytes(mem.get(i, 0xff) for i in range(top))

theirs_dir, ours_dir = sys.argv[1], sys.argv[2]
ours = {os.path.basename(p)[len('anduril.'):-4]: p for p in glob.glob(ours_dir + '/anduril.*.hex')}
rows = []
for p in sorted(glob.glob(theirs_dir + '/*.hex')):
    f = os.path.basename(p)
    m = re.match(r'anduril\.(.+?)(?:-hwid(\d{4}))?-(\d{4}-\d{2}-\d{2})\.hex$', f)
    if not m: rows.append((f, '?', 'unrecognised name')); continue
    name, date = m.group(1), m.group(3)
    o = ours.get(name)
    if not o: rows.append((f, date, 'no build of ours named ' + name)); continue
    a, b = load(p), load(o)
    A, B = blob(a), blob(b)
    if a == b:
        rows.append((f, date, 'IDENTICAL (%d bytes)' % len(a))); continue
    diffs = [i for i in range(max(len(A), len(B))) if (A[i:i+1] or b'\xff') != (B[i:i+1] or b'\xff')]
    # show differing runs with ASCII context (version string shows up as text)
    runs, start = [], diffs[0]
    for x, y in zip(diffs, diffs[1:] + [None]):
        if y is None or y > x + 4: runs.append((start, x)); start = y
    desc = []
    for s, e in runs[:6]:
        ctx = lambda X: X[max(0, s-8):e+9]
        desc.append('0x%04x-0x%04x theirs %r ours %r' % (s, e, ctx(A), ctx(B)))
    rows.append((f, date, 'DIFFERENT: sizes %d vs %d, %d bytes differ in %d places; %s' % (len(a), len(b), len(diffs), len(runs), ' | '.join(desc))))
for r in rows: print(' | '.join(r))
