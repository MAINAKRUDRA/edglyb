"""python3 run.py ops.js label=BIN:MODE:TUNING ... : instructions of one operation, less those of the empty loop."""
import sys, re, json, subprocess, os, tempfile, concurrent.futures as cf
src = open(sys.argv[1]).read(); cols = []
for a in sys.argv[2:]:
    l, r = a.split('=', 1); b, m, t = (r.split(':') + ['', ''])[:3]; cols.append((l, b, m or '0', t))
names = [json.loads(x) for x in re.findall(r'^F\[(".*?")\]', src, re.M)]
d = tempfile.mkdtemp(); page = os.path.join(d, 'p.html'); open(page, 'w').write('<!doctype html><body><script>' + src + '</script></body>')
def count(c, n, reps):
    env = dict(os.environ, BLOOD_JS_JIT=c[2], BLOOD_JS_TIER=c[3])
    s = f"(__tg.prepare({json.dumps(n)}), __tg.once({json.dumps(n)}, 5), {reps} ? __tg.once({json.dumps(n)}, {reps})[1] : 0)"
    p = subprocess.run(['perf', 'stat', '-x,', '-e', 'instructions:u', '--', c[1], 'eval', 'file://' + page, '--wait-until', 'load', '--script', s, '--json'], env=env, capture_output=True, text=True, stdin=subprocess.DEVNULL)
    return int([l for l in p.stderr.splitlines() if 'instructions' in l][0].split(',')[0]), json.loads(p.stdout).get('data')
def cell(c, n):
    a, _ = count(c, n, 0); b, v = count(c, n, 20); return (b - a) / 200000, v
with cf.ThreadPoolExecutor(6) as ex:
    f = {(c[0], n): ex.submit(cell, c, n) for n in names for c in cols}
    base = {c[0]: f[c[0], 'empty'].result()[0] for c in cols}
    print('| operation | ' + ' | '.join(c[0] for c in cols) + ' |\n|---|' + '---:|' * len(cols))
    for n in names:
        r = [f[c[0], n].result() for c in cols]
        ok = '' if len({str(x[1]) for x in r}) == 1 or n == 'Math.random' else ' DIFFER ' + str([x[1] for x in r])
        print(f'| {n} | ' + ' | '.join(f'{x[0] - (0 if n == "empty" else base[c[0]]):.0f}' for x, c in zip(r, cols)) + f' |{ok}', flush=True)
