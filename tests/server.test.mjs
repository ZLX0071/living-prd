import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const example = fileURLToPath(new URL('../examples/ai-interview-coach/', import.meta.url));

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'living-prd-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.cpSync(example, cwd, { recursive: true, filter: file => !['node_modules', 'exports'].includes(path.basename(file)) });
  return cwd;
}

test('template and example use the same server', () => {
  for (const file of ['lib.mjs', 'server.mjs', 'validate.mjs', 'demo.mjs', 'reissue.mjs']) {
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
  const stale = await put(file, JSON.parse(original), 'outdated');
  assert.equal(stale.status,409);
  assert.equal((await stale.json()).currentContent,original);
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
  const manifest = await (await read({origin})).json();
  manifest.product.revision = {id:'v2',affected:['foundation']};
  const review = async () => (await fetch(base+'/api/export-review?id=foundation')).json();
  const bundle = token => fetch(base+'/api/export', { method:'POST',
    body:JSON.stringify({moduleId:'foundation',screenshots:[first,second],token}) });
  assert.equal((await put('living-prd.json',manifest)).status,200);
  const pending = await review();
  assert.match(pending.label,/待复核/);
  assert.equal((await bundle()).status,409);
  manifest.modules.find(m=>m.id==='foundation').reviewedDigest = pending.digest;
  await put('living-prd.json',manifest);
  assert.equal((await bundle(pending.token)).status,409);
  const confirmed = await review();
  assert.match(confirmed.label,/本版已确认/);
  const exported = await (await bundle(confirmed.token)).json();
  assert.match(fs.readFileSync(path.join(cwd,exported.folder,exported.markdown),'utf8'),/版本 v2 · 本版已确认/);
  fs.appendFileSync(path.join(cwd,file),'\n');
  assert.equal((await bundle(confirmed.token)).status,409);
  assert.match((await review()).label,/待复核/);
  delete manifest.product.revision;
  await put('living-prd.json',manifest);
  fs.writeFileSync(path.join(cwd,file),'{"pageId":"wrong","annotations":[]}');
  assert.equal((await send([first,second])).status,400);
  assert.equal(fs.readdirSync(path.join(cwd,'exports')).length,4);
});

test('generated and example workspace clients stay identical', () => {
  const client = new URL('../assets/runtime/runtime/public/', import.meta.url);
  for (const file of fs.readdirSync(client)) {
    assert.equal(fs.readFileSync(path.join(example, 'runtime/public', file), 'utf8'),
      fs.readFileSync(new URL(file, client), 'utf8'));
  }
});

test('new iteration needs fresh confirmation for every affected module and changed input', t => {
  const cwd = fixture(t);
  const file = path.join(cwd, 'living-prd.json');
  const m = JSON.parse(fs.readFileSync(file));
  const mod = m.modules.find(item => item.id === 'foundation');
  const check = flag => {
    fs.writeFileSync(file, JSON.stringify(m));
    return spawnSync(process.execPath,['runtime/server/validate.mjs',flag],{cwd,encoding:'utf8'});
  };
  for (const affected of [[],['missing'],['foundation','foundation']]) {
    m.product.revision = {id:'v2',affected};
    assert.match(check('--review').stderr,/affected/);
  }
  m.product.revision = {id:'v2',affected:['foundation']};
  assert.match(check('--delivery').stderr,/本版待复核 foundation/);
  const result = check('--review');
  mod.reviewedDigest = result.stdout.match(/^foundation ([0-9a-f]{64}) /m)[1];
  assert.equal(check('--delivery').status,0);
  const page = m.pages.find(p => p.moduleId === mod.id);
  for (const input of [mod.prd,page.file,page.annotationFile]) {
    const target = path.join(cwd,input);
    const original = fs.readFileSync(target);
    fs.appendFileSync(target,'\n');
    assert.match(check('--delivery').stderr,/本版待复核 foundation/);
    fs.writeFileSync(target,original);
  }
  const relation = m.relations.find(r=>r.from===page.id || r.to===page.id);
  const label = relation.label;
  relation.label = '变更跳转';
  assert.match(check('--delivery').stderr,/本版待复核 foundation/);
  relation.label = label;
  assert.equal(check('--delivery').status,0);
  mod.status='draft';
  assert.match(check('--delivery').stderr,/本版待复核 foundation/);
  mod.status='approved';
  m.product.revision.simulated=true;
  assert.match(check('--delivery').stderr,/本版待复核 foundation/);
  delete m.product.revision.simulated;
  m.product.revision.id='v3';
  assert.match(check('--delivery').stderr,/本版待复核 foundation/);
});

test('feedback needs an explicit resolution, reopening blocks G5', t => {
  const cwd = fixture(t);
  const file = path.join(cwd,'annotations/components.json');
  const data = JSON.parse(fs.readFileSync(file));
  const note = {id:'discussion',number:999,x:.2,y:.3,title:'test',status:'active',feedback:[]};
  data.annotations.push(note);
  const check = (...args) => {
    fs.writeFileSync(file,JSON.stringify(data));
    return spawnSync(process.execPath,['runtime/server/validate.mjs',...args],{cwd,encoding:'utf8'});
  };
  const entry = {author:'评审',message:'复测',action:'reply',at:'2026-12-26T08:00:00Z'};
  note.feedback.push(entry);
  assert.equal(check().status,0);
  assert.match(check('--delivery').stderr,/反馈未关闭 components \/ discussion/);
  note.status='resolved';
  assert.match(check().stderr,/status mismatch/);
  note.feedback.push({...entry,action:'resolve'});
  assert.equal(check('--delivery').status,0);
  note.status='active';
  note.feedback.push({...entry,action:'reopen'});
  assert.match(check('--delivery').stderr,/反馈未关闭/);
  note.feedback.push({...entry,message:' '});
  assert.match(check().stderr,/Invalid feedback/);
});

test('recipient preview requires G5 and excludes private review and workspace fields', async t=>{
  const cwd = fixture(t);
  const server = spawn(process.execPath,['runtime/server/server.mjs'],{cwd,env:{...process.env,PORT:'0'}});
  t.after(async()=>{ if (server.kill()) await once(server,'exit'); });
  const [log] = await once(server.stdout,'data',{signal:AbortSignal.timeout(5000)});
  const url = new URL('/api/delivery',log.toString().trim().split(' ').at(-1));
  const file = path.join(cwd,'annotations/interview-session.json');
  const notes = JSON.parse(fs.readFileSync(file));
  Object.assign(notes.annotations[0],{status:'resolved',external:true,feedback:[
    {action:'resolve',author:'review@example.invalid',message:'PRIVATE_REPLY',at:'2026-12-26T03:00:00Z'}
  ]});
  notes.annotations[1].content='PRIVATE_NOTE';
  fs.writeFileSync(file,JSON.stringify(notes));
  const prd = path.join(cwd,'prd/06-mock-interview.md');
  fs.appendFileSync(prd,'\n<!-- internal -->\nPRIVATE_COST\n<!-- /internal -->\n');
  const preflight = () => spawnSync(process.execPath,['runtime/server/validate.mjs','--recipient'],{cwd,encoding:'utf8'});
  assert.equal(preflight().status,0);
  const res = await fetch(url);
  assert.equal(res.status,200);
  const data = await res.json();
  assert.equal(data.modules.length,7);
  assert.equal(data.modules.flatMap(m=>m.pages).length,5);
  assert.equal(data.modules.flatMap(m=>m.pages.flatMap(p=>p.notes)).length,1);
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE_|review@example|a-int-session|shaping\/05|"feedback":|"author":/);
  fs.appendFileSync(prd,'user@example.invalid');
  const rejected = preflight();
  assert.equal(rejected.status,1);
  assert.match(rejected.stderr,/mock-interview.*疑似/);
  assert.doesNotMatch(rejected.stderr,/user@example/);
  const blocked = await fetch(url);
  assert.equal(blocked.status,400);
  assert.doesNotMatch(await blocked.text(),/user@example/);
  const manifestFile = path.join(cwd,'living-prd.json');
  const manifest = JSON.parse(fs.readFileSync(manifestFile));
  manifest.modules.find(m=>m.id==='plan').hidden=false;
  fs.writeFileSync(manifestFile,JSON.stringify(manifest));
  assert.match(preflight().stderr,/隐藏计划/);
  assert.match(await (await fetch(url)).text(),/交付检查未通过/);
});

