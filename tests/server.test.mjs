import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const example = fileURLToPath(new URL('../examples/ai-interview-coach/', import.meta.url));

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'living-prd-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.cpSync(example, cwd, { recursive: true, filter: file => !['node_modules', 'exports'].includes(path.basename(file)) });
  return cwd;
}

test('template and example use the same server', () => {
  for (const file of ['lib.mjs', 'server.mjs', 'validate.mjs', 'demo.mjs']) {
    assert.equal(fs.readFileSync(path.join(example, 'runtime/server', file), 'utf8'),
      fs.readFileSync(new URL('../assets/runtime/runtime/server/' + file, import.meta.url), 'utf8'));
  }
});

test('validator diagnoses malformed structures, missing S0 and inconsistent page ownership', t => {
  const cwd = fixture(t);
  const file = path.join(cwd, 'living-prd.json');
  const manifest = JSON.parse(fs.readFileSync(file));
  function invalid(value, pattern) {
    fs.writeFileSync(file, JSON.stringify(value));
    const result = spawnSync(process.execPath, ['runtime/server/validate.mjs'], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, pattern);
    assert.doesNotMatch(result.stderr, /TypeError/);
  }
  invalid({ ...manifest, pages: null }, /pages array/);
  invalid({ ...manifest, modules: manifest.modules.filter(m => m.id !== 'competitive-analysis') }, /competitive-analysis/);
  manifest.pages[0].moduleId = 'plan';
  invalid(manifest, /owner mismatch/);
});

test('local API validates before saving, isolates exports and rejects linked folders', async t => {
  const cwd = fixture(t);
  const server = spawn(process.execPath, ['runtime/server/server.mjs'], { cwd, env: { ...process.env, PORT: '0' } });
  t.after(async () => {
    if (server.kill()) await once(server, 'exit');
  });
  const [log] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) });
  const base = log.toString().trim().split(' ').at(-1);
  const startup = await fetch(base + '/');
  assert.equal(startup.status,503);
  assert.match(await startup.text(),/npm install/);
  const origin = new URL(base).origin;
  const read = headers => fetch(base + '/api/manifest', { headers });
  assert.equal((await read({ origin })).status, 200);
  assert.equal((await read({ origin: 'null' })).status, 403);
  assert.equal((await read({ 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  for (const [method, endpoint] of [['PUT', 'file'], ['POST', 'export']]) {
    const response = await fetch(base + '/api/' + endpoint, {
      method, headers: { origin: 'https://example.org' }, body: '{}',
    });
    assert.equal(response.status, 403);
  }
  const put = (file, value, expectedContent) => fetch(base + '/api/file', { method: 'PUT', body: JSON.stringify({ path: file, expectedContent, content: JSON.stringify(value) }) });
  const file = 'annotations/components.json';
  const original = fs.readFileSync(path.join(cwd, file), 'utf8');
  assert.equal((await put(file, { pageId: 'components', annotations: [{ id: 'a', number: 0, x: 0, y: 0 }] })).status, 400);
  assert.equal(fs.readFileSync(path.join(cwd, file), 'utf8'), original);
  assert.equal((await put(file, JSON.parse(original), 'outdated')).status, 409);
  assert.equal((await put(file, JSON.parse(original), original)).status, 200);
  assert.equal((await put('living-prd.json', {})).status, 400);
  assert.equal((await fetch(base + '/content/package.json')).status, 400);
  fs.symlinkSync(path.join(cwd, 'prd'), path.join(cwd, 'prototypes/link'));
  assert.equal((await fetch(base + '/content/prototypes/link/00-plan.md')).status, 400);

  const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const first = { pageId: 'components', dataUrl };
  const second = { pageId: 'states', dataUrl };
  const send = screenshots => fetch(base + '/api/export', { method: 'POST', body: JSON.stringify({ moduleId: 'foundation', screenshots }) });
  for (const shots of [[first], [first, first], [first, { ...second, dataUrl: 'data:image/png;base64,AAAA' }]]) {
    assert.equal((await send(shots)).status, 400);
  }
  assert.equal(fs.existsSync(path.join(cwd, 'exports')), false);
  const results = await Promise.all([send([first, second]), send([first, second])]);
  const folders = new Set();
  for (const result of results) {
    assert.equal(result.status, 200);
    const { folder } = await result.json();
    folders.add(folder);
    assert.deepEqual(fs.readdirSync(path.join(cwd, folder)).sort(), ['components.png', 'foundation.md', 'states.png']);
  }
  assert.equal(folders.size, 2);
  const exportText = moduleId => fetch(base + '/api/export', {
    method:'POST', body:JSON.stringify({moduleId,screenshots:[]})
  });
  assert.equal((await exportText('plan')).status,400);
  const response = await exportText('product-definition');
  assert.equal(response.status,200);
  const {folder,markdown} = await response.json();
  assert.equal(fs.readFileSync(path.join(cwd,folder,markdown),'utf8').trim(),
    fs.readFileSync(path.join(cwd,'prd/01-product-definition.md'),'utf8').trim());
  fs.writeFileSync(path.join(cwd,file),'{"pageId":"wrong","annotations":[]}');
  assert.equal((await send([first,second])).status,400);
  assert.equal(fs.readdirSync(path.join(cwd,'exports')).length,3);
});

test('generated and example workspace clients stay identical', () => {
  const client = new URL('../assets/runtime/runtime/public/', import.meta.url);
  for (const file of fs.readdirSync(client)) {
    assert.equal(fs.readFileSync(path.join(example, 'runtime/public', file), 'utf8'),
      fs.readFileSync(new URL(file, client), 'utf8'));
  }
});
