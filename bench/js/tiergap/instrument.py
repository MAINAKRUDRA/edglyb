"""Count instruction fetches by ambient permission, in a disposable checkout only.

Run once from the root of the copy, build it, then `node bench/js/tiergap/permission.mjs BIN cuts.json`.
Never time such a build.
"""
from pathlib import Path
import json


def replace(path, old, new):
    p = Path(path)
    text = p.read_text()
    assert text.count(old) == 1, (path, old)
    p.write_text(text.replace(old, new))


# Site 0 is the page's provider, 1 is Off. Every other place that provides Off outside tests gets its
# own number, so the label is the innermost refusing provider and not a guess from the stack depth.
sites = ['Page', 'Off']
for root in ('pkg/app', 'pkg/engine'):
    for path in sorted(Path(root).rglob('*.blood')):
        lines = path.read_text().splitlines(True)
        name = None
        for i, line in enumerate(lines):
            if line.startswith('test '):
                name = None
            elif ' fn ' in ' ' + line and not line[0].isspace():
                name = line.split('fn ')[-1].split('(')[0]
            if name and 'provide { jsjit.RunGenerated.Off }' in line:
                sites.append(f'{path}:{name}')
                lines[i] = line.replace('RunGenerated.Off', f'RunGenerated.Count({len(sites)-1})')
        if ''.join(lines) != path.read_text():
            path.write_text(''.join(lines))
Path('cuts.json').write_text(json.dumps(sites))

service = Path('pkg/engine/js/generated.blood')
text = service.read_text()
off = text[text.index('pub layer RunGenerated.Off'):]
off = off[:off.index('\n}\n') + 3]
text = text.replace('service RunGenerated {', 'service RunGenerated {\n    fn site() -> u64', 1)
text = text.replace('layer RunGenerated.Off: RunGenerated {', 'layer RunGenerated.Off: RunGenerated {\n    fn site() -> u64 { 1 }', 1)
text += '\n' + off.replace('RunGenerated.Off:', 'RunGenerated.Count(id: u64):').replace(
    ': RunGenerated {', ': RunGenerated {\n    fn site() -> u64 { id }').replace('RunGenerated.Off', 'RunGenerated.Count(id)')
service.write_text(text)
replace('pkg/app/generated.blood', 'needs { jsjit.PageProcess, Machine } {', 'needs { jsjit.PageProcess, Machine } {\n    fn site() -> u64 { 0 }')

replace('pkg/engine/js/runtime.blood', 'pub linear struct Runtime {',
        'pub linear struct Runtime {\n    pub ops_by_site: Vec<u64> = []')
replace('pkg/engine/js/interpreter.blood', '''    let first = true
    loop {
''', '''    let first = true
    let site = jsjit.RunGenerated.site()
    while rt.ops_by_site.len() <= site { rt.ops_by_site.push(0) }
    loop {
''')
# A fetch by the loop, whether it is an ordinary one or a step on behalf of compiled code.
replace('pkg/engine/js/interpreter.blood', '        let ins = 0u32\n', '        rt.ops_by_site[site] += 1\n        let ins = 0u32\n')
replace('pkg/app/cdp_commands.blood', '            "Blood.getJitStats"', r'''            "Blood.counts" => {
                let sums: Vec<u64> = []
                for i in 0..p.runtimes.len() {
                    for j in 0..p.runtimes[i].ops_by_site.len() {
                        if j == sums.len() { sums.push(0) }
                        sums[j] += p.runtimes[i].ops_by_site[j]
                    }
                }
                .Some("{\"counts\":${std.json.encode(sums)}}")
            }
            "Blood.getJitStats"''')
