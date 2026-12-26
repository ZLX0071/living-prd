#!/usr/bin/env python3
"""Prepare local acceptance evidence, freeze a signed-off copy and restore separately."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
from datetime import date, datetime
from pathlib import Path
from zipfile import ZipFile, BadZipFile, ZIP_DEFLATED

RUNTIME = (
    'public/app.js', 'public/index.html', 'public/styles.css', 'public/trace.mjs',
    'public/delivery.mjs', 'public/export-markdown.mjs', 'server/lib.mjs',
    'server/validate.mjs', 'server/server.mjs', 'server/demo.mjs', 'server/reissue.mjs',
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode()


def regular(path):
    require(not path.is_symlink() and path.is_file() and path.stat().st_size,
            f'缺失、空文件或非普通文件：{path}')
    return path.read_bytes()


def safe_name(name):
    require(not any(c in name for c in ('\\', ':', '\0')) and
            all(part and not part.startswith('.') for part in name.split('/')),
            f'不安全的归档路径：{name}')


def collect_inputs(args):
    root = args.workspace.resolve()
    meta = json.loads(regular(root / 'living-prd.json'))
    revision = meta['product'].get('revision')
    require(revision and revision.get('id'), '请先登记并审核交付版本')
    paths = {'living-prd.json', 'package.json', 'package-lock.json'}
    paths.update('runtime/' + name for name in RUNTIME)
    for module in meta['modules']:
        require(module['prd'].startswith(('prd/', 'reference/', 'shaping/')) and module['prd'].endswith('.md'),
                '仅归档工作区 Markdown')
        paths.add(module['prd'])
    for page in meta['pages']:
        require(page['file'].startswith('prototypes/pages/') and page['file'].endswith('.html')
                and page['annotationFile'].startswith('annotations/') and page['annotationFile'].endswith('.json'),
                '仅归档正式页面与标注路径')
        paths.update((page['file'], page['annotationFile']))
    shared = root / 'prototypes/shared'
    require(not shared.is_symlink() and not shared.parent.is_symlink(), '共享资源目录不能是链接')
    if shared.exists():
        paths.update('prototypes/shared/' + p.name for p in shared.iterdir()
                     if p.suffix in ('.css', '.js', '.json') and not p.name.startswith('.'))
    files = {}
    for name in sorted(paths):
        safe_name(name)
        path = root / name
        require(path.resolve() == path, f'不能归档符号链接：{name}')
        files['workspace/' + name] = regular(path)
    require(args.delivery.suffix.lower() in ('.html', '.zip'), '请指定实际交付的 HTML 或 ZIP')
    for folder, paths in [('delivery', [args.delivery]), ('evidence', args.evidence)]:
        for path in paths:
            key = folder + '/' + path.name
            safe_name(key)
            require(path.suffix.lower() in ('.txt', '.md', '.json', '.csv', '.png', '.jpg', '.jpeg',
                                            '.pdf', '.html', '.css', '.js', '.zip'),
                    '不支持的归档文件类型')
            require(key not in files, '同名证据：' + key)
            files[key] = regular(path)
            require(files[key].strip(), '交付件或证据为空白：' + key)
    return files, revision


def snapshot(args):
    root = args.workspace.resolve()
    files, revision = collect_inputs(args)
    if args.delivery.suffix.lower() == '.zip':
        data = files['delivery/' + args.delivery.name]
        try:
            with ZipFile(io.BytesIO(data)) as package:
                require(any(not item.is_dir() and item.file_size for item in package.infolist()),
                        '交付 ZIP 没有可读内容')
                require(package.testzip() is None, '交付 ZIP 校验失败')
        except (BadZipFile, RuntimeError) as error:
            raise ValueError('交付 ZIP 损坏或无法读取') from error
    # Only run the current trusted workspace, never code from a ZIP during recovery.
    subprocess.run(['node', 'runtime/server/validate.mjs', '--delivery'], cwd=root,
                   check=True, stdout=subprocess.PIPE, timeout=60)
    require((files, revision) == collect_inputs(args), '校验期间材料已变化，请核对后重试')
    return files, revision


def binding(files, revision):
    return dict(version=revision['id'], simulated=revision.get('simulated', False),
                files={name: digest(data) for name, data in files.items()})


def filled(obj, *fields):
    return all(isinstance(obj.get(k), str) and obj[k].strip() for k in fields)


def validate_acceptance(files, record_bytes, receipt):
    record = json.loads(record_bytes)
    meta = json.loads(files['workspace/living-prd.json'])
    expected = binding(files, meta['product']['revision'])
    require(record['baseline'] == expected, '交付件、证据或工作区已变化，请重新验收')
    require(filled(record, 'scope') and isinstance(record['criteria'], list) and record['criteria'],
            '验收范围和标准不能为空')
    evidence = {k.split('/', 1)[1] for k in files if k.startswith('evidence/')}
    seen = set()
    for item in record['criteria']:
        require(filled(item, 'id', 'expected', 'actual') and item['id'] not in seen
                and item.get('result') == 'pass' and item.get('evidence') in evidence,
                '验收项须编号唯一、通过且引用实存证据')
        seen.add(item['id'])
    require(isinstance(record['issues'], list), '缺少遗留问题清单')
    deferred = False
    for issue in record['issues']:
        require(filled(issue, 'id', 'impact', 'disposition') and issue['id'] not in seen,
                '遗留问题缺少唯一编号、影响或处置')
        seen.add(issue['id'])
        if issue.get('status') == 'resolved':
            require(issue.get('evidence') in evidence, '已解决问题缺少复测证据')
        else:
            require(issue.get('status') == 'deferred' and issue.get('blocking') is False
                    and filled(issue, 'owner', 'due'), '阻塞项未清或延期项缺少负责人、期限')
            deferred = True
    packages = [data for name, data in files.items() if name.startswith('delivery/')]
    require(len(packages) == 1 and receipt['deliverySHA256'] == digest(packages[0])
            and receipt['recordSHA256'] == digest(record_bytes)
            and receipt['version'] == expected['version'] and receipt['simulated'] is expected['simulated'],
            '签收凭证与版本、演练标记、交付件或验收记录不一致')
    require(receipt.get('decision') == ('accepted-with-exceptions' if deferred else 'accepted')
            and filled(receipt, 'signer', 'signedAt', 'reference'), '签收结论与延期项不匹配或缺少签收人、时间、凭证来源')
    signed = datetime.fromisoformat(receipt['signedAt'].replace('Z', '+00:00'))
    require(signed.utcoffset() is not None, '签收时间必须含时区')
    for issue in record['issues']:
        if issue['status'] == 'deferred':
            require(date.fromisoformat(issue['due']) >= signed.date(), '延期项在签收时已过期')


def create(args):
    files, revision = snapshot(args)
    if args.command == 'prepare':
        data = encoded(dict(baseline=binding(files, revision), scope='', criteria=[
            dict(id='AC-01', expected='', actual='', evidence='', result='pending')], issues=[]))
    else:
        record = regular(args.record)
        receipt = regular(args.receipt)
        validate_acceptance(files, record, json.loads(receipt))
        buffer = io.BytesIO()
        with ZipFile(buffer, 'w', ZIP_DEFLATED) as archive:
            archive.writestr('acceptance.json', record)
            archive.writestr('receipt.json', receipt)
            for name, content in files.items():
                archive.writestr(name, content)
        data = buffer.getvalue()
    # Publish a complete, private file without replacing an existing version.
    with tempfile.TemporaryDirectory(dir=args.out.parent) as staging:
        target = Path(staging) / 'archive'
        target.write_bytes(data)
        target.chmod(0o400 if args.command == 'freeze' else 0o600)
        os.link(target, args.out)
    print(args.out.name, digest(data))


def recover(args):
    raw = regular(args.archive)
    require(digest(raw) == args.sha256.lower(), '归档与独立留存的 SHA-256 不符')
    with ZipFile(io.BytesIO(raw)) as archive:
        files = {}
        for info in archive.infolist():
            name = info.filename
            safe_name(name)
            require(name not in files and not stat.S_ISLNK(info.external_attr >> 16), '重复路径或链接')
            files[name] = archive.read(info)
    record, proof = files.pop('acceptance.json'), files.pop('receipt.json')
    receipt = json.loads(proof)
    validate_acceptance(files, record, receipt)
    print('模拟签收' if receipt['simulated'] else '签收记录', receipt['version'], receipt['decision'])
    if args.command == 'restore':
        args.out.mkdir(mode=0o700)
        try:
            for name, data in {**files, 'acceptance.json': record, 'receipt.json': proof}.items():
                dest = args.out / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                with dest.open('xb') as f:
                    f.write(data)
                require(digest(dest.read_bytes()) == digest(data), '还原文件复读失败')
            (args.out / 'workspace/.gitignore').write_text('node_modules/\nexports/\n', encoding='utf8')
        except Exception:
            shutil.rmtree(args.out)
            raise
        print('已恢复独立副本，请核对依赖后在 workspace 目录续做')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    for name in ('prepare', 'freeze', 'verify', 'restore'):
        cmd = commands.add_parser(name)
        if name in ('prepare', 'freeze'):
            cmd.add_argument('--workspace', type=Path, default=Path.cwd())
            cmd.add_argument('--delivery', type=Path, required=True)
            cmd.add_argument('--evidence', type=Path, action='append', required=True)
            if name == 'freeze':
                cmd.add_argument('--record', type=Path, required=True)
                cmd.add_argument('--receipt', type=Path, required=True)
        else:
            cmd.add_argument('--archive', type=Path, required=True)
            cmd.add_argument('--sha256', required=True)
        if name != 'verify':
            cmd.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    if args.command in ('prepare', 'freeze'):
        create(args)
    else:
        recover(args)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, TypeError, KeyError, AttributeError, BadZipFile, subprocess.SubprocessError) as error:
        sys.exit(f'操作失败：{error}')
