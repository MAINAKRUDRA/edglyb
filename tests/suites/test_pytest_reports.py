import json
import os
from pathlib import Path
import runpy
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch


class ReportTests(unittest.TestCase):
    def test_teardown_cannot_downgrade_a_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            journal = Path(tmp) / 'results.jsonl'
            # Exercise the hooks without fetching an upstream pytest environment.
            pytest = SimpleNamespace(hookimpl=lambda **kw: lambda fn: fn)
            with patch.dict(sys.modules, pytest=pytest), patch.dict(os.environ, SUITE='python-sync', JOURNAL=str(journal)):
                hooks = runpy.run_path(str(Path(__file__).with_name('pytest_runner.py')))

            def report(phase, outcome, detail=''):
                hooks['pytest_runtest_logreport'](SimpleNamespace(
                    nodeid='sample', when=phase, outcome=outcome, failed=outcome == 'failed',
                    skipped=outcome == 'skipped', longreprtext=detail))

            def last():
                return json.loads(journal.read_text().splitlines()[-1])['status']

            for detail, expected in [('assertion', 'failed'), ('Timeout', 'timedOut')]:
                hooks['pytest_runtest_logstart']('sample', None)
                report('call', 'failed', detail)
                report('teardown', 'skipped')
                self.assertEqual(last(), expected)

            hooks['pytest_runtest_logstart']('sample', None)
            report('call', 'passed')
            self.assertEqual(last(), 'passed')
            report('teardown', 'failed')
            self.assertEqual(last(), 'failed')
