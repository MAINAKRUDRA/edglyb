#!/bin/bash
# starts.sh BIN: disassemble a stripped binary to BIN.dis and guess where its functions start (BIN.fde), from call
# targets and padding. calls.py and profile.py need it; a build with --symbols takes more than 30 GB. Seconds.
B=$1
[ -s "$B.dis" ] && [ "$B.dis" -nt "$B" ] || objdump -d --no-show-raw-insn "$B" > "$B.dis"
python3 - "$B" <<'P'
import re, sys
B = sys.argv[1]
starts, last, pad = set(), 0, False
fill = ('int3', 'nop', 'nopw', 'nopl', 'cs', 'data16', 'xchg')
for line in open(B + '.dis'):
    m = re.match(r' +([0-9a-f]+):\s+(\S+)\s*(\S*)', line)
    if not m:
        continue
    last = int(m[1], 16)
    if m[2] == 'call' and re.fullmatch('[0-9a-f]+', m[3]):
        starts.add(int(m[3], 16))
    if pad and m[2] not in fill:
        if last % 16 == 0:
            starts.add(last)
        pad = False
    if m[2] in ('ret', 'jmp', 'ud2', 'int3'):
        pad = True
    elif m[2] not in fill:
        pad = False
starts = sorted(starts)
open(B + '.fde', 'w').write('\n'.join(f'{a:x} {b:x}' for a, b in zip(starts, starts[1:] + [last])))
print(len(starts), 'functions')
P
