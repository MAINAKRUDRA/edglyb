"""Generate a private counting interpreter for jsbench only. Run at repo root."""
from pathlib import Path
import subprocess
p=Path('pkg/engine/js/baseline.blood')
b=Path('bench/js/baseline.blood')
src=p.read_text()
bench=b.read_text()
interp=Path('pkg/engine/js/interpreter.blood').read_text()
body=interp[interp.index('priv fn unwind_frames'):interp.index('priv fn dispatch(')]
start=interp.index('priv fn dispatch_mode<T>(')
body+=interp[start:interp.index('\n}',start)+2].replace('dispatch_mode<T>(', 'dispatch(').replace('std.mem.same_type<T,u8>()','false').replace('std.mem.same_type<T,u16>()','false')
body=body.replace('unwind_frames(mut rt: Runtime','count_frames(mut counts:[u64], mut rt: Runtime').replace('dispatch(mut rt: Runtime','count_body(mut counts:[u64], mut rt: Runtime').replace('try dispatch(mut rt,','try count_body(mut counts,mut rt,')
body=body.replace('op = ins & 127','''op = ins & 127
        let bucket = if op == RARE { (ins>>8)&255 } else { op }
        counts[bucket] += 1''')
try:
    p.write_text(src+'\n'+body+'''
pub fn count_script(mut rt:Runtime,f:Value,mut counts:[u64]) needs { jsjit.RunGenerated } fails { Throw } {
    let top = rt.top
    let realm = rt.realm
    rt.depth += 1
    defer { rt.depth -= 1; rt.top = top; rt.realm = realm; rt.frames.truncate(0); rt.handlers.truncate(0) }
    let _ = rt.push(f)
    let _ = rt.push(UNDEFINED)
    baseline_start(mut rt,top)?
    let _ = count_frames(mut counts,mut rt,0,0)?
}
''')
    b.write_text(bench.replace('let info = rt.funcs','''let counts = Vec.filled<u64>(256,0)
        js.count_script(mut rt,f,mut counts)?
        for k in 0..counts.len() {
            if counts[k] != 0 { std.sys.Stdio.write_out("$k ${counts[k]}\\n")? }
        }
        let info = rt.funcs'''))
    subprocess.run(['blood','build','jsbench.main','-o','/tmp/countbench'],check=True)
finally:
    p.write_text(src)
    b.write_text(bench)
