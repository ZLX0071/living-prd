import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkReferences, inspectTarget, requirementIds } from '../assets/runtime/runtime/public/trace.mjs';

const note = { id:'a-1', requirementId:'F-book-01', target:'#slot' };
test('a live annotation requires exactly one heading in its own document', () => {
  const text = '### F-book-01 选择\n~~~md\n### F-book-02 示例\n~~~\n正文 F-book-03\n';
  assert.deepEqual(requirementIds(text), ['F-book-01']);
  checkReferences(text,[note]);
  checkReferences('',[{...note,status:'resolved'},{id:'legacy'}]);
  assert.throws(()=>checkReferences('',[note]),/F-book-01.*0 个/);
  assert.throws(()=>checkReferences(text+text,[note]),/2 个/);
});

test('anchor checks distinguish missing, ambiguous, hidden and wrong controls', () => {
  const node = { getAttribute:()=>note.requirementId, getClientRects:()=>[{}] };
  const inspect = (...nodes)=>inspectTarget({querySelectorAll:()=>nodes},note);
  assert.equal(inspect(node).target,node);
  assert.match(inspect().warning,/找不到/);
  assert.match(inspect(node,node).warning,/多个/);
  assert.match(inspect({...node,getClientRects:()=>[]}).warning,/不可见/);
  assert.match(inspect({...node,getAttribute:()=> 'F-book-02'}).warning,/不符/);
  assert.match(inspectTarget({querySelectorAll(){throw Error()}},note).warning,/无效/);
});

test('draft checks permit work in progress, G5 checks approvals and plan visibility', t=>{
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'living-gates-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  fs.cpSync(new URL('../examples/ai-interview-coach/',import.meta.url),cwd,{
    recursive:true,filter:file=>!['exports','node_modules'].includes(path.basename(file))
  });
  const manifestFile = path.join(cwd,'living-prd.json');
  const manifest = JSON.parse(fs.readFileSync(manifestFile));
  const validate = (...args) => spawnSync(process.execPath,['runtime/server/validate.mjs',...args],{cwd,encoding:'utf8'});
  const next = () => spawnSync(process.execPath,[path.resolve('tests/next_review.mjs')],{cwd,encoding:'utf8'});
  assert.equal(validate('--delivery').status,0);
  assert.equal(JSON.parse(next().stdout).next.gate,'G5');
  manifest.modules.find(m=>m.id==='plan').hidden=false;
  manifest.modules[0].status='draft';
  manifest.modules.find(m=>m.id==='shaping-brief').status='draft';
  manifest.modules.find(m=>m.id==='design-system').status='draft';
  fs.writeFileSync(manifestFile,JSON.stringify(manifest));
  assert.equal(validate().status,0);
  const before=fs.readFileSync(manifestFile,'utf8');
  const queue=JSON.parse(next().stdout);
  assert.equal(queue.next.id,'shaping-brief');
  assert.deepEqual(queue.tasks.map(t=>t.gate),['G0','G2','G3-R1','G5']);
  assert.equal(fs.readFileSync(manifestFile,'utf8'),before);
  const result=validate('--delivery');
  assert.equal(result.status,1);
  assert.match(result.stderr,/隐藏计划/);
  assert.match(result.stderr,/未确认 product-definition/);
  assert.match(result.stderr,/未确认 shaping-brief/);
  assert.match(result.stderr,/未确认 design-system/);
  const file=path.join(cwd,'annotations/prep-home.json');
  const data=JSON.parse(fs.readFileSync(file));
  data.annotations[0].requirementId='F-int-01';
  fs.writeFileSync(file,JSON.stringify(data));
  assert.equal(next().status,1);
  assert.match(validate().stderr,/prep-home.*F-int-01/);
});
