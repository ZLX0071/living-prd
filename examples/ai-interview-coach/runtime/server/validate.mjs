import { checkDemo, selectedFiles } from './demo.mjs';
import { checkReferences } from '../public/trace.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { recipientData, openFeedback, reviewState, assertAnnotations, loadManifest, safeRelative, workspace } from './lib.mjs';

const recipient = process.argv.includes('--recipient');
const delivery = recipient || process.argv.includes('--delivery');
const errors = [];
let manifest;
try {
  manifest = loadManifest();
} catch (error) {
  console.error(`Invalid living-prd.json: ${error.message}`);
  process.exit(1);
}
if (!['idea', 'demo'].includes(manifest.product?.source?.mode)) errors.push('product.source.mode must be idea or demo');
if (manifest.product?.source?.mode === 'demo' && (typeof manifest.product.source.path !== 'string' || !manifest.product.source.path.trim())) errors.push('Demo source must record product.source.path');

const pages = new Set(manifest.pages.map((page) => page.id));

const requiredModules = new Map([
  ['product-definition', 'prd/01-product-definition.md'],
  ['users-and-needs', 'prd/02-users-and-needs.md'],
  ['stories-and-journey', 'prd/03-user-stories-and-journey.md'],
  ['metrics-and-north-star', 'prd/04-metrics-and-north-star.md'],
]);
for (const [id, prd] of requiredModules) {
  const module = (manifest.modules || []).find((item) => item.id === id);
  if (!module) errors.push(`Missing required PRD module: ${id}`);
  else {
    if (module.prd !== prd) errors.push(`Required module ${id} must use ${prd}`);
    if ((module.kind || 'prd') !== 'prd') errors.push(`Required module ${id} must have kind prd`);
  }
}

const shapingModules = new Map([
  ['competitive-analysis', ['shaping/00-competitive-analysis.md', 'S0']],
  ['shaping-intake', ['shaping/00-intake.md', 'S1']],
  ['shaping-product', ['shaping/01-product-shaping.md', 'S2']],
  ['shaping-jtbd', ['shaping/02-jtbd.md', 'S3']],
  ['shaping-scope', ['shaping/03-scope.md', 'S4']],
  ['shaping-flows', ['shaping/04-pages-and-flows.md', 'S5']],
  ['shaping-questions', ['shaping/05-open-questions.md', 'S6']],
  ['shaping-brief', ['shaping/06-shaped-brief.md', 'S7']],
]);
for (const [id, [prd, navNumber]] of shapingModules) {
  const module = (manifest.modules || []).find((item) => item.id === id);
  if (!module) errors.push(`Missing shaping module: ${id}`);
  else {
    if (module.kind !== 'shaping') errors.push(`Module ${id} must have kind shaping`);
    if (module.prd !== prd) errors.push(`Shaping module ${id} must use ${prd}`);
    if (module.navNumber !== navNumber) errors.push(`Shaping module ${id} must use navNumber ${navNumber}`);
  }
}

const foundation = (manifest.modules || []).find((module) => module.id === 'foundation');
if (!foundation) errors.push('Missing reference module: foundation');
else {
  if (foundation.kind !== 'reference') errors.push('Module foundation must have kind reference');
  if (foundation.prd !== 'reference/components-and-states.md') errors.push('Module foundation must use reference/components-and-states.md');
  if (foundation.navNumber !== 'R2') errors.push('Module foundation must have navNumber R2');
}

const designSystem = (manifest.modules || []).find((module) => module.id === 'design-system');
if (!designSystem) errors.push('Missing reference module: design-system');
else {
  if (designSystem.kind !== 'reference') errors.push('Module design-system must have kind reference');
  if (designSystem.prd !== 'reference/DESIGN.md') errors.push('Module design-system must use reference/DESIGN.md');
  if (designSystem.navNumber !== 'R1') errors.push('Module design-system must have navNumber R1');
}

