"""Report tiergap JSON using paired page-group repeats, not a ratio of sums."""
from statistics import geometric_mean as gm, median
import json
import sys

def compare(path):
    d = json.load(open(path))
    t = d['table']
    labels = [engine['label'] for engine in d['engines']]
    runs = {(run['label'],run['rep']):run['kernels'] for run in d['runs']}
    groups = d['groups']
    def ratio(a,b,names,key='steady'):
        return gm(t[n][a][key]/t[n][b][key] for n in names)
    def paired(a,b):
        values = [gm(runs[a,r][n]['steady']/runs[b,r][n]['steady'] for n in groups['page'])
                  for r in range(d['repeats'])]
        print(f'{a}/{b}: {ratio(a,b,groups["page"]):.3f}×; paired repeats '+
              ', '.join(f'{x:.3f}' for x in values)+f' (median {median(values):.3f}).')
    for n in t:
        assert all(t[n][l]['n']==d['repeats'] for l in labels), n
        assert len({c for l in labels for c in t[n][l]['checksum']})==1,n
    if 'old-AA' in labels:
        for a,b in [('old-AA','old-browser'),('permission','old-browser'),('step','permission'),('split','step'),('split','old-browser')]:
            paired(a,b)
        return
    paired('plain','old-browser')
    paired('baseline','plain')
    print('\n| Group | Engine | × Chrome | × jitless | first × Chrome |\n|---|---|---:|---:|---:|')
    for group,names in groups.items():
        for l in labels[:3]:
            print(f'|{group}|{l}|{ratio(l,"chrome",names):.3f}|{ratio(l,"chrome-jitless",names):.3f}|{ratio(l,"chrome",names,"first"):.3f}|')
    print('\n| Kernel | Old | Plain | Baseline | Chrome | Jitless | B/P | P/O | Exits/k | B/op | ns/op | Retired |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
    def delta(j,key):
        key='baseline'+key
        return j['after'][key]-j['before'][key]
    total_bytes=total_ops=total_ns=0
    for name,row in t.items():
        values = [row[l]['steady'] for l in labels]
        old,plain,base = values[:3]
        stats = [runs['baseline',r][name]['jit'] for r in range(d['repeats'])]
        def count(k): return sum(delta(j,k) for j in stats)
        exits=sum(count(k) for k in ('Unsupported','Guard','Memory','Poll'))
        attempts=count('Attempts')
        ops=count('Ops')
        total_bytes+=count('Bytes')
        total_ops+=ops
        total_ns+=count('CompileNs')
        print('|'+name+'|'+'|'.join(f'{x:.4f}' for x in values)+
              f'|{base/plain:.3f}|{plain/old:.3f}|{1000*exits/max(attempts,1):.2f}|{count("Bytes")/max(ops,1):.1f}|{count("CompileNs")/max(ops,1):.1f}|{count("Retired")}|')
    print(f'\nWeighted: {total_bytes/total_ops:.1f} bytes and {total_ns/total_ops:.1f} ns per static bytecode.')
for path in sys.argv[1:]:
    compare(path)
