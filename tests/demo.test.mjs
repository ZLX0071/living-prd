import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkDemo, selectedFiles } from '../assets/runtime/runtime/server/demo.mjs';

const valid = {
  source: {mode:'demo', evidenceVersion:1},
  evidence:'快照：sample-v1\n### E-01 已实现事实\n`app.js:1-2` 上限为二。',
  brief:'### D-01 修订\nE-01 改为三。',
  design:'### V-01 已观察\n`base.css:3` 间距重复使用。',
  modules:[{ id:'pick',hasPages:true,markdown:'### F-pick-01 初选\n依据：D-01\n最多三张。' }]
};
test('Demo delivery needs code facts, scope decisions and design evidence',()=>{
  assert.deepEqual(checkDemo(valid),[]);
  for (const [field,value,message] of [
    ['evidence','',/快照/],
    ['evidence',valid.evidence.replace('sample-v1',''),/快照/],
    ['evidence',valid.evidence.replace('已实现事实','有证据推断'),/缺少已实现事实/],
    ['evidence',valid.evidence.replace('1-2','2-1'),/位置无效/],
    ['evidence',valid.evidence.replace('app.js','..\/other.js'),/位置无效/],
    ['brief','### D-01 保留\nE-02',/未找到证据/],
    ['brief','### D-01 新增\n未记录',/用户确认/],
    ['brief',valid.brief.replace('修订','暂缓'),/未采纳/],
    ['brief',valid.brief.replace('修订','已取代')+'\n### D-02 修订\n依据 E-01 新规则',/未采纳/],
    ['brief',valid.brief+'\n'+valid.brief,/重复编号/],
    ['design','### V-01 建议修订\n`base.css:3`',/缺少已观察/],
    ['design','### V-01 已观察\n```\n`base.css:3`\n```',/缺少代码证据/],
    ['modules',[{id:'pick',hasPages:true,markdown:'依据：D-01'}],/缺少功能编号/],
    ['modules',[{id:'pick',hasPages:true,markdown:valid.modules[0].markdown+'\n### F-pick-02 确认\n无依据'}],/F-pick-02/],
  ]) assert.match(checkDemo({...valid,[field]:value}).join('\n'),message);
  assert.deepEqual(checkDemo({...valid,brief:'### D-01 新增\n用户确认：允许三张'}),[]);
});
test('independent spec takes precedence over observed styling',()=>{
  const source = {...valid.source,designSource:'品牌.md'};
  assert.match(checkDemo({...valid,source}).join(''),/独立规范/);
  const design = '权威来源：品牌.md\n适用范围：网页\n实现差异：按钮间距不同';
  assert.deepEqual(checkDemo({...valid,source,design}),[]);
});
test('line checks use only explicitly selected files under the source root',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'living-evidence-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const js=path.join(root,'app.js'), css=path.join(root,'base.css');
  fs.writeFileSync(js,'one\r\ntwo\r\n');
  fs.writeFileSync(css,'one\ntwo\nthree');
  const args=['--evidence-file',js,'--evidence-file',css];
  assert.deepEqual(checkDemo(valid,selectedFiles(args,root)),[]);
  assert.match(checkDemo(valid,selectedFiles(args.slice(0,2),root)).join(''),/未指定/);
  fs.writeFileSync(js,'one\n');
  assert.match(checkDemo(valid,selectedFiles(args,root)).join(''),/越界/);
  const link=path.join(root,'link.js');
  fs.symlinkSync(js,link);
  assert.throws(()=>selectedFiles(['--evidence-file',link],root));
  assert.throws(()=>selectedFiles(['--evidence-file',path.resolve('scripts/init_living_prd.py')],root));
  assert.deepEqual([...selectedFiles([],path.join(root,'absent'))],[]);
});

test('generated Demo delivery rejects empty approvals and checks only opted-in source files', async t=>{
  const {spawnSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'living-demo-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,'source'));
  const init=fileURLToPath(new URL('../scripts/init_living_prd.py',import.meta.url));
  const created=spawnSync('python3',[init,'--source-mode','demo','--source-path','source','--name','sample'],{cwd:root,encoding:'utf8'});
  assert.equal(created.status,0,created.stderr);
  const cwd=created.stdout.trim();
  const put=(file,data)=>fs.writeFileSync(path.join(cwd,file),data);
  const read=file=>fs.readFileSync(path.join(cwd,file),'utf8');
  const check=(...args)=>spawnSync(process.execPath,['runtime/server/validate.mjs','--delivery',...args],{cwd,encoding:'utf8'});
  const manifest=JSON.parse(read('living-prd.json'));
  for (const m of manifest.modules) {
    m.status='approved';
    if(m.id==='plan') m.hidden=true;
    if(m.kind==='prd') put(m.prd,'# Test\n依据：D-01');
  }
  const page={...manifest.pages[0],id:'pick',file:'prototypes/pages/pick.html',annotationFile:'annotations/pick.json',moduleId:'pick',canvas:{x:80,y:600}};
  put(page.file,'<main>Demo</main>');
  put(page.annotationFile,'{"pageId":"pick","annotations":[]}');
  manifest.pages.push(page);
  manifest.modules.push({id:'pick',title:'初选',kind:'prd',prd:'prd/05-pick.md',pages:['pick'],status:'approved'});
  put('living-prd.json',JSON.stringify(manifest));
  put('prd/05-pick.md',valid.modules[0].markdown);
  const empty=check();
  assert.equal(empty.status,1);
  assert.match(empty.stderr,/快照/);
  put('shaping/00-code-evidence.md',valid.evidence);
  put('shaping/06-shaped-brief.md',valid.brief);
  put('reference/DESIGN.md',valid.design);
  assert.equal(check().status,0);
  const args=['--evidence-file','../source/app.js','--evidence-file','../source/base.css'];
  fs.writeFileSync(path.join(root,'source/app.js'),'only one');
  fs.writeFileSync(path.join(root,'source/base.css'),'a\nb\nc');
  assert.match(check(...args).stderr,/越界/);
  fs.writeFileSync(path.join(root,'source/app.js'),'a\nb');
  assert.equal(check(...args).status,0);
  delete manifest.product.source.evidenceVersion;
  put('living-prd.json',JSON.stringify(manifest));
  put('shaping/00-code-evidence.md','旧记录 `app.js:1`');
  assert.equal(check().status,0);
  assert.match(check(...args).stderr,/需要启用/);
});
