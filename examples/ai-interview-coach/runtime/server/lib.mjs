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
  const pending = pages.flatMap(page => {
    const notes = JSON.parse(fs.readFileSync(assertEditable(page.annotationFile, manifest), 'utf8'));
    assertAnnotations(page, notes);
    return openFeedback(notes.annotations);
  }).length;
  const { status, reviewedDigest, hidden, ...scope } = module;
  const digest = createHash('sha256').update(JSON.stringify([
    revision?.id, Boolean(revision?.simulated), scope, pages.map(({canvas, ...page}) => page), relations,
    files.map(f => [f, fs.readFileSync(assertEditable(f, manifest), 'utf8')])
  ])).digest('hex');
  const affected = revision?.affected.includes(module.id);
  const current = !pending && status === 'approved' && (!affected || digest === reviewedDigest);
  const version = revision ? `版本 ${revision.id} · ${revision.simulated ? '模拟评审 · ' : ''}${current ? (affected ? '本版已确认' : '沿用原确认') : '待复核'}` : '';
  const label = [version, pending ? pending + ' 条反馈待处理' : ''].filter(Boolean).join(' · ');
  const token = createHash('sha256').update(JSON.stringify([manifest, digest])).digest('hex');
  return { digest, current, label, token };
}
