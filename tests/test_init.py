"""Exercise the real CLI without modifying an existing workspace."""

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/init_living_prd.py"


class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()

    def invoke(self, *args, cwd=None, error=None):
        result = subprocess.run([sys.executable, SCRIPT, *args], cwd=cwd or self.root,
                                capture_output=True, text=True)
        if error:
            self.assertEqual(result.returncode, 2, result.stderr)
            self.assertIn(error, result.stderr)
            self.assertNotIn("Traceback", result.stderr)
            return
        self.assertEqual(result.returncode, 0, result.stderr)
        return Path(result.stdout.strip())

    def validate(self, workspace):
        subprocess.run(["npm", "run", "validate"], cwd=workspace, check=True)

    def test_idea_and_explicit_root_from_inside_workspace(self):
        workspace = self.invoke("--name", "产品 A")
        self.assertEqual(workspace, self.root / "产品-A-workspace")
        self.validate(workspace)
        other = self.invoke("--root", self.root / "other-workspace", cwd=workspace / "prd")
        self.assertEqual(other, self.root / "other-workspace")
        self.assertTrue((other / "living-prd.json").is_file())

    def test_restore_demo_from_subdirectory_without_overwriting_edits(self):
        demo = self.root / "test demo"
        demo.mkdir()
        workspace = self.invoke("--name", "测试", "--type", "Web", "--source-mode", "demo",
                                "--source-path", demo.name, "--root", "docs",
                                "--design-source", "spec.md")
        self.assertEqual(workspace, self.root / "docs/测试-workspace")
        manifest = workspace / "living-prd.json"
        original = manifest.read_bytes()
        source = json.loads(original)["product"]["source"]
        self.assertEqual((workspace / source["path"]).resolve(), demo)
        files = [workspace / relative for relative in
                 ["shaping/00-code-evidence.md", "shaping/00-intake.md", "reference/DESIGN.md"]]
        contents = [file.read_bytes() for file in files]
        for file in files:
            file.unlink()
        edited = workspace / "prd/01-product-definition.md"
        edited.write_text("用户定稿", encoding="utf-8")
        self.assertEqual(self.invoke(cwd=workspace / "shaping"), workspace)
        self.assertEqual(edited.read_text(encoding="utf-8"), "用户定稿")
        self.assertEqual(manifest.read_bytes(), original)
        self.assertEqual([file.read_bytes() for file in files], contents)
        self.validate(workspace)

    def test_bad_inputs_do_not_create_workspace(self):
        self.invoke("--name", "  ", error="name")
        self.invoke("--source-mode", "demo", "--source-path", "missing", error="Demo")
        self.assertEqual(list(self.root.iterdir()), [])

    def test_invalid_manifest_fails_before_repair(self):
        manifest = self.root / "living-prd.json"
        manifest.write_text("{")
        self.invoke(error=manifest.name)
        self.assertEqual(list(self.root.iterdir()), [manifest])

    def test_symlink_conflict_does_not_write_any_files(self):
        workspace = self.root / "demo-workspace"
        workspace.mkdir()
        link = workspace / "shaping"
        link.symlink_to(self.root, target_is_directory=True)
        self.invoke("--name", "demo", error="shaping")
        self.assertEqual(list(workspace.iterdir()), [link])
        self.assertEqual(list(self.root.iterdir()), [workspace])

    def test_dangling_link_is_not_followed(self):
        workspace = self.root / "demo-workspace"
        workspace.mkdir()
        target = self.root / "missing"
        (workspace / ".gitignore").symlink_to(target)
        self.invoke("--name", "demo", error=".gitignore")
        self.assertFalse(target.exists())
        self.assertFalse((workspace / "runtime").exists())

    def test_explicit_link_root_is_not_followed(self):
        target = self.root / "outside-workspace"
        target.mkdir()
        link = self.root / "link-workspace"
        link.symlink_to(target, target_is_directory=True)
        self.invoke("--root", link, error="符号链接")
        self.assertEqual(list(target.iterdir()), [])

    def test_generated_plan_matches_formal_modules(self):
        workspace = self.invoke("--name", "新项目")
        manifest = json.loads((workspace / "living-prd.json").read_text())
        plan = (workspace / "prd/00-plan.md").read_text()
        for module in manifest["modules"]:
            if module["kind"] == "prd":
                self.assertIn(f"| {module['id']} | {module['title']} |", plan)

    def test_incomplete_install_fails_before_creating_workspace(self):
        skill = self.root / "installed"
        shutil.copytree(SCRIPT.parents[1] / "assets", skill / "assets")
        (skill / "scripts").mkdir()
        script = shutil.copy2(SCRIPT, skill / "scripts")
        (skill / "assets/runtime/runtime/public/export-markdown.mjs").unlink()
        result = subprocess.run([sys.executable, script, "--name", "test"], cwd=self.root,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn("export-markdown.mjs", result.stderr)
        self.assertFalse((self.root / "test-workspace").exists())

    def test_demo_created_outside_read_only_source_and_external_design(self):
        demo = self.root / '演示'
        demo.mkdir()
        spec = self.root / '视觉规范.md'
        spec.write_text('# 测试规范')
        workspace = self.invoke('--name', '相册', '--source-mode', 'demo',
                                '--design-source', '../视觉规范.md', cwd=demo)
        self.assertEqual(workspace, self.root / '相册-workspace')
        self.assertEqual(list(demo.iterdir()), [])
        source = json.loads((workspace / 'living-prd.json').read_text())['product']['source']
        self.assertEqual(source['evidenceVersion'], 1)
        self.assertEqual((workspace / source['designSource']).resolve(), spec)
        design = (workspace / 'reference/DESIGN.md').read_text()
        self.assertIn('实现差异', design)
        self.assertNotIn('V-01', design)
        self.assertNotIn('Design Tokens', design)
        self.assertIn('E-01', (workspace / 'shaping/00-code-evidence.md').read_text())
        self.assertIn('D-01', (workspace / 'shaping/06-shaped-brief.md').read_text())
        self.assertIn('../演示', (workspace / 'shaping/00-intake.md').read_text())
        self.invoke('--root', demo / 'bad-workspace', '--source-mode', 'demo',
                    '--source-path', demo, error='Demo 源目录')
        self.assertEqual(list(demo.iterdir()), [])

    def test_demo_without_spec_has_observation_and_revision_sections(self):
        demo = self.root / 'source'
        demo.mkdir()
        workspace = self.invoke('--source-mode', 'demo', '--source-path', demo)
        design = (workspace / 'reference/DESIGN.md').read_text()
        for kind in ('已观察', '候选规范', '建议修订'):
            self.assertIn(kind, design)

    def test_explicit_demo_cannot_silently_select_another_source(self):
        for name in ('first', 'second'):
            (self.root / name).mkdir()
        workspace = self.invoke('--source-mode','demo','--source-path','first')
        original = (workspace / 'living-prd.json').read_bytes()
        self.invoke('--source-mode','demo','--source-path','second',
                    '--root',workspace,error='来源不一致')
        self.assertEqual((workspace / 'living-prd.json').read_bytes(),original)
        self.assertEqual(self.invoke('--source-mode','demo',cwd=workspace),workspace)
        idea = self.invoke('--name','idea')
        self.invoke('--source-mode','demo','--source-path','second',
                    '--root',idea,error='并非 Demo')
