#!/usr/bin/env python3
"""Give every function that can reach JavaScript the row `needs { jsjit.RunGenerated }`.

Run it from the repository root, with the pinned `blood` on PATH:

    python3 tools/thread-generated.py

It fixes the tree or names what it could not fix, and exits 1 then. Running it
on a tree that is already right changes nothing. docs/generated-code-permission.md
has the rules it applies and what to do about the cases it reports.

    --check    change nothing; list what lacks a row (exit 1 if anything does)
"""
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import subprocess
import sys

SERVICE = 'jsjit.RunGenerated'
OFF = 'provide { jsjit.RunGenerated.Off } {'
ROOTS = ('pkg', 'tests', 'bench')
TABLE = Path('pkg/engine/js/native_modules.blood')
DECL = re.compile(r'^(?:@[\w().,: ]+ )*(?:(?:pub|priv) )?fn ([\w.]+)|^test ("(?:[^"\\]|\\.)*")')
counts = Counter()
problems = {}


def blood(*args):
    run = subprocess.run(['blood', *args], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    return run.returncode, run.stdout


def problem(where, why):
    problems.setdefault(str(where), why)


def sources():
    return [p for root in ROOTS for p in sorted(Path(root).rglob('*.blood'))
            if '.blood/' not in str(p) and 'node_modules' not in p.parts]


def providers():
    """Matches a function that wires a layer of the service: it needs no row, and neither do its callers."""
    names = {name for p in sources() for name in
             re.findall(r'^(?:(?:pub|priv) )?layer ([\w.]+)[^\n]*?: (?:jsjit\.)?RunGenerated\b', p.read_text(), re.M)}
    return re.compile(r'provide \{[^{}]*(?<![\w])(?:' + '|'.join(map(re.escape, sorted(names))) + r')(?![\w.])')


def register_natives():
    """Turn `NativeMod { f: x }` into the tag the static match has for `x`, and let the match see it."""
    arms = re.findall(r'^        \.(\w+) => (?:([\w.]+)\.)?(\w+)\(mut rt, id, base, argc\)', TABLE.read_text(), re.M)
    tags = {fn: tag for tag, _, fn in arms}
    outside = {(space, fn) for _, space, fn in arms if space}
    for path in sources():
        text = path.read_text()
        engine = path.parts[:2] == ('pkg', 'engine')
        space = re.search(r'^namespace (\S+)', text, re.M)

        def tag(m):
            if '//' in m[1]:
                return m[0]
            if engine and 'test' not in path.name and m[3] not in tags:
                problem(f'{path}: {m[3]}', 'a new native module: add a variant and an arm for it to ' + str(TABLE))
                return m[0]
            counts['registration'] += 1
            return m[1] + m[2] + (f'.{tags[m[3]]}' if m[3] in tags else f'.Custom({m[3]})')

        def show(m):
            return 'pub ' + m[1] if (space[1], m[2]) in outside else m[0]
        new = text if path == TABLE else re.sub(r'^(.*?)((?:js\.)?NativeMod) \{\s*f:\s*(\w+)\s*\}', tag, text, flags=re.M)
        if engine and space:
            new = re.sub(r'^priv (fn (\w+)\()', show, new, flags=re.M)
        if new != text:
            path.write_text(new)


def find(lines, line, name):
    """Index of the declaration `blood show` lists at `line`; its doc comment may come first."""
    for i in range(max(line - 1, 0), min(line + 400, len(lines))):
        m = DECL.match(lines[i])
        if m and (m[2] or name == m[1] or name.endswith('.' + m[1])):
            return i
        # An operation of a layer, or a method of a trait: indented, and cannot have a row.
        m = re.match(r'\s+(?:pub )?fn (\w+)', lines[i])
        if m and name.endswith('.' + m[1]):
            return None
    return None


def end_of(lines, i):
    """Index of the last line of the top-level declaration that begins at `i`."""
    j, sig = head(lines, i)
    rest = ''.join(lines[i:j+1])[len(sig):]
    if rest.count('{') and rest.count('{') == rest.count('}') and rest.rstrip().endswith('}'):
        return j
    return next(k for k in range(j + 1, len(lines)) if lines[k].startswith('}'))


def head(lines, i):
    """The line that opens the body, and the text of the declaration before the brace."""
    text, depth, quoted = '', 0, False
    for j in range(i, len(lines)):
        base = len(text)
        text += lines[j]
        at = base
        while at < len(text):
            c = text[at]
            if quoted:
                if c == '\\':
                    at += 1
                elif c == '"':
                    quoted = False
            elif c == '"':
                quoted = True
            elif text.startswith('//', at):
                break
            elif c in '([':
                depth += 1
            elif c in ')]':
                depth -= 1
            elif c == '{' and depth == 0:
                if re.search(r'\b(?:needs|fails)\s*$', text[:at]):
                    at = text.index('}', at)
                else:
                    return j, text[:at]
            at += 1
    raise ValueError('no body')


def give_row(lines, i):
    j, sig = head(lines, i)
    if SERVICE in sig:
        return False
    rest = ''.join(lines[i:j+1])[len(sig):]
    if re.search(r'\bneeds\s*\{', sig):
        sig = re.sub(r'\bneeds\s*\{\s*', lambda m: m[0] + SERVICE + ', ', sig, count=1)
    else:
        m = re.search(r'\bfails\s*\{[^}]*\}\s*$', sig)
        at = m.start() if m else len(sig)
        sig = sig[:at].rstrip() + ' needs { ' + SERVICE + ' } ' + sig[at:]
    lines[i:j+1] = (sig + rest).splitlines(True)
    counts['row'] += 1
    return True


def give_provider(lines, i):
    j, sig = head(lines, i)
    k = end_of(lines, i)
    if k == j:
        body = ''.join(lines[i:j+1])[len(sig):].rstrip()
        lines[i:j+1] = [sig + '{\n', '    ' + OFF + '\n', '   ' + body[1:-1].rstrip() + '\n', '    }\n', '}\n']
    else:
        lines.insert(k, '    }\n')
        lines.insert(j + 1, '    ' + OFF + '\n')
    counts['root'] += 1


def fix(places, change):
    """`places`: path -> {(line, name)} from the graph, or {(line, None)} from a diagnostic."""
    wired = providers()
    todo = []
    for path, refs in places.items():
        lines = path.read_text().splitlines(True)
        starts = set()
        for line, name in refs:
            if name is None:
                i = line - 1
                while i >= 0 and not DECL.match(lines[i]) and not re.match(r'(?:pub |priv )?(?:layer|impl|trait|service)\b', lines[i]):
                    i -= 1
                if i < 0 or not DECL.match(lines[i]):
                    problem(f'{path}:{line}', 'an operation of a layer, or a trait method, reaches JavaScript: neither '
                            'can carry a row. Make it a plain function, or go through an operation of the service')
                    continue
            else:
                i = find(lines, line, name)
            if i is not None:
                starts.add(i)
        before = list(lines)
        # A plain callback of a test or a probe wires its own provider, as a root does.
        plain = set(re.findall(r'\.Custom\((\w+)\)', ''.join(lines)))
        for i in sorted(starts, reverse=True):
            m = DECL.match(lines[i])
            j, sig = head(lines, i)
            if SERVICE in sig or wired.search(''.join(lines[i:end_of(lines, i)+1])):
                continue
            todo.append(f'{path}:{i+1}: {m[1] or m[2]}')
            root = not m[1] or m[1] == 'main' or m[1].startswith('bench_') or m[1] in plain
            give_provider(lines, i) if root else give_row(lines, i)
        if change and lines != before:
            path.write_text(''.join(lines))
            manifest = next(d / 'package.blood' for d in path.parents if (d / 'package.blood').exists())
            text = manifest.read_text()
            if 'name: "jsjit"' not in text:
                if 'deps: [' not in text:
                    problem(manifest, 'add `deps: [Dep { name: "jsjit" }]` by hand')
                    continue
                manifest.write_text(text.replace('deps: [', 'deps: [Dep { name: "jsjit" }, ', 1).replace(', \n', ',\n'))
                counts['dependency'] += 1
    return todo


def reach():
    """Every caller, at any distance, of a function that runs bytecode or uses the service."""
    seeds = {'js.dispatch'}
    places = defaultdict(set)
    for path in sources():
        text = path.read_text()
        space = re.search(r'^namespace (\S+)', text, re.M)
        if path.parts[:2] != ('pkg', 'engine') or not space or f'{SERVICE}.' not in text and 'fn dispatch(' not in text:
            continue
        lines, at = text.splitlines(), None
        for n, line in enumerate(lines, 1):
            if m := DECL.match(line):
                at = (n, m[1])
                if m[1] == 'dispatch' and space[1] == 'js':
                    places[path].add(at)
            elif re.match(r'(?:pub |priv )?(?:layer|service)\b', line):
                at = None
            if at and at[1] and re.search(re.escape(SERVICE) + r'\.[a-z]\w*\(', line):
                places[path].add(at)
                seeds.add(f'{space[1]}.{at[1]}')
    # About 1 GB each, so a few at a time.
    with ThreadPoolExecutor(3) as pool:
        graphs = list(pool.map(lambda seed: blood('show', '--callers', '--all', '--kind', 'calls', seed), sorted(seeds)))
    for code, out in graphs:
        if code:
            sys.exit(out)
        for name, path, line in re.findall(r'^  (.*?)  (\S+\.blood):(\d+) \(depth', out, re.M):
            places[Path(path)].add((int(line), name))
    return places


def refused(out):
    """Diagnostics about the service, and those the tool has no answer for."""
    places, other = defaultdict(set), []
    for msg in re.split(r'\n(?=\[)', out):
        first = msg.split('\n', 1)[0]
        at = re.search(r' at (\S+\.blood):(\d+)', first)
        if 'service_wiring' in first and f'needs `{SERVICE}`' in first and at:
            places[Path(at[1])].add((int(at[2]), None))
        elif 'second_class_closure' in first and 'declares `needs' in first:
            problem(at[0][4:] if at else first, 'a function with a row is stored as a plain `fn`, which would lose the '
                    'permission. A native: give its module a tag in ' + str(TABLE) + '. Another hook: wire '
                    '`' + OFF + ' .. }` inside it if no page script may run there, or make it an operation of the service')
        elif re.match(r'\[\w+\] ', first):
            other.append(first)
    return places, other


def generate(*args):
    run = subprocess.run([sys.executable, 'tools/idl/gen.py', *args], stdout=subprocess.PIPE,
                         stderr=subprocess.STDOUT, text=True)
    if run.returncode:
        problem(' '.join(['tools/idl/gen.py', *args]), run.stdout[-2000:])


def main():
    if sys.argv[1:] not in ([], ['--check']):
        sys.exit(__doc__)
    if sys.argv[1:]:
        missing = fix(reach(), False)
        print('\n'.join(missing) or 'every function that reaches JavaScript has its row')
        sys.exit(bool(missing))
    # The IDL output comes first: its rows follow tools/idl/effects.txt, which is recorded again below.
    generate()
    register_natives()
    fix(reach(), True)
    while not problems:
        code, out = blood('check', '--all-errors')
        if not code:
            break
        places, other = refused(out)
        if not fix(places, True):
            for msg in other or ([] if problems else [out]):
                problem(msg, 'not about this service, or not something this tool can fix')
    if not problems:
        subprocess.run([sys.executable, 'tools/idl/effects.py'], check=True)
        generate('--check')
    print(', '.join(f'{n} {what}(s) added' for what, n in counts.items()) or 'nothing to add')
    if problems:
        print('\nCould not fix:')
        for where, why in problems.items():
            print(f'  {where}\n    {why}')
        sys.exit(1)


if __name__ == '__main__':
    main()
