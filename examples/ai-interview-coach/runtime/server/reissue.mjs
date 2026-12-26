// Start from a verified copy of the issued workspace. Never import a customer's
// files, rewrite the old export, or assume a request means approval.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import { assertManifest, loadManifest, reviewState, safeRelative, runtimeDir } from './lib.mjs';
import { checkText } from '../public/delivery.mjs';

function prepare() {
  const keys = ['from','to','ticket','page','number','rule','summary','affected'];
  const options = Object.fromEntries(keys.map(k => [k,{type:'string'}]));
  const {values:v} = parseArgs({options:{...options,apply:{type:'boolean'}}});
  if (keys.some(k => !v[k]?.trim())) throw Error('必填选项：--' + keys.join(' --'));
  const file = safeRelative('living-prd.json').absolute;
  const original = fs.readFileSync(file,'utf8');
  const manifest = loadManifest();
  const old = manifest.product.revision;
  if (!old || old.id !== v.from) throw Error('来源版本不匹配，请先核对原交付包');
  const history = [...(old.reissue?.history ?? []),{version:old.id,ticket:old.reissue?.ticket ?? null}];
  if (history.some(h => h.version === v.to || h.ticket === v.ticket)) throw Error('版本或反馈编号已使用');
  try {
    execFileSync(process.execPath,[path.join(runtimeDir,'server/validate.mjs'),'--delivery'],{stdio:'pipe',timeout:10000});
  } catch { throw Error('原版本未通过 G5，请先恢复已交付的副本'); }
  const matches = manifest.pages.filter(p => p.id === v.page || p.title === v.page);
  if (matches.length !== 1) throw Error('页面不存在或重名，请核实所属模块与页面 ID');
  const [page] = matches;
  const owner = manifest.modules.find(m => m.id === page?.moduleId);
  if (!owner || (owner.kind ?? 'prd') !== 'prd' || owner.hidden) throw Error('反馈未定位到公开页面');
  const notes = JSON.parse(fs.readFileSync(safeRelative(page.annotationFile).absolute,'utf8')).annotations;
  const note = notes.find(n => n.external === true && String(n.number) === v.number && n.requirementId === v.rule);
  if (!note) throw Error('反馈与原公开标注的序号或功能编号不匹配');
  const affected = [...new Set(['plan',owner.id,...v.affected.split(',').map(s=>s.trim())])];
  const baseline = Object.fromEntries(manifest.modules.map(m => [m.id,reviewState(manifest,m).fingerprint]));
  const summary = checkText(v.summary.trim(),'公开变更摘要');
  if (summary.includes(v.ticket)) throw Error('请从公开摘要移除内部反馈编号');
  manifest.product.revision = {id:v.to,simulated:old.simulated,affected,reissue:{
    from:v.from,ticket:v.ticket,page:page.id,number:note.number,rule:v.rule,noteId:note.id,
    history,baseline,summary
  }};
  for (const mod of manifest.modules.filter(m => affected.includes(m.id))) {
    mod.status = 'draft';
    delete mod.reviewedDigest;
    if (mod.id === 'plan') mod.hidden = false;
  }
  assertManifest(manifest);
  console.log(v.from,'→',v.to, v.ticket, page.title, '#' + note.number, v.rule);
  console.log('退回复核',affected.join(', '));
  console.log('对外摘要',summary);
  if (!v.apply) return console.log('仅预览。核对后在副本添加 --apply');
  const staging = fs.mkdtempSync(path.join(path.dirname(file),'.revision-'));
  try {
    const next = path.join(staging,'next');
    fs.writeFileSync(next,JSON.stringify(manifest,null,2)+'\n',{mode:fs.statSync(file).mode});
    if (fs.readFileSync(file,'utf8') !== original) throw Error('清单已变化，请重新核对');
    fs.renameSync(next,file);
  } finally { fs.rmSync(staging,{recursive:true,force:true}); }
  console.log('已登记。请在对应标注记录脱敏反馈并更新计划。');
}

try { prepare(); } catch (error) { console.error(error.message); process.exitCode = 1; }
