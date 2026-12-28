import json
from pathlib import Path
import tempfile
import unittest

import summary


class SummaryTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        for i in range(4):
            self.shard(i, {'pass': 1})

    def shard(self, i, counts, failures=None):
        data = dict(pin=summary.run.PIN, shard=f'{i}/4', paths=['.'], full=True,
                    directories={'.': counts}, failures=failures or [])
        (self.folder / f'shard-{i}.json').write_text(json.dumps(data))

    def test_empty_shard_cannot_raise_the_pass_rate(self):
        self.shard(2, {})
        with self.assertRaisesRegex(ValueError, 'shard 2'):
            summary.summarize(self.folder)
        self.assertFalse((self.folder / 'combined.json').exists())

    def test_failure_counts_cannot_cancel_across_shards(self):
        self.shard(0, {'fail': 1})
        self.shard(1, {'pass': 1}, [['a.js', 'strict', 'error', 1]])
        with self.assertRaisesRegex(ValueError, 'shard 0'):
            summary.summarize(self.folder)

    def test_all_failing_shard_is_complete(self):
        self.shard(0, {'fail': 1}, [['a.js', 'strict', 'error', 1]])
        self.assertEqual(summary.summarize(self.folder), 1)
        self.assertIn('75.00%', (self.folder / 'rates.md').read_text())
