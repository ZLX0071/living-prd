"""Build and exercise a local Skill candidate from tracked working files."""
import argparse
import hashlib
import http.server
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SKILL = {'LICENSE', 'SKILL.md', 'agents/openai.yaml', 'scripts/init_living_prd.py',
         'scripts/archive_living_prd.py', 'references/acceptance.md',
         'references/authoring-workflow.md', 'references/code-demo-intake.md',
         'references/content-contract.md', 'references/product-shaping.md', 'references/visual-system.md'}


def snapshot(target):
    paths = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0')
    for name in filter(None, paths):
        src = ROOT / name
        if src.resolve() != src or not src.is_file():
            raise ValueError(f'Unexpected input: {name}')
        dest = target / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)
    return sorted(filter(None, paths))


def package(root, paths, output):
    if not SKILL.issubset(paths):
        raise ValueError('Missing required Skill files')
    with zipfile.ZipFile(output, 'x', zipfile.ZIP_DEFLATED) as archive:
        for name in paths:
            if name in SKILL or name.startswith('assets/runtime/'):
                info = zipfile.ZipInfo('living-prd/' + name)
                archive.writestr(info, (root / name).read_bytes(), zipfile.ZIP_DEFLATED)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def verify(tmp, root, installed, env, browsers):
    def run(*args, cwd=root, **extra):
        print('+', *args, flush=True)
        subprocess.run(args, cwd=cwd, env={**env, **extra}, check=True)

    for folder in ('assets','examples','tests','scripts'):
        for file in sorted((root/folder).rglob('*')):
            if file.suffix in ('.js','.mjs','.cjs'):
                run('node', '--check', file)
            elif file.suffix == '.py':
                run(sys.executable,'-m','py_compile',file)
    run(sys.executable, '-m', 'unittest', 'discover', '-s', 'tests')
    run('node', '--test', *sorted((root / 'tests').glob('*.test.mjs')))
    for mode in ('idea', 'demo'):
        cwd = tmp / (mode + '-workspace')
        args = ['--source-mode', 'demo', '--source-path', str(root/'examples/ai-interview-coach')] if mode == 'demo' else []
        run(sys.executable, installed/'scripts/init_living_prd.py', '--name', 'Demo', '--root', cwd, *args)
        run('npm', 'run', 'validate', cwd=cwd)
        run('node', root/'tests/next_review.mjs', cwd=cwd)
    for browser in browsers:
        print('Testing', browser, flush=True)
        run('node', 'tests/first-use.cjs', installed, TEST_BROWSER=browser)
        run('node', 'tests/shortlist.cjs', TEST_BROWSER=browser)
    example = root / 'examples/ai-interview-coach'
    run('npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund', cwd=example)
    run('npm', 'run', 'validate', '--', '--recipient', cwd=example)

    def handler(*args):
        return Handler(*args, directory=str(root.parent))

    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as site:
        threading.Thread(target=site.serve_forever, daemon=True).start()
        with subprocess.Popen(['node', 'runtime/server/server.mjs'], cwd=example,
                              env={**env, 'PORT': '0'}, stdout=subprocess.PIPE, text=True) as server:
            try:
                port = int(server.stdout.readline().strip().rsplit(':', 1)[-1])
                for browser in browsers:
                    run('node', 'tests/browser.cjs', TEST_BROWSER=browser, SITE_PORT=str(site.server_port),
                        SITE_PREFIX='/living-prd/', TEST_PORT=str(port))
            finally:
                server.terminate()
                site.shutdown()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='new local ZIP path')
    parser.add_argument('--browser', action='append', choices=['chrome','webkit','firefox'],
                        help='Repeat to test multiple installed browsers. Defaults to Chrome.')
    args = parser.parse_args()
    out = args.output.resolve()
    if not out.parent.is_dir() or out.exists() or args.output.is_symlink() or out.suffix != '.zip':
        parser.error('Choose a new .zip path')
    env = dict(os.environ, npm_config_offline='true', npm_config_userconfig=os.devnull)
    env.pop('GENERATED_PORT', None)
    with tempfile.TemporaryDirectory(prefix='living-release-') as folder:
        tmp = Path(folder)
        root = tmp / 'site/living-prd'
        paths = snapshot(root)
        candidate = tmp / 'candidate.zip'
        package(root, paths, candidate)
        with zipfile.ZipFile(candidate) as archive:
            archive.extractall(tmp / 'install')
        verify(tmp, root, tmp / 'install/living-prd', env, list(dict.fromkeys(args.browser or ['chrome'])))
        final = tmp / 'final'
        if paths != snapshot(final) or any((root/name).read_bytes() != (final/name).read_bytes() for name in paths):
            raise RuntimeError('Sources changed during testing. Rebuild the candidate.')
        data = candidate.read_bytes()
        with out.open('xb') as stream:
            stream.write(data)
        print('PASS', hashlib.sha256(data).hexdigest(), out)


if __name__ == '__main__':
    main()