const codeEvidence = (manifest.modules || []).find((module) => module.id === 'code-evidence');
if (manifest.product?.source?.mode === 'demo') {
  if (!codeEvidence) errors.push('Demo source requires code-evidence module');
  else {
    if (codeEvidence.kind !== 'shaping') errors.push('Module code-evidence must have kind shaping');
    if (codeEvidence.prd !== 'shaping/00-code-evidence.md') errors.push('Module code-evidence must use shaping/00-code-evidence.md');
    if (codeEvidence.navNumber !== 'C1') errors.push('Module code-evidence must have navNumber C1');
  }
} else if (codeEvidence) errors.push('code-evidence module is only valid for demo source mode');

const plan = (manifest.modules || []).find((module) => module.id === 'plan');
if (!plan) errors.push('Missing process module: plan');
else {
  if (plan.kind !== 'process') errors.push('Module plan must have kind process');
  if (plan.navNumber !== '00') errors.push('Module plan must have navNumber 00');
  if (typeof plan.hidden !== 'boolean') errors.push('Module plan hidden must be boolean');
}

// Draft validation remains available before the first functional module exists.
if (delivery) {
  if (plan?.hidden !== true) errors.push('G5: 隐藏计划模块后再交付');
  const business = manifest.modules.filter(m => (m.kind ?? 'prd') === 'prd' && m.pages.length);
  if (!business.length) errors.push('G5: 尚无绑定原型的正式模块');
  const checkpoints = new Set(['shaping-brief', 'code-evidence', 'plan', 'design-system', 'foundation']);
  for (const module of manifest.modules) {
    if (((module.kind ?? 'prd') === 'prd' || checkpoints.has(module.id)) && module.status !== 'approved') {
      errors.push(`G5: 未确认 ${module.id}`);
    }
  }
}

const source = manifest.product.source;
const inspectFiles = process.argv.includes('--evidence-file');
if (inspectFiles && (source?.mode !== 'demo' || source.evidenceVersion !== 1)) {
  errors.push('--evidence-file 需要启用证据编号的 Demo 工作区');
}
if (source?.mode === 'demo' && (delivery || inspectFiles)) {
  const read = file => fs.readFileSync(safeRelative(file).absolute, 'utf8');
  try {
    const evidence = read('shaping/00-code-evidence.md');
    const design = read('reference/DESIGN.md');
    if (source.evidenceVersion === 1) {
      const modules = manifest.modules.filter(m=>(m.kind ?? 'prd') === 'prd')
        .map(m=>({id:m.id,markdown:read(m.prd),hasPages:m.pages.length>0}));
      const brief = read('shaping/06-shaped-brief.md');
      const files = selectedFiles(process.argv.slice(2), path.resolve(workspace,source.path));
      errors.push(...checkDemo({source,evidence,brief,design,modules},files));
      if (files.size && !errors.length) console.log('已核对证据行号范围，文件数 ' + files.size);
    } else if (source.evidenceVersion !== undefined) {
      errors.push('不支持的 Demo 证据版本');
    } else if (!/\S+:[1-9]\d*/.test(evidence) || !design.split('\n').some(line=>line.trim() && !line.startsWith('#'))) {
      errors.push('Demo 缺少代码证据或设计内容');
    }
  } catch (error) { errors.push('Demo: ' + error.message); }
}

const navNumbers = new Set();
for (const module of manifest.modules || []) {
  if (module.kind === 'process' && module.id !== 'plan') errors.push('Only plan can have kind process');
  if (module.navNumber === undefined) continue;
  if (!/^(?:\d{2}|[CSR]\d+)$/.test(module.navNumber)) errors.push(`Module ${module.id} has invalid navNumber`);
  if (navNumbers.has(module.navNumber)) errors.push(`Module navNumber is duplicated: ${module.navNumber}`);
  navNumbers.add(module.navNumber);
  if (module.hidden !== undefined && typeof module.hidden !== 'boolean') errors.push(`Module ${module.id} hidden must be boolean`);
}

for (const module of manifest.modules || []) {
  if (module.kind !== undefined && !['prd', 'shaping', 'reference', 'process'].includes(module.kind)) errors.push(`Module ${module.id} has invalid kind`);
}

