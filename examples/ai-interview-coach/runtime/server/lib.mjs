import { checkText, publicPrd, publicNotes } from '../public/delivery.mjs';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const runtimeDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const workspace = path.dirname(runtimeDir);

export function loadManifest() {
  const manifest = JSON.parse(fs.readFileSync(safeRelative('living-prd.json').absolute, 'utf8'));
  assertManifest(manifest);
  return manifest;
}

export function safeRelative(relative) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative) || relative.includes('\0')) throw new Error('Invalid path');
  const normalized = path.posix.normalize(relative.replaceAll('\\', '/'));
  if (relative.replaceAll('\\', '/').split('/').includes('..') || path.posix.isAbsolute(normalized)) throw new Error('Path escapes workspace');
  let current = workspace;
  for (const part of normalized.split('/')) {
    current = path.join(current, part);
    if (fs.lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Symbolic links are not allowed');
  }
  const absolute = path.resolve(workspace, normalized);
  if (absolute !== workspace && !absolute.startsWith(workspace + path.sep)) throw new Error('Path escapes workspace');
  return { normalized, absolute };
}

export function editablePaths(manifest = loadManifest()) {
  const files = new Set(['living-prd.json']);
  for (const module of manifest.modules || []) files.add(module.prd);
  for (const page of manifest.pages || []) {
    files.add(page.file);
    files.add(page.annotationFile);
  }
  const shared = safeRelative('prototypes/shared').absolute;
  if (fs.existsSync(shared)) {
    for (const entry of fs.readdirSync(shared, { withFileTypes: true })) {
      if (entry.isFile() && ['.css', '.js', '.json'].includes(path.extname(entry.name))) files.add(`prototypes/shared/${entry.name}`);
    }
  }
  return files;
}

export function assertEditable(relative, manifest = loadManifest()) {
  const resolved = safeRelative(relative);
  if (!editablePaths(manifest).has(resolved.normalized)) throw new Error('File is outside the content contract');
  const extension = path.extname(resolved.absolute);
  if (!['.md', '.html', '.json', '.css', '.js'].includes(extension)) throw new Error('Unsupported file type');
  if (!fs.statSync(resolved.absolute, { throwIfNoEntry: false })?.isFile()) throw new Error('File must exist and cannot be a symbolic link');
  return resolved.absolute;
}

export function assertManifest(manifest) {
  if (manifest?.schemaVersion !== 1 || !manifest.product) throw new Error('Expected schemaVersion 1 and product');
  for (const field of ['modules', 'pages', 'relations']) {
    if (!Array.isArray(manifest[field])) throw new Error(`Expected ${field} array`);
    const ids = new Set();
    for (const item of manifest[field]) {
      if (typeof item?.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id)) throw new Error(`Invalid id in ${field}`);
      if (ids.has(item.id)) throw new Error(`Duplicate id in ${field}: ${item.id}`);
      ids.add(item.id);
    }
  }
  const revision = manifest.product.revision;
  if (revision !== undefined && (!revision || typeof revision.id !== 'string' ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(revision.id) ||
      (revision.simulated !== undefined && typeof revision.simulated !== 'boolean') ||
      !Array.isArray(revision.affected) || !revision.affected.length ||
      new Set(revision.affected).size !== revision.affected.length ||
      revision.affected.some(id => !manifest.modules.some(m => m.id === id)))) {
    throw new Error('product.revision 需要版本 id 和不重复的受影响模块 affected');
  }
  const follow = revision?.reissue;
  if (follow !== undefined) {
    const key = v => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(v);
    const page = manifest.pages.find(p => p.id === follow?.page);
    const owner = manifest.modules.find(m => m.id === page?.moduleId);
    if (!follow || !key(follow.from) || !key(follow.ticket) ||
        !Array.isArray(follow.history) || follow.history.at(-1)?.version !== follow.from ||
        follow.history.some(h => !key(h?.version) || h.version === revision.id || h.ticket === follow.ticket) ||
        typeof follow.summary !== 'string' || !follow.summary.trim() || follow.summary.length > 240 ||
        !owner || owner.hidden || (owner.kind ?? 'prd') !== 'prd' ||
        !revision.affected.includes('plan') || !revision.affected.includes(owner.id) ||
        !Number.isSafeInteger(follow.number) || follow.number < 1 || !follow.rule || !follow.noteId ||
        !follow.baseline || typeof follow.baseline !== 'object' || Array.isArray(follow.baseline)) {
      throw Error('二次交付需要有效的来源版本、反馈定位、公开摘要和原版记录');
    }
  }
  const owners = new Map();
  for (const module of manifest.modules) {
    if (!/^(prd|reference|shaping)\/.+\.md$/.test(module.prd) || !Array.isArray(module.pages)) throw new Error(`Invalid prd or pages for ${module.id}`);
    safeRelative(module.prd);
    for (const id of module.pages) {
      if (owners.has(id)) throw new Error(`Duplicate page reference: ${id}`);
      owners.set(id, module.id);
    }
  }
  for (const page of manifest.pages) {
    if (!owners.has(page.id) || owners.get(page.id) !== page.moduleId) throw new Error(`Page owner mismatch: ${page.id}`);
    owners.delete(page.id);
    if (!/^prototypes\/pages\/.+\.html$/.test(page.file) || !/^annotations\/.+\.json$/.test(page.annotationFile)) throw new Error(`Invalid file paths for ${page.id}`);
    safeRelative(page.file);
    safeRelative(page.annotationFile);
  }
  if (owners.size) throw new Error(`Missing page: ${owners.keys().next().value}`);
}