test('customer follow-up binds the issued note, protects carried work and requires new confirmation', async t => {
  const cwd = fixture(t);
  const run = (...args) => spawnSync(process.execPath,args,{cwd,encoding:'utf8'});
  const manifestFile = path.join(cwd,'living-prd.json');
  const save = m => fs.writeFileSync(manifestFile,JSON.stringify(m));
  const base = JSON.parse(fs.readFileSync(manifestFile));
  base.product.revision = {id:'v2.0',simulated:true,affected:['plan']};
  const {reviewState,loadManifest} = await import(pathToFileURL(path.join(cwd,'runtime/server/lib.mjs')));
  const plan = base.modules.find(m=>m.id==='plan');
  plan.reviewedDigest = reviewState(base,plan).digest;
  save(base);
  const notesFile = path.join(cwd,'annotations/interview-session.json');
  const notes = JSON.parse(fs.readFileSync(notesFile));
  const item = notes.annotations[0];
  item.requirementId='F-int-01';
  const writeNotes = () => fs.writeFileSync(notesFile,JSON.stringify(notes));
  writeNotes();
  const args = ['runtime/server/reissue.mjs','--from','v2.0','--to','v2.1','--ticket','FB-01',
    '--page','interview-session','--number','1','--rule','F-int-01','--summary','明确计时规则','--affected','foundation'];
  const check = () => run('runtime/server/validate.mjs','--delivery');
  const original = fs.readFileSync(manifestFile,'utf8');
  assert.equal(run(...args).status,0);
  const title = base.pages.find(p=>p.id==='interview-session').title;
  assert.equal(run(...args.map(v=>v==='interview-session'?title:v)).status,0);
  for (const [before,after] of [['v2.0','v1'],['v2.1','v2.0'],['1','2'],['F-int-01','F-int-02'],['明确计时规则','test@example.invalid']]) {
    assert.equal(run(...args.map(v=>v===before?after:v),'--apply').status,1);
  }
  assert.equal(fs.readFileSync(manifestFile,'utf8'),original);
  assert.equal(run(...args,'--apply').status,0);
  const next = loadManifest();
  assert.equal(next.modules.find(m=>m.id==='plan').hidden,false);
  assert.equal(next.modules.find(m=>m.id==='mock-interview').status,'draft');
  const confirm = () => {
    for (const m of next.modules.filter(m=>next.product.revision.affected.includes(m.id))) {
      m.status='approved';
      if (m.id==='plan') m.hidden=true;
      m.reviewedDigest = reviewState(next,m).digest;
    }
    save(next);
  };
  confirm();
  assert.match(check().stderr,/客户反馈未登记/);
  const reply = {author:'模拟客户',message:'计时',action:'reply',from:'v2.0',ticket:'FB-01',at:new Date().toISOString()};
  item.feedback=[reply];
  writeNotes();
  assert.match(check().stderr,/反馈未关闭/);
  item.feedback.push({...reply,action:'resolve'});
  item.status='resolved';
  writeNotes();
  assert.match(check().stderr,/待复核 mock-interview/);
  confirm();
  assert.equal(check().status,0);
  const retry = args.map(v=>v==='v2.0'?'v2.1':v==='v2.1'?'v2.2':v);
  assert.match(run(...retry).stderr,/已使用/);
  assert.equal(run(...retry.map(v=>v==='FB-01'?'FB-02':v)).status,0);
  const metric = path.join(cwd,'prd/04-metrics-and-north-star.md');
  const content = fs.readFileSync(metric);
  fs.appendFileSync(metric,'未复核变化');
  assert.match(check().stderr,/未列入影响范围的变化 metrics/);
  fs.writeFileSync(metric,content);
  next.product.revision.reissue.summary='改动公开说明';
  save(next);
  assert.match(check().stderr,/待复核 plan/);
});
