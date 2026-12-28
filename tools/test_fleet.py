import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


class FleetTests(unittest.TestCase):
    def test_check_rows_before_publishing_totals(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'tools').mkdir()
            shutil.copy(Path(__file__).with_name('fleet'), root / 'tools/fleet')
            subprocess.run(['git', 'init', '-q'], cwd=root, check=True)
            subprocess.run(['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.org',
                            'commit', '--allow-empty', '-qm', 'fixture'], cwd=root, check=True)

            def collect(name, *reports):
                out = root / name
                hosts = ','.join(['local'] * len(reports))
                payloads = list(map(json.dumps, reports))
                emit = f"import sys; print({payloads!r}[int(sys.argv[-1].split('/')[0]) - 1])"
                result = subprocess.run([sys.executable, 'tools/fleet', '--no-update', '--out', str(out),
                                         '--hosts', hosts, '--', sys.executable, '-c', emit],
                                        cwd=root, capture_output=True, text=True)
                return result, (out / 'results.json').exists()

            row = dict(id='example', **{'pass': False})
            report = dict(total=1, passed=1, results=[row])
            result, saved = collect('invalid', report)
            self.assertIn('counts disagree', result.stderr)
            self.assertFalse(saved)
            for name, valid in [('rows', dict(report, passed=0)), ('aggregate', dict(total=1, passed=1))]:
                result, saved = collect(name, valid)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertTrue(saved)

            first = dict(total=1, passed=1, selected=2, results=[{'id': 'a', 'pass': True}])
            second = dict(first, results=[{'id': 'b', 'pass': True}])
            result, saved = collect('mismatch', first, dict(second, selected=3))
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('incompatible machines / corpora', result.stderr)
            self.assertFalse(saved)
            result, saved = collect('matching', first, second)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertTrue(saved)

            for name, bad, passed in [('string', {'id': 'a', 'pass': 'false'}, 1),
                                      ('missing', {'id': 'a'}, 0)]:
                with self.subTest(name=name):
                    result, saved = collect(name, dict(total=1, passed=passed, results=[bad]))
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn('boolean pass', result.stderr)
                    self.assertFalse(saved)
