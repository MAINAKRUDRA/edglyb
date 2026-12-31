"""User instructions of whole page loads, for comparing builds and modes.

    python3 bench/js/instructions.py main=/path/a off=/path/b on=/path/b:baseline [--only prop_mono,vdom]

Each kernel of tiergap runs a fixed number of calls in one `eval` of a page,
in the browser itself, and perf counts the process tree. Two runs of one
binary agree to about 0.2%, on hosts where time does not resolve 10%. The
answers of all columns are compared. Measure in the browser, not in jsbench:
the compiler treats the same source differently in a program of that size.
Needs perf and `sysctl kernel.perf_event_paranoid=1`.
"""
import concurrent.futures, math, os, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CALLS = dict(prop_mono=30, prop_poly=30, call_fn=20, call_method=30, closure=40, alloc=30, array_iter=80, array_hof=40,
             spread=10, try_catch=30, vdom=30, richards=20, deltablue=10, search_regex=3, search_includes=3, search_loop=4,
             strings=20, map_set=60, json=40, num_loop=20, num_dense=20)

def page(name, directory):
    source = (ROOT/'tiergap/kernels.js').read_text().split('const K =')[0]
    fixture = ''
    if name in ('richards', 'deltablue'):
        fixture = ('function BenchmarkSuite(){} function Benchmark(){} function alert(m){throw Error(m)}\n' +
                   (ROOT/f'fixtures/{name}.js').read_text())
    path = Path(directory)/f'{name}.html'
    path.write_text(f'<title>x</title><script>{fixture}</script><script>document.title=String((()=>{{{source}\n'
                    f'const f=F.{name}();let v;for(let i=0;i<{CALLS[name]};i++)v=f();return v}})())</script>')
    return path

def count(binary, mode, path):
    run = subprocess.run(['perf', 'stat', '-x,', '-e', 'instructions:u', binary, 'eval', f'file://{path}',
                          '--wait-until', 'load', '--script', 'document.title'], env=dict(os.environ, BLOOD_JS_JIT=mode),
                         capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=60)
    lines = [l for l in run.stderr.splitlines() if 'instructions' in l]
    return int(lines[0].split(',')[0]), run.stdout.strip()

if __name__ == '__main__':
    args = sys.argv[1:]
    names = list(CALLS)
    if '--only' in args:
        at = args.index('--only'); names = args[at+1].split(','); del args[at:at+2]
    columns = []
    for arg in args:
        label, _, rest = arg.partition('=')
        binary, _, mode = rest.partition(':')
        columns.append((label, binary, mode or '0'))
    with tempfile.TemporaryDirectory() as d, concurrent.futures.ThreadPoolExecutor(4) as pool:
        pages = {n: page(n, d) for n in names}
        cells = {(n, c[0]): pool.submit(count, c[1], c[2], pages[n]) for n in names for c in columns}
        print('|Kernel|' + '|'.join(c[0] for c in columns) + '|\n|---|' + '---:|'*len(columns))
        sums = [0.0]*len(columns)
        for n in names:
            row = [cells[n, c[0]].result() for c in columns]
            assert len({answer for _, answer in row}) == 1, (n, row)
            ratios = [r[0]/row[0][0] for r in row]
            sums = [s+math.log(r) for s, r in zip(sums, ratios)]
            print(f'|{n}|{row[0][0]/1e6:.0f}M|' + '|'.join(f'{r:.3f}' for r in ratios[1:]) + '|', flush=True)
        print('|geometric mean|1|' + '|'.join(f'{math.exp(s/len(names)):.4f}' for s in sums[1:]) + '|')
