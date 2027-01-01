"""Turn tiergap --out from BLOOD_JS_JIT=profile into a per-site CSV.

The sample starts at the exit stub and stops in the next launcher in
the same driver. Timestamps are invariant TSC ticks, not CPU cycles.
"""
import csv
import json
import sys
from collections import Counter

reasons = ['return', 'unsupported', 'guard', 'memory', 'poll']
out = csv.writer(sys.stdout, lineterminator='\n')
out.writerow(['rep', 'kernel', 'pc', 'opcode', 'reason', 'exits', 'pairs', 'ticks', 'ticks_per_pair'])
totals = Counter()
for run in json.load(open(sys.argv[1]))['runs']:
    for name, result in run['kernels'].items():
        jit = result.get('jit')
        if not jit or not jit['after'].get('baselineSites'):
            continue
        previous = {(pc, op, reason): (count, samples, ticks)
                    for pc, op, reason, count, samples, ticks in jit['before']['baselineSites']}
        for pc, op, reason, count, samples, ticks in jit['after']['baselineSites']:
            old, paired, time = previous.get((pc, op, reason), (0, 0, 0))
            count, samples, ticks = count-old, samples-paired, ticks-time
            if count <= 0:
                continue
            label = reasons[reason] if reason < len(reasons) else 'overflow'
            out.writerow([run['rep'], name, pc, op, label, count, samples, ticks,
                          round(ticks/samples, 1) if samples else ''])
            totals[label, 'exits'] += count
            totals[label, 'pairs'] += samples
            totals[label, 'ticks'] += ticks
for label in reasons + ['overflow']:
    n = totals[label, 'pairs']
    if n:
        print(label, totals[label, 'exits'], n, round(totals[label, 'ticks']/n, 1), file=sys.stderr)
