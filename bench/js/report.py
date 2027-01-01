"""Summarize paired all.py JSONL files: report.py BEFORE_PREFIX AFTER_PREFIX REPEATS."""
import json, statistics, sys
from pathlib import Path

def read(prefix):
    return [dict((row[0], row[1:]) for row in map(json.loads, Path(f'{prefix}.{i}').read_text().splitlines()))
            for i in range(1, int(sys.argv[3])+1)]

a, b = read(sys.argv[1]), read(sys.argv[2])
median = statistics.median
gm = statistics.geometric_mean
ratios, controls, speedups = [], [], []
ops = size = build = 0
print('| Kernel | Old I | New I | Native tier | × I | Jitless | Node | Native % | Exits/k | Calls | Returns |')
print('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for name in b[0]:
    stats = [r[name][0] for r in b]
    old = [r[name][0][0] for r in a]
    i, t, ns, k, length, attempts, ret, unsupported, guard, heap, poll, cold, calls, returns = map(median,zip(*stats))
    jitless, node = [median(r[name][index] for r in b) for index in (2,3)]
    misses = unsupported + guard + heap + poll
    total = attempts + cold
    assert total and k
    ratios.append(i/median(old))
    controls.append(old[1]/old[0])
    speedups.append(i/t)
    ops += k
    size += length
    build += ns
    print(f'|{name}|{median(old)}|{i}|{t}|{i/t:.2f}|{jitless:.0f}|{node:.0f}|{100*(attempts-misses)/total:.2f}|{1000*misses/total:.2f}|{calls}|{returns}|')
print(f'\nGeometric mean speedup {gm(speedups):.3f}×. Plain interpreter time ratio new/old {gm(ratios):.3f}, A/A second/first {gm(controls):.3f}.')
print(f'{ops} static ops; {size/ops:.1f} bytes/op, {build/ops:.1f} ns/op.')
