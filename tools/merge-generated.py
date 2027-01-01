#!/usr/bin/env python3
"""Merge .blood files without the rows that thread-generated.py writes, which conflict with any change of their line.

As git's merge driver, in every checkout that merges across the permission:

    git config merge.rows.driver 'python3 tools/merge-generated.py %O %A %B %L %P'
    echo '*.blood merge=rows' >> "$(git rev-parse --git-common-dir)/info/attributes"

A file that merges as it is stays as it is. Otherwise the rows, and the providers around the bodies of tests and
roots, are taken off the three versions first. What still conflicts is a real conflict. Run
`python3 tools/thread-generated.py` after the merge: it puts back what was taken off.
"""
import importlib.util
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

spec = importlib.util.spec_from_file_location('thread_generated', Path(__file__).resolve().parent / 'thread-generated.py')
tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tool)
ROW = re.escape(tool.SERVICE)


def strip(text):
    """`text` as it would be without the tool. A provider somewhere inside a body was written by hand and stays."""
    lines = text.splitlines(True)
    for i in range(len(lines) - 1, -1, -1):
        m = tool.DECL.match(lines[i])
        if not m:
            continue
        try:
            n, text, code, at, end = tool.declaration(lines, i)
        except ValueError:
            continue
        # Lines only: the tool gives the provider and its closing brace one each.
        body = text[at+1:end].splitlines(True)
        if (m[2] or m[1] == 'main' or m[1].startswith('bench_')) and len(body) > 3 and not body[0].strip() \
                and body[1] == '    ' + tool.OFF + '\n' and body[-1] == '    }\n' \
                and tool.closing(code, code.index('{', code.index('}', at))) + 2 == end:
            text = text[:at+1] + body[0] + ''.join(body[2:-1]) + text[end:]
        sig = text[:at]
        for old, new in ((r'\s*\bneeds\s*\{\s*' + ROW + r'\s*\}', ''), (ROW + r'\s*,\s*', ''), (r'\s*,\s*' + ROW, '')):
            if m := re.search(old, code[:at]):
                sig = sig[:m.start()] + new + sig[m.end():]
                break
        lines[i:i+n] = (sig + text[at:]).splitlines(True)
    return ''.join(lines)


def merge(base, ours, theirs, size, name):
    run = ['git', 'merge-file', '--marker-size=' + size, '-L', 'ours', '-L', 'base', '-L', 'theirs']
    with tempfile.TemporaryDirectory() as folder:
        plain = Path(folder) / 'plain'
        shutil.copy(ours, plain)
        if not subprocess.run([*run, '-q', plain, base, theirs]).returncode:
            shutil.copy(plain, ours)
            return 0
        bare = []
        for k, f in enumerate((ours, base, theirs)):
            bare.append(Path(folder) / str(k))
            bare[k].write_text(strip(Path(f).read_text()))
        left = subprocess.run([*run, '-q', *bare]).returncode
        shutil.copy(bare[0], ours)
    print(f'{name}: merged without its rows' + (', and conflicts remain' if left else ''), file=sys.stderr)
    return int(left != 0)


if __name__ == '__main__':
    if len(sys.argv) != 6:
        sys.exit(__doc__)
    sys.exit(merge(*sys.argv[1:]))