export function assertAnnotations(page, annotations) {
  const errors = [];
  if (!Array.isArray(annotations?.annotations)) throw new Error('Expected annotations array');
  if (annotations.pageId !== page.id) errors.push(`Annotation pageId mismatch for ${page.id}`);
  const ids = new Set(); const numbers = new Set();
  for (const annotation of annotations.annotations || []) {
    if (!annotation || typeof annotation.id !== 'string' || !annotation.id.trim()) throw new Error('Invalid annotation id');
    if (!Number.isSafeInteger(annotation.number) || annotation.number < 1) errors.push(`Invalid annotation number on ${page.id}`);
    if (annotation.status !== undefined && !['active', 'resolved'].includes(annotation.status)) errors.push(`Invalid annotation status on ${page.id}`);
    if (annotation.external !== undefined && typeof annotation.external !== 'boolean') errors.push('Invalid external flag on ' + annotation.id);
    if (annotation.feedback !== undefined) {
      if (!Array.isArray(annotation.feedback)) throw Error('Expected feedback array');
      let status;
      for (const entry of annotation.feedback) {
        if (!['reply','resolve','reopen'].includes(entry?.action) ||
            ![entry.author,entry.message,entry.at].every(v => typeof v === 'string' && v.trim()) ||
            !Number.isFinite(Date.parse(entry.at))) throw Error('Invalid feedback on ' + annotation.id);
        if (status === 'resolved' && entry.action !== 'reopen') errors.push('Reopen feedback first: ' + annotation.id);
        status = entry.action === 'resolve' ? 'resolved' : 'active';
      }
      if (status && status !== annotation.status) errors.push('Feedback status mismatch: ' + annotation.id);
    }
    if (ids.has(annotation.id)) errors.push(`Duplicate annotation id ${annotation.id}`); ids.add(annotation.id);
    if (numbers.has(annotation.number)) errors.push(`Duplicate annotation number on ${page.id}: ${annotation.number}`); numbers.add(annotation.number);
    if (![annotation.x, annotation.y].every((n) => typeof n === 'number' && n >= 0 && n <= 1)) errors.push(`Annotation ${annotation.id} has invalid coordinates`);
    if (annotation.coordinateSpace && annotation.coordinateSpace !== 'document') errors.push(`Annotation ${annotation.id} has invalid coordinateSpace`);
    if (annotation.target !== undefined && (typeof annotation.target !== 'string' || !annotation.target.trim())) errors.push(`Annotation ${annotation.id} has invalid target`);
    if (annotation.anchor !== undefined && ![annotation.anchor?.x, annotation.anchor?.y].every((n) => typeof n === 'number' && n >= 0 && n <= 1)) errors.push(`Annotation ${annotation.id} has invalid anchor`);
  }
  if (errors.length) throw new Error(errors.join('; '));
}

export function openFeedback(notes) {
  return notes.filter(note => note.feedback?.length && note.status !== 'resolved');
}

