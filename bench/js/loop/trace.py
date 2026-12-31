#!/usr/bin/env python3
"""The machine code that bytecodes really execute, one by one, from jsbench built with --symbols.

    cc -O1 -o /tmp/step bench/js/loop/step.c
    trace.py JSBENCH script.js [SKIP] [N]      N bytecodes after the first SKIP that hot_run fetches

Prints each instruction and the length of each bytecode's path. Code outside hot_run shows as [call]."""
import os, re, subprocess, sys
if len(sys.argv) < 3: sys.exit(__doc__)
exe = os.path.abspath(sys.argv[1]); skip = sys.argv[3] if len(sys.argv) > 3 else '3000'; want = int(sys.argv[4]) if len(sys.argv) > 4 else 3
for s in (l.split() for l in subprocess.check_output(['nm', '-S', exe], text=True).splitlines()):
    if len(s) != 4 or 'engine_js.hot_run_' not in s[3]: continue
    a = int(s[0], 16); z = a + int(s[1], 16)
    asm = subprocess.check_output(['objdump', '-d', '--no-show-raw-insn', f'--start-address={a}', f'--stop-address={z}', exe], text=True)
    code = {int(m[1], 16): re.sub(r'<.*', '', m[2]).strip() for m in re.finditer(r'^\s*([0-9a-f]+):\s+(.*)$', asm, re.M)}
    fetch = next(x for x, t in code.items() if re.match(r'mov\s+(0x0)?\(%r\w+,%r\w+,4\),%\w+', t))
    # Only one of the instances runs in this mode; the others never get to the fetch.
    r = subprocess.run(['/tmp/step', hex(fetch), skip, '2500', exe, '1', sys.argv[2]], capture_output=True, text=True)
    if r.returncode or not r.stdout: continue
    n = done = 0; away = False
    for x in (int(l, 16) for l in r.stdout.split()):
        if x == fetch:
            if n: print(f'--- {n} instructions'); done += 1
            n = 0
            if done == want: break
        n += 1
        if x in code: print(f'{x:x}  {code[x]}'); away = False
        elif not away: print('   [call]'); away = True
    break
