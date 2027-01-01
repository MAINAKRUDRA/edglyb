"""Copies this branch's regexp sources over those of a checkout of the tier trunk (origin/perf/js-tiers), threading the
trunk's service through: there every function that can throw says `needs { jsjit.RunGenerated }`.

    python3 bench/js/regexp/trunk.py ~/trunk-checkout

By hand, once: in quick.blood `Q_RX_STRING: u8 = 48` (47 is Q_SAME there) and the loop over its four names in find_quick;
in interpreter.blood `q == Q_REPLACE || q == Q_RX_STRING` in quick_call; the regexp lines of iterator.blood and
F_REGEXP_ITERATOR_NEXT in runtime.blood. `git cherry-pick` of the commits does the last two and conflicts on the others.
"""
import re
import sys
from pathlib import Path

here, there = Path(__file__).resolve().parents[3] / 'pkg/engine/js', Path(sys.argv[1]).expanduser() / 'pkg/engine/js'
NEEDS = 'needs { jsjit.RunGenerated }'


def thread(text):
    return re.sub(r'(priv fn|pub fn)([^\n]*?) fails \{ Throw \}',
                  lambda m: m[0] if 'needs {' in m[0] else f'{m[1]}{m[2]} {NEEDS} fails {{ Throw }}', text)


for name in ('regexp', 'regexp_compact', 'regexp_compile', 'regexp_exec', 'regexp_scan', 'regexp_tests'):
    (there / f'{name}.blood').write_text((here / f'{name}.blood').read_text())
for name in ('regexp_native', 'regexp_methods', 'regexp_direct'):
    text = thread((here / f'{name}.blood').read_text())
    if name == 'regexp_native':
        for old, new in [
            ('pub fn install_regexp(mut rt: Runtime) {', f'pub fn install_regexp(mut rt: Runtime) {NEEDS} {{'),
            ('NativeMod { f: rx_dispatch }', 'NativeMod { f: rx_dispatch, direct: 14 }'),
            ('priv fn rx_dispatch(mut rt: Runtime, id: u32, base: u32, argc: u32) -> bool {\n',
             'priv fn rx_dispatch(mut rt: Runtime, id: u32, base: u32, argc: u32) -> bool {\n'
             '    provide { jsjit.RunGenerated.Off } { rx_native(mut rt, id, base, argc) }\n}\n\n'
             f'priv fn rx_native(mut rt: Runtime, id: u32, base: u32, argc: u32) -> bool {NEEDS} {{\n'),
        ]:
            assert old in text, old
            text = text.replace(old, new)
    (there / f'{name}.blood').write_text(text)
