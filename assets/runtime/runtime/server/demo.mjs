// The workspace can travel without its source. Only read source files named by
// the caller, never paths inferred from Markdown or a copied manifest.
import fs from 'node:fs';
import path from 'node:path';
import { outsideFences } from '../public/trace.mjs';

const evidenceKinds = ['已实现事实','有证据推断','待确认','疑似技术偶然或缺陷'];
const actions = ['保留','修订','删除','新增','暂缓','待确认','已取代'];

function entries(text, type, errors) {
  const result = new Map();
  let current;
  for (const line of outsideFences(text)) {
    if (/^ {0,3}#{1,6}\s/.test(line)) {
      const match = line.match(/^ {0,3}#{1,6}\s+([EDV]-\d+|F-[a-z0-9-]+-\d+)\s+(\S+)/);
      current = null;
      if (!match || !match[1].startsWith(type+'-')) continue;
      const [, id, kind] = match;
      if (result.has(id)) errors.push('重复编号 ' + id);
      current = { id, kind, body:'' };
      result.set(id,current);
    } else if (current) current.body += line + '\n';
  }
  return result;
}

function citations(entry, errors, selected) {
  const matches = [...entry.body.matchAll(/`([^`\r\n]+):([1-9]\d*)(?:-([1-9]\d*))?`/g)];
  if (!matches.length) errors.push(entry.id + ' 缺少代码证据，请用反引号包裹 path:line');
  for (const [,file,start,end=start] of matches) {
    if (/^(?:[a-z]:|\/|path\/to\/)|(?:^|\/)\.\.(?:\/|$)|\\/i.test(file) || +end < +start) {
      errors.push(entry.id + ' 证据位置无效 ' + file);
    } else if (selected.size && !selected.has(file)) {
      errors.push(entry.id + ' 未指定核对文件 ' + file);
    } else if (selected.has(file) && +end > selected.get(file)) {
      errors.push(entry.id + ' 行号越界 ' + file + ':' + end);
    }
  }
}

export function checkDemo({source, evidence, brief, design, modules}, selected = new Map()) {
  const errors = [];
  evidence = [...outsideFences(evidence)].join('\n');
  design = [...outsideFences(design)].join('\n');
  const facts = entries(evidence,'E',errors);
  const decisions = entries(brief,'D',errors);
  const visuals = entries(design,'V',errors);
  if (!/^快照[：:][ \t]*[^\s\[]/m.test(evidence)) errors.push('C1 缺少代码快照');
  if (![...facts.values()].some(e=>e.kind==='已实现事实')) errors.push('C1 缺少已实现事实');
  for (const entry of facts.values()) {
    if (!evidenceKinds.includes(entry.kind)) errors.push(entry.id + ' 证据分类无效');
    citations(entry,errors,selected);
  }
  if (!decisions.size) errors.push('S7 缺少意图决定');
  for (const {id,kind,body} of decisions.values()) {
    if (!actions.includes(kind)) errors.push(id + ' 决定类型无效');
    if (['保留','修订','新增'].includes(kind) && /\[待(?:确认|提取|记录)/.test(body)) {
      errors.push(id + ' 采纳的决定仍含占位内容');
    }
    const refs = body.match(/\bE-\d+\b/g) || [];
    if (!refs.length && kind !== '新增') errors.push(id + ' 缺少 E 编号');
    if (kind === '新增' && !/用户确认[：:][ \t]*[^\s\[]/.test(body)) errors.push(id + ' 新增规则缺少用户确认依据');
    for (const ref of refs) if (!facts.has(ref)) errors.push(id + ' 未找到证据 ' + ref);
  }
  if (source.designSource) {
    if (!design.includes(source.designSource) || !/^适用范围[：:][ \t]*[^\s\[]/m.test(design) ||
        !/^实现差异[：:][ \t]*[^\s\[]/m.test(design)) errors.push('R1 缺少独立规范来源、适用范围或实现差异');
  } else {
    const observed = [...visuals.values()].filter(v=>v.kind==='已观察');
    if (!observed.length) errors.push('R1 缺少已观察的设计证据');
    for (const entry of observed) citations(entry,errors,selected);
  }
  for (const {id,markdown,hasPages} of modules) {
    const features = entries(markdown,'F',errors);
    if (hasPages && !features.size) errors.push(id + ' 缺少功能编号');
    const sections = features.size ? features.values() : [{id,body:[...outsideFences(markdown)].join('\n')}];
    for (const section of sections) {
      const refs = [...section.body.matchAll(/^\s*(?:- )?依据[：:]([^\n]+)/gm)].flatMap(m=>m[1].match(/\bD-\d+\b/g)||[]);
      if (!refs.length) errors.push(section.id + ' 缺少决定依据 D 编号');
      for (const ref of refs) {
        if (!['保留','修订','新增'].includes(decisions.get(ref)?.kind)) errors.push(section.id + ' 引用了未采纳或不存在的决定 ' + ref);
      }
    }
  }
  return errors;
}

export function selectedFiles(args, root) {
  const files = new Map();
  for (const [index,arg] of args.entries()) {
    if (arg !== '--evidence-file') continue;
    const input = args[index+1];
    if (!input || input.startsWith('--')) throw Error('--evidence-file 缺少文件参数');
    const file = path.resolve(input);
    const stat = fs.lstatSync(file);
    const relative = path.relative(fs.realpathSync(root),fs.realpathSync(file)).split(path.sep).join('/');
    if (!relative || relative.startsWith('../') || path.isAbsolute(relative) || stat.isSymbolicLink() ||
        !stat.isFile() || stat.size > 2_000_000 ||
        /(^|\/)(\.|node_modules\/|vendor\/|dist\/|build\/)|(?:secret|credential|password|\.min\.)/i.test(relative) ||
        !/\.(?:[cm]?[jt]sx?|html?|css|scss|vue|svelte|py|go|rs|java|kt|swift|dart|rb|php)$/i.test(relative)) {
      throw Error('仅可显式指定 Demo 目录内的小型普通源码文件');
    }
    const text = fs.readFileSync(file,'utf8');
    files.set(relative,text ? text.split(/\r?\n/).length - Number(text.endsWith('\n')) : 0);
  }
  return files;
}