// A review stamp detects changed inputs. Only a human decision grants approval.
export function reviewState(manifest, module) {
  const { revision } = manifest.product;
  const pages = manifest.pages.filter(p => module.pages.includes(p.id));
  const relations = manifest.relations.filter(r => module.pages.includes(r.from) || module.pages.includes(r.to));
  const files = [module.prd, ...pages.flatMap(p => [p.file, p.annotationFile])];
  if (pages.length) {
    files.push(...[...editablePaths(manifest)].filter(f => f.startsWith('prototypes/shared/')).sort());
  }
  const follow = revision?.reissue;
  let missingFeedback = false;
  const pending = pages.flatMap(page => {
    const notes = JSON.parse(fs.readFileSync(assertEditable(page.annotationFile, manifest), 'utf8'));
    assertAnnotations(page, notes);
    if (follow?.page === page.id) {
      const item = notes.annotations.find(n => n.id === follow.noteId && n.external === true &&
        n.number === follow.number && n.requirementId === follow.rule);
      const start = item?.feedback?.findIndex(e => e.ticket === follow.ticket && e.from === follow.from &&
        ['reply','reopen'].includes(e.action)) ?? -1;
      missingFeedback = start < 0 || !item.feedback.slice(start + 1).some(e => e.action === 'resolve');
    }
    return openFeedback(notes.annotations);
  }).length;
  const { status, reviewedDigest, hidden, ...scope } = module;
  const inputs = [scope,pages.map(({canvas,...page}) => page),relations,
    files.map(f => [f,fs.readFileSync(assertEditable(f,manifest),'utf8')])];
  const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const fingerprint = hash([Boolean(hidden),...inputs]);
  const digest = hash([revision?.id, Boolean(revision?.simulated), ...inputs,
    ...(follow ? [follow,Boolean(hidden && module.id !== 'plan')] : [])]);
  const affected = revision?.affected.includes(module.id);
  const drift = Boolean(follow && !affected && follow.baseline[module.id] !== fingerprint);
  const current = !pending && !drift && !missingFeedback && status === 'approved' && (!affected || digest === reviewedDigest);
  const version = revision ? `版本 ${revision.id} · ${revision.simulated ? '模拟评审 · ' : ''}${current ? (affected ? '本版已确认' : '沿用原确认') : '待复核'}` : '';
  const label = [version, drift ? '未列入影响范围的变化' : '', missingFeedback ? '客户反馈未登记或未解决' : '', pending ? pending + ' 条反馈待处理' : ''].filter(Boolean).join(' · ');
  const token = createHash('sha256').update(JSON.stringify([manifest, digest])).digest('hex');
  return { digest, current, label, token, fingerprint, drift, missingFeedback };
}

// Both CLI preflight and the live preview use this exact public projection.
export function recipientData(manifest) {
  let omitted = 0;
  const modules = manifest.modules.filter(m => (m.kind ?? 'prd') === 'prd' && !m.hidden).map(m => {
    if (!m.prd.startsWith('prd/') || m.prd === 'prd/00-plan.md') throw Error('请核对正式文档路径');
    const review = reviewState(manifest,m);
    if (!review.current) throw Error(m.id + ' 待复核');
    const read = file => fs.readFileSync(assertEditable(file,manifest),'utf8');
    const prd = publicPrd(read(m.prd),m.id);
    const pages = m.pages.map(id => {
      const page = manifest.pages.find(p => p.id === id);
      const items = JSON.parse(read(page.annotationFile)).annotations;
      const notes = publicNotes(prd,items,id);
      omitted += items.length - notes.length;
      const { width, height } = page.viewport;
      return { title:checkText(page.title,id), file:page.file, viewport:{width,height}, notes };
    });
    return { title:checkText(m.title,m.id), prd, pages, token:review.token };
  });
  if (!modules.some(m => m.pages.length)) throw Error('没有可交付的正式原型');
  const { name,revision } = manifest.product;
  const change = revision?.reissue;
  if (change?.summary.includes(change.ticket)) throw Error('请从公开摘要移除内部反馈编号');
  const update = change ? { from:change.from, summary:checkText(change.summary,'公开变更摘要') } : null;
  return { name:checkText(name,'产品名'),update,version:revision?.id || '',simulated:revision?.simulated === true,modules,omitted };
}
