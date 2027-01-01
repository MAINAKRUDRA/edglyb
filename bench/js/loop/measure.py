#!/usr/bin/env python3
"""User instructions per kernel call, or per operation, for builds of the browser (needs perf and perf_event_paranoid <= 1).

    measure.py old=PATH new=PATH                     every tiergap kernel, with ratios to the first build
    measure.py old=PATH on=PATH:baseline --ops       the table of single operations in ops.js
    measure.py old=PATH new=PATH:baseline+exit=0     BLOOD_JS_JIT and BLOOD_JS_TIER after the path
    measure.py x=PATH --count ADDRESS [--ops]        bytecodes instead: executions of ADDRESS, the instruction after
                                                     the load of rt.code[pc] in an interpreter without hot_run

One page load prepares a kernel, another also calls it; the difference over the calls is the cost of one. Counts repeat
to about 0.1%. Kernels run side by side: instruction counts don't mind, cycles would."""
import concurrent.futures as cf, http.server, json, math, os, re, subprocess, sys, threading
here = os.path.dirname(os.path.abspath(__file__)); js = os.path.dirname(here)
only = out = count = None; ops = False; builds = []; a = sys.argv[1:]
while a:
    x = a.pop(0)
    if x == '--ops': ops = True
    elif x == '--only': only = a.pop(0).split(',')
    elif x == '--out': out = a.pop(0)
    elif x == '--count': count = int(a.pop(0), 16)
    else:
        label, path = x.split('=', 1); path, _, mode = path.partition(':'); jit, _, tier = (mode or '0').partition('+')
        builds.append((label, os.path.abspath(path), jit, tier))
if not builds: sys.exit(__doc__)
files = {'/' + n: open(f'{js}/fixtures/{n}', 'rb').read() for n in ('richards.js', 'deltablue.js', 'react.js', 'react-dom.js')}
files['/kernels.js'] = open(here + '/ops.js' if ops else js + '/tiergap/kernels.js', 'rb').read()
html = (b'<!doctype html><meta charset="utf-8"><body><script>function BenchmarkSuite(){} function Benchmark(){} function alert(m){throw Error(m)}</script>'
        + b''.join(b'<script src="%s"></script>' % k.encode() for k in files) + b'</body>')
class Page(http.server.BaseHTTPRequestHandler):
    def do_GET(s):
        body = html if s.path == '/' else files.get(s.path, b'')
        s.send_response(200 if body else 404); s.send_header('content-type', 'text/html' if s.path == '/' else 'text/javascript')
        s.send_header('content-length', str(len(body))); s.end_headers(); s.wfile.write(body)
    def log_message(*_): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Page); threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_address[1]}/'
event = 'instructions:u' if count is None else f'mem:{0x555555554000 + count:#x}:x:u'
def run(build, name, calls):
    _, path, jit, tier = build
    p = subprocess.run(['setarch', '-R', 'perf', 'stat', '-x,', '-e', event, '--', path, 'eval', url, '--wait-until', 'load', '--script',
        f'(__tg.prepare("{name}"),__tg.once("{name}",{calls})[1])', '--json'], env={**os.environ, 'BLOOD_JS_JIT': jit, 'BLOOD_JS_TIER': tier}, capture_output=True, text=True, timeout=120)
    if p.returncode: raise SystemExit(f'{name}: {p.stderr[-300:]}')
    return int(next(l for l in p.stderr.splitlines() if ':u' in l).split(',')[0])
def cost(build, name):
    calls, repeats = (1, 1) if count is not None else (8, 2)
    best = lambda n: min(run(build, name, n) for _ in range(repeats))
    return (best(calls) - best(0)) / calls
names = [n for n in re.findall(r'^F\.(\w+) =', files['/kernels.js'].decode(), re.M) if not only or n in only or ops and n == 'empty']
with cf.ThreadPoolExecutor(8) as pool:
    jobs = {(n, b[0]): pool.submit(cost, b, n) for n in names for b in builds}; t = {n: {b[0]: jobs[n, b[0]].result() for b in builds} for n in names}
if out: json.dump(t, open(out, 'w'), indent=1)
labels = [b[0] for b in builds]; first = labels[0]
print(f'{"":18}' + ''.join(f'{l:>13}' for l in labels) + ('' if ops else ''.join(f'{l + "/" + first:>14}' for l in labels[1:])))
if ops:
    print(f'{"empty turn":18}' + ''.join(f'{t["empty"][l] / 20000:13.1f}' for l in labels))
    for n in names:
        if n != 'empty': print(f'{n[:-1]:18}' + ''.join(f'{(t[n][l] - t["empty"][l]) / 20000 / int(n[-1]):13.1f}' for l in labels))
else:
    for n in names: print(f'{n:18}' + ''.join(f'{t[n][l]:13.0f}' for l in labels) + ''.join(f'{t[n][l] / t[n][first]:14.3f}' for l in labels[1:]))
    if len(labels) > 1: print(f'{"geometric mean":18}' + ' ' * 13 * len(labels) + ''.join(f'{math.exp(sum(math.log(t[n][l] / t[n][first]) for n in names) / len(names)):14.3f}' for l in labels[1:]))
