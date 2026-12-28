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

            def collect(name, report):
                out = root / name
                result = subprocess.run([sys.executable, 'tools/fleet', '--no-update', '--out', str(out),
                                         '--', sys.executable, '-c', f'print({json.dumps(report)!r})'],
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
