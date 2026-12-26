"""End-to-end acceptance, evidence binding, recovery and failure paths."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'scripts/archive_living_prd.py'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class ArchiveTests(unittest.TestCase):
    def call(self, *args, error=None):
        result = subprocess.run([sys.executable, SCRIPT, *args], cwd=self.root, text=True, capture_output=True)
        if error:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(error, result.stderr)
            self.assertNotIn('Traceback', result.stderr)
        else:
            self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.work = self.root / 'workspace'
        shutil.copytree(ROOT / 'examples/ai-interview-coach', self.work,
                        ignore=shutil.ignore_patterns('node_modules', 'exports'))
        (self.work / 'package-lock.json').write_text('{}')
        (self.work / 'local-private.txt').write_text('omitted')
        subprocess.run(['node', '--input-type=module', '-e', """
          import {loadManifest,reviewState} from './runtime/server/lib.mjs';
          import fs from 'node:fs';
          const m=loadManifest();
          m.product.revision={id:'v1',simulated:true,affected:['plan']};
          const plan=m.modules.find(item=>item.id==='plan');
          plan.reviewedDigest=reviewState(m,plan).digest;
          fs.writeFileSync('living-prd.json',JSON.stringify(m));
        """], cwd=self.work, check=True)
        self.delivery = self.root / 'v1.html'
        self.delivery.write_text('<h1>v1</h1>')
        self.evidence = self.root / 'evidence.txt'
        self.evidence.write_text('Tested v1 offline')
        self.inputs = ['--workspace', self.work, '--delivery', self.delivery, '--evidence', self.evidence]
        self.call('prepare', *self.inputs, '--out', 'record.json')
        self.record = self.root / 'record.json'
        self.data = json.loads(self.record.read_text())
        self.data.update(scope='Test', criteria=[dict(id='A', expected='usable', actual='OK',
                                                     evidence=self.evidence.name, result='pass')])
        self.zip = self.root / 'frozen.zip'

    def freeze(self, error=None, **updates):
        self.record.write_text(json.dumps(self.data))
        proof = dict(version='v1', simulated=True, decision='accepted', signer='test',
                     signedAt='2026-12-26T12:00:00+08:00', reference='SIM-1',
                     deliverySHA256=sha(self.delivery), recordSHA256=sha(self.record))
        proof.update(updates)
        (self.root / 'receipt.json').write_text(json.dumps(proof))
        self.call('freeze', *self.inputs, '--record', self.record, '--receipt', 'receipt.json',
                  '--out', self.zip, error=error)

    def test_roundtrip_and_isolated_continuation(self):
        self.freeze()
        args = ['--archive', self.zip, '--sha256', sha(self.zip)]
        self.assertIn('模拟签收', self.call('verify', *args))
        self.call('restore', *args, '--out', 'recovered')
        workspace = self.root / 'recovered/workspace'
        self.assertFalse((workspace / 'local-private.txt').exists())
        self.assertFalse((workspace / 'node_modules').exists())
        subprocess.run(['node', 'runtime/server/validate.mjs', '--delivery'], cwd=workspace,
                       stdout=subprocess.PIPE, check=True)
        (workspace / 'prd/01-product-definition.md').write_text('next')
        self.call('restore', *args, '--out', 'recovered', error='File exists')
        self.assertEqual((workspace / 'prd/01-product-definition.md').read_text(), 'next')
        self.freeze(error='File exists')
        self.call('verify', *args)

    def test_criteria_receipt_and_simulation(self):
        self.freeze(error='不一致', simulated=False)
        self.freeze(error='不一致', recordSHA256='0'*64)
        self.freeze(error='不一致', deliverySHA256='0'*64)
        self.freeze(error='不一致', version='v2')
        self.data['criteria'][0]['result'] = 'pending'
        self.freeze(error='验收项')
        self.data['criteria'][0].update(result='pass', evidence='absent.txt')
        self.freeze(error='验收项')
        self.assertFalse(self.zip.exists())

    def test_exceptions_need_explicit_acceptance(self):
        issue = dict(id='B', impact='reset', status='deferred', blocking=True,
                     disposition='assess', due='2027-01-10')
        self.data['issues'] = [issue]
        self.freeze(error='阻塞')
        issue['blocking'] = False
        self.freeze(error='负责人')
        issue['owner'] = 'PM'
        self.freeze(error='延期')
        self.freeze(decision='accepted-with-exceptions')

    def test_rejects_unreadable_packages_and_empty_evidence(self):
        package = self.root / 'candidate.zip'
        args = ['prepare','--workspace',self.work,'--delivery',package,
                '--evidence',self.evidence,'--out','retry.json']
        package.write_bytes(b'broken')
        self.call(*args, error='ZIP')
        with zipfile.ZipFile(package,'w') as z:
            z.writestr('folder/', b'')
        self.call(*args, error='ZIP')
        with zipfile.ZipFile(package,'w') as z:
            z.writestr('folder/index.html', '<main>v1</main>')
        self.evidence.write_text('  ')
        self.call(*args, error='空白')
        self.evidence.write_text('Read offline')
        self.call(*args)
        self.assertTrue((self.root/'retry.json').is_file())

    def test_workspace_changed_during_validation(self):
        check = self.work/'runtime/server/validate.mjs'
        with check.open('a') as f:
            f.write("\nfs.appendFileSync('prd/01-product-definition.md','changed');\n")
        self.call('prepare', *self.inputs, '--out', 'retry.json', error='校验期间')
        self.assertFalse((self.root/'retry.json').exists())

    def test_changes_and_links_are_rejected(self):
        for file in (self.delivery, self.evidence, self.work / 'prd/01-product-definition.md'):
            old = file.read_bytes()
            file.write_bytes(old + b' changed')
            self.freeze(error='已变化')
            file.write_bytes(old)
        self.evidence.unlink()
        self.evidence.symlink_to(self.delivery)
        self.freeze(error='普通文件')

    def test_recovery_refuses_corrupt_and_unsafe_archives(self):
        self.freeze()
        self.call('restore', '--archive', self.zip, '--sha256', '0'*64, '--out', 'bad', error='不符')
        bad = self.root / 'bad.zip'
        with zipfile.ZipFile(bad, 'w') as z:
            z.writestr('../escaped', 'no')
        self.call('restore', '--archive', bad, '--sha256', sha(bad), '--out', 'bad', error='不安全')
        self.assertFalse((self.root / 'bad').exists())
        self.assertFalse((self.root / 'escaped').exists())
