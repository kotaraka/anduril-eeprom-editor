#!/usr/bin/env python3
"""Loneoceans' published .hex vs our build of the same light.

usage: compare.py version THEIRS.hex        -> prints the embedded version string
       compare.py diff THEIRS.hex OURS.hex  -> one-line verdict
"""
import re, sys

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
    return bytes(mem.get(i, 0xff) for i in range(max(mem) + 1)) if mem else b''

def version(B):
    m = re.search(rb'(\d{4})\.([0-9A-Za-z.+#-]{3,30})\x00', B)
    return (m.group(1).decode(), m.group(2).decode()) if m else ('?', '?')

if sys.argv[1] == 'version':
    print(*version(blob(load(sys.argv[2]))))
    sys.exit()

a, b = load(sys.argv[2]), load(sys.argv[3])
A, B = blob(a), blob(b)
if a == b:
    print('IDENTICAL (%d bytes)' % len(a)); sys.exit()
n = max(len(A), len(B))
diffs = [i for i in range(n) if (A[i:i+1] or b'\xff') != (B[i:i+1] or b'\xff')]
first = diffs[0]
print('DIFFERENT: %d vs %d bytes, %d differ, first at 0x%04x (theirs %s / ours %s), versions %s / %s'
      % (len(a), len(b), len(diffs), first, A[first:first+8].hex(), B[first:first+8].hex(),
         '.'.join(version(A)), '.'.join(version(B))))
