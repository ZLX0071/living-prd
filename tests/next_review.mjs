// Run from a trusted local Living PRD workspace. This command never edits a review.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const runtime = path.resolve('runtime/server');
function validate(flag) {
  const result = spawnSync(process.execPath,[path.join(runtime,'validate.mjs'),flag],{encoding:'utf8'});
  if (result.status !== 0) throw Error(result.stderr || result.error?.message || '校验失败');
}

const basics = ['product-definition','users-and-needs','stories-and-journey','metrics-and-north-star'];
function stage(mod) {
  if (mod.kind === 'shaping') return 'G0';
  if (mod.id === 'plan') return 'G1';
  if (basics.includes(mod.id)) return 'G2';
  if (mod.id === 'design-system') return 'G3-R1';
  if (mod.id === 'foundation') return 'G3-R2';
  return 'G4';
}

async function queue() {
  validate('--review');
  const {loadManifest,reviewState} = await import(pathToFileURL(path.join(runtime,'lib.mjs')));
  const manifest = loadManifest();
  const affected = new Set(manifest.product.revision?.affected);
  const tasks = [];
  let business = false;
  for (const mod of manifest.modules) {
    const gate = stage(mod);
    const required = affected.has(mod.id) || ['code-evidence','shaping-brief','plan','design-system','foundation'].includes(mod.id)
      || (mod.kind ?? 'prd') === 'prd';
    if (gate === 'G4' && (mod.kind ?? 'prd') === 'prd' && mod.pages.length) business = true;
    if (!required && !mod.pages.length) continue;
    const review = reviewState(manifest,mod);
    if (review.current) continue;
    tasks.push({gate,id:mod.id,reason:review.label || '待审核',digest:review.digest});
  }
  if (!business) tasks.push({gate:'G4',reason:'按计划实现首个业务模块并绑定原型'});
  if (!manifest.modules.find(m=>m.id==='plan')?.hidden) tasks.push({gate:'G5',reason:'收口后隐藏计划'});
  tasks.sort((a,b)=>a.gate.localeCompare(b.gate));
  if (!tasks.length) {
    validate('--delivery');
    tasks.push({gate:'G5',reason:'结构通过，复测交互、导出并从新包验收'});
  }
  console.log(JSON.stringify({version:manifest.product.revision?.id ?? null,next:tasks[0],tasks},null,2));
}
queue().catch(error=>{console.error(error.message);process.exitCode=1});
