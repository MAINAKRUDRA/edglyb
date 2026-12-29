import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import parse


class LanguageTests(unittest.TestCase):
    def test_missing_test_inventory_is_not_a_clean_parse(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(parse, 'OUT', Path(tmp)), \
                patch.object(parse, 'run', return_value=[]) as run:
            suite = Path(tmp)
            for name in [None, 'helper_FIXTURE.js']:
                if name:
                    (suite / name).write_text('')
                with self.assertRaisesRegex(ValueError, 'no .*tests'):
                    parse.language('0/1', suite)
            run.assert_not_called()
            (suite / 'case.js').write_text('/*---\nflags: [onlyStrict]\n---*/\n1;')
            run.return_value = ['ok']
            self.assertFalse(parse.language('0/1', suite))
            self.assertEqual(len(run.call_args.args[0]), 1)