for (const module of manifest.modules || []) {
  try { if (!fs.statSync(safeRelative(module.prd).absolute).isFile()) throw new Error(); } catch { errors.push(`Missing PRD: ${module.prd}`); }
}

for (const page of manifest.pages || []) {
  if (!['desktop', 'mobile'].includes(page.device)) errors.push(`Page ${page.id} has invalid device`);
  if (path.basename(page.file, path.extname(page.file)) !== page.id) errors.push(`Page ${page.id} file basename must match its id`);
  if (!Number.isInteger(page.viewport?.width) || page.viewport.width <= 0 || !Number.isInteger(page.viewport?.height) || page.viewport.height <= 0) errors.push(`Page ${page.id} has invalid viewport`);
  if (!Number.isInteger(page.canvas?.x) || page.canvas.x < 0 || !Number.isInteger(page.canvas?.y) || page.canvas.y < 0) errors.push(`Page ${page.id} has invalid canvas coordinates`);
  for (const field of ['file', 'annotationFile']) {
    try { if (!fs.statSync(safeRelative(page[field]).absolute).isFile()) throw new Error(); } catch { errors.push(`Page ${page.id} missing ${field}: ${page[field]}`); }
  }
  try {
    const annotations = JSON.parse(fs.readFileSync(safeRelative(page.annotationFile).absolute, 'utf8'));
    assertAnnotations(page, annotations);
    if (delivery) {
      for (const note of openFeedback(annotations.annotations)) errors.push('G5: 反馈未关闭 ' + page.id + ' / ' + note.id);
    }
    const owner = manifest.modules.find(m => m.id === page.moduleId);
    checkReferences(fs.readFileSync(safeRelative(owner.prd).absolute, 'utf8'), annotations.annotations);
  } catch (error) { errors.push(`Invalid annotations for ${page.id}: ${error.message}`); }
}

const canvasCard = { width: 440, height: 300, gap: 40 };
for (let index = 0; index < (manifest.pages || []).length; index++) for (let next = index + 1; next < manifest.pages.length; next++) {
  const a = manifest.pages[index], b = manifest.pages[next];
  if (!a.canvas || !b.canvas) continue;
  const overlap = a.canvas.x < b.canvas.x + canvasCard.width + canvasCard.gap && a.canvas.x + canvasCard.width + canvasCard.gap > b.canvas.x && a.canvas.y < b.canvas.y + canvasCard.height + canvasCard.gap && a.canvas.y + canvasCard.height + canvasCard.gap > b.canvas.y;
  if (overlap) errors.push(`Canvas cards overlap or have less than ${canvasCard.gap}px gap: ${a.id}, ${b.id}`);
}

for (const relation of manifest.relations || []) {
  if (!pages.has(relation.from) || !pages.has(relation.to)) errors.push(`Relation ${relation.id} references a missing page`);
}

if (manifest.product.revision && (process.argv.includes('--review') || delivery)) {
  const { affected, reissue } = manifest.product.revision;
  const ids = reissue ? new Set([...Object.keys(reissue.baseline),...manifest.modules.map(m => m.id)]) : affected;
  for (const id of ids) {
    try {
      const mod = manifest.modules.find(m => m.id === id);
      if (!mod) throw Error('原版模块缺失，请核对影响范围');
      const review = reviewState(manifest,mod);
      if (review.drift) errors.push('G5: 未列入影响范围的变化 ' + id);
      if (review.missingFeedback && delivery) errors.push('G5: 客户反馈未登记或未解决 ' + reissue.ticket);
      if (process.argv.includes('--review')) console.log(id, review.digest, review.label);
      if (delivery && affected.includes(id) && !review.current) errors.push('G5: 本版待复核 ' + id);
    } catch (error) { errors.push(id + ': ' + error.message); }
  }
}

if (recipient && !errors.length) {
  try { recipientData(manifest); }
  catch (error) { errors.push('对外预检：' + error.message); }
}
if (errors.length) {
  console.error(errors.map((item) => `- ${item}`).join('\n'));
  process.exit(1);
}
console.log(`Valid: ${manifest.modules.length} modules, ${manifest.pages.length} pages, ${manifest.relations.length} relations in ${workspace}`);
