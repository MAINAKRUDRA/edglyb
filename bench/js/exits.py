"""What one side exit costs, by the operation that takes it.

    python3 bench/js/exits.py JSBENCH [NAME...]

Each case is a counted loop with one operation the baseline tier leaves its
code for, against the same loop without it. Instructions (user, counted by
perf around the process) repeat to a fraction of a percent; nanoseconds do
not on a shared host, and are there for scale. Interpreter: the same loops
without the tier.
"""
import concurrent.futures, subprocess, sys, tempfile
from pathlib import Path

TURNS = 20000
# name: (setup, operation). `t` accumulates, `i` counts.
CASES = {
    'empty': ('', ''),
    'get miss': ('const os=[{x:1},{a:1,x:1},{b:1,x:1},{c:1,x:1},{d:1,x:1},{e:1,x:1},{f:1,x:1},{g:1,x:1}]', 't+=os[i&7].x;'),
    'get hit': ('const os=[{x:1},{x:1},{x:1},{x:1},{x:1},{x:1},{x:1},{x:1}]', 't+=os[i&7].x;'),
    'put miss': ('const os=[{x:1},{a:1,x:1},{b:1,x:1},{c:1,x:1},{d:1,x:1},{e:1,x:1},{f:1,x:1},{g:1,x:1}]', 'os[i&7].x=i;'),
    'put hit': ('const os=[{x:1},{x:1},{x:1},{x:1},{x:1},{x:1},{x:1},{x:1}]', 'os[i&7].x=i;'),
    'call pushed by driver': ('const f=Object.getOwnPropertyDescriptor({get x(){let a=1;if(a)a=2;return a}},"x").get', 't+=f();'),
    'call native': ('function f(){let a=1;if(a)a=2;return a}', 't+=f();'),
    'built-in': ('const m=new Map([[1,1]])', 't+=m.get(1);'),
    'switch': ('', 'switch(i&3){case 0:t+=1;break;case 1:t+=2;break;case 2:t+=3;break;default:t+=4}'),
    'negate': ('', 't+=-i;'),
    'typeof function': ('const f=()=>1', 'if(typeof f=="function")t+=1;'),
    'string compare': ('const a=["ab","cd"].join("-"),b=["ab","cd"].join("-")', 'if(a===b)t+=1;'),
    'concat': ('const a="ab"', 't+=(a+i).length;'),
    'break in try': ('', 'for(;;){try{t+=1;break}finally{t+=1}}'),
}

def run(engine, mode, path, calls):
    out = subprocess.run(['perf','stat','-x,','-e','instructions:u',engine,mode,path,str(calls)],
                         capture_output=True, text=True, check=True)
    count = next(int(l.split(',')[0]) for l in out.stderr.splitlines() if 'instructions' in l)
    ns, *stats = map(int, out.stdout.split())
    return count, ns, stats

def case(engine, name, directory):
    setup, op = CASES[name]
    path = Path(directory)/(name.replace(' ','-')+'.js')
    path.write_text(f"'use strict';(()=>{{{setup};return ()=>{{let t=0;for(let i=0;i<{TURNS};i++){{{op}}}return t}}}})()")
    row = []
    for mode in ['plain','native']:
        few, _, _ = run(engine, mode, path, 10)
        many, ns, stats = run(engine, mode, path, 60)
        row += [(many-few)/50/TURNS, ns/60/TURNS]
    exits = sum(stats[8:12])/60/TURNS
    return name, row, exits

if __name__ == '__main__':
    engine = str(Path(sys.argv[1]).resolve())
    names = sys.argv[2:] or list(CASES)
    if 'empty' not in names: names = ['empty']+names
    with tempfile.TemporaryDirectory() as d, concurrent.futures.ThreadPoolExecutor(4) as pool:
        rows = list(pool.map(lambda n: case(engine, n, d), names))
    base = rows[[r[0] for r in rows].index('empty')][1]
    print('|Operation|Interpreter instructions|Tier instructions|Interpreter ns|Tier ns|Exits per turn|\n|---|---:|---:|---:|---:|---:|')
    for name, row, exits in rows:
        d = row if name == 'empty' else [a-b for a, b in zip(row, base)]
        print(f'|{name}|{d[0]:.0f}|{d[2]:.0f}|{d[1]:.1f}|{d[3]:.1f}|{exits:.2f}|')
