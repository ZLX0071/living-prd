import tempfile
import unittest
import zipfile
from pathlib import Path

from release import SKILL, package


class CandidateTests(unittest.TestCase):
    def test_only_skill_inputs_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            names = SKILL | {'references/authoring-workflow.md', 'assets/runtime/package.json',
                             'references/private.md', 'scripts/private.txt', 'examples/demo.md', 'REVIEW.md'}
            for name in names:
                (root/name).parent.mkdir(parents=True, exist_ok=True)
                (root/name).write_text('test')
            out = root/'demo.zip'
            with self.assertRaises(ValueError):
                package(root, names - {'SKILL.md'}, out)
            self.assertFalse(out.exists())
            package(root, sorted(names), out)
            with zipfile.ZipFile(out) as z:
                self.assertEqual(set(z.namelist()), {'living-prd/'+n for n in
                    SKILL | {'references/authoring-workflow.md', 'assets/runtime/package.json'}})
            before = out.read_bytes()
            with self.assertRaises(FileExistsError):
                package(root, names, out)
            self.assertEqual(before, out.read_bytes())
