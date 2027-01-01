import json,subprocess,os,sys,concurrent.futures as cf
B=sys.argv[1]; P='file://'+os.path.join(os.path.dirname(os.path.abspath(__file__)),'depth.html')
def ev(m,s):
    e=dict(os.environ,BLOOD_JS_JIT=m.split(':')[0],BLOOD_JS_TIER=m.split(':')[1])
    p=subprocess.run([B,'eval',P,'--wait-until','load','--script',s,'--json'],env=e,capture_output=True,text=True,stdin=subprocess.DEVNULL,timeout=90)
    try: return json.loads(p.stdout.strip().splitlines()[-1]).get('data')
    except Exception: return f'exit {p.returncode} '+(p.stdout+p.stderr)[:150]
names=json.loads(ev('0:','JSON.stringify(names)')); M=['0:','baseline:','baseline:heat=4','baseline:heat=1 exit=0']
def cell(n,m):
    v=ev(m,f'run({json.dumps(n)}, {2 if "event" in n else 6})')
    try: return json.loads(v)
    except Exception: return ['?',str(v)]
with cf.ThreadPoolExecutor(8) as ex:
    f={(n,m):ex.submit(cell,n,m) for n in names for m in M}; errs={}
    print('| path | '+' | '.join(M)+' |')
    for n in names:
        r=[f[n,m].result() for m in M]; print(f'| {n} | '+' | '.join(x[0] for x in r)+' |')
        for m,x in zip(M,r): errs.setdefault(x[1],[]).append(n+' '+m)
    for e,w in errs.items(): print(len(w),e[:160],w[:3])
