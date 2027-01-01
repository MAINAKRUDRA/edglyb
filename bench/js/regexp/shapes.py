"""The record search of tiergap (20,000 records, name or code or some tag) with patterns of every form, and String methods
over the same records, in the real browser: user instructions and cycles of one call, as in kernels.py. What compiled
code searches itself (plain text) is the first row; the others go through rx_test and quick_replace.

    BLOOD_JS_JIT=baseline python3 bench/js/regexp/shapes.py 5 trunk=/tmp/trunk/bin/blood-browser same=... new=...
"""
import http.server
import subprocess
import sys
import threading
from pathlib import Path

root = Path(__file__).resolve().parents[1]
n, browsers = int(sys.argv[1]), [x.split('=', 1) for x in sys.argv[2:]]
search = 'records.filter((r) => re.test(r.name) || re.test(r.code) || r.tags.some((t) => re.test(t))).length'
rows = {
    '/harbor/i': search, '/harb[ou]r/i': search, '/[x-z]/': search, r'/\d{5}$/': search, '/^(amber|birch) /': search,
    r'/(\w+) (\w+) 7/': search, '/harbor/iy': search,
    r'/ /g': "records.reduce((n, r) => n + r.name.replace(re, '-').length, 0)",
    r'/\d+/g': 'records.reduce((n, r) => n + r.name.replace(re, (d) => d.length).length, 0)',
    '/[ -]/': 'records.reduce((n, r) => n + r.name.split(re).length + r.code.split(re).length, 0)',
    r'/[a-z]+/g': 'records.reduce((n, r) => n + r.name.match(re).length, 0)',
}


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('content-type', 'text/html')
        self.end_headers()
        source = (root / 'tiergap/kernels.js').read_text()
        make = source[source.index('function makeRecords'):]
        self.wfile.write(('<!doctype html><script>' + make[:make.index('\n}\n') + 3] + 'const records = makeRecords(20000);</script>').encode())

    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()


def run(browser, pattern, body, times):
    script = f'(() => {{ const f = (re) => {body}; let s = 0; for (let i = 0; i < {times}; i++) s += f({pattern}); return String(s); }})()'
    done = subprocess.run(['perf', 'stat', '-x,', '-e', 'instructions:u,cycles:u', '--', browser, 'eval', f'http://127.0.0.1:{server.server_port}/',
                           '--wait-until', 'load', '--script', script], capture_output=True, text=True)
    counts = [int(l.split(',')[0]) for l in done.stderr.splitlines() if ',instructions' in l or ',cycles' in l]
    if len(counts) != 2:
        raise SystemExit(done.stdout[-300:] + done.stderr[-500:])
    return counts, done.stdout.strip()


for pattern, body in rows.items():
    sums, counts = set(), {}
    for times in (n + 2, 2) * 3:
        for label, browser in browsers:
            count, answer = run(browser, pattern, body, times)
            counts.setdefault((label, times), []).append(count)
            sums.add((times, answer))
    row = [[(min(c[i] for c in counts[l, n + 2]) - min(c[i] for c in counts[l, 2])) / n / 1e6 for i in (0, 1)] for l, _ in browsers]
    assert len(sums) == 2, sums
    print(f'{pattern:18}', *(f'| {l}: {r[0]:7.2f} M instructions {r[1]:6.1f} M cycles ({r[0] / row[0][0]:.3f}, {r[1] / row[0][1]:.3f})' for (l, _), r in zip(browsers, row)), flush=True)
