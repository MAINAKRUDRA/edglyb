"""Difference of paired differences. Enough independent work to avoid the
density backoff. Each operation overwrites a local, not the loop state."""
import sys, tempfile, subprocess, statistics as st
from pathlib import Path
src = '''(()=>{const abs=Math.abs, a=[1];return ()=>{let t=0,x=0;
for(let i=0;i<50000;i++){t+=1;t^=3;t+=2;t^=7;t+=4;t^=1;t+=5;t^=2;t+=6;t^=3;t+=7;t^=4;t+=8;t^=5;t+=9;t^=6; OP }
return t}})()'''
cases={'control':'','helper':'x=-i;', 'builtin':'x=abs(i);','numeric':'x=i%(-7);','memory':'x=a[i+2];'}
data={n:[] for n in cases}
with tempfile.TemporaryDirectory() as d:
 p=Path(d)/'case.js'
 for rep in range(7):
    for n in (list(cases) if rep%2==0 else list(cases)[::-1]):
        p.write_text(src.replace('OP',cases[n]))
        row=list(map(int,subprocess.check_output([sys.argv[1],'baseline',p,'10']).split()))
        data[n].append(row)
 for n,r in data.items():
    plain,native=[st.median(x[i]/50000 for x in r) for i in [1,2]]
    extra=st.median((x[2]-y[2]-x[1]+y[1])/50000 for x,y in zip(r,data['control']))
    print(n,round(plain,2),round(native,2),round(extra,2),r[0][8:12])
