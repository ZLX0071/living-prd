import { execFileSync } from 'node:child_process';

import { checkReferences } from '../public/trace.mjs';
import http from 'node:http';
import { annotationTable } from '../public/export-markdown.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { recipientData, reviewState, assertAnnotations, assertManifest, assertEditable, loadManifest, runtimeDir, safeRelative, workspace } from './lib.mjs';

const port = Number(process.env.PORT || 4173);
const publicDir = path.join(runtimeDir, 'public');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

function json(res, status, value) { send(res, status, JSON.stringify(value), 'application/json; charset=utf-8'); }

async function body(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 20 * 1024 * 1024) throw new Error('Request too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function serveFile(res, absolute) {
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) return send(res, 404, 'Not found', 'text/plain');
  send(res, 200, fs.readFileSync(absolute), mime[path.extname(absolute)] || 'application/octet-stream');
}

function vendorFile(urlPath) {
  const vendors = {
    '/vendor/marked.js': 'node_modules/marked/lib/marked.esm.js',
    '/vendor/mermaid.js': 'node_modules/mermaid/dist/mermaid.esm.min.mjs',
    '/vendor/html2canvas.umd.js': 'node_modules/html2canvas/dist/html2canvas.min.js'
  };
  if (vendors[urlPath]) return path.join(workspace, vendors[urlPath]);
  if (urlPath.startsWith('/vendor/chunks/')) {
    const relative = urlPath.slice('/vendor/'.length);
    const base = path.join(workspace, 'node_modules', 'mermaid', 'dist');
    const absolute = path.resolve(base, relative);
    return absolute.startsWith(base + path.sep) ? absolute : null;
  }
  return null;
}

function dataUrlToBuffer(value) {
  const match = /^data:image\/png;base64,(.+)$/.exec(value || '');
  if (!match) throw new Error('Screenshot must be a PNG data URL');
  const png = Buffer.from(match[1], 'base64');
  if (!png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) throw new Error('Invalid PNG signature');
  return png;
}

function deliveryPreview() {
  try {
    execFileSync(process.execPath, [path.join(runtimeDir,'server/validate.mjs'),'--delivery'],
      {cwd:workspace,stdio:'pipe',timeout:10000});
  } catch {
    throw Error('交付检查未通过。请运行 npm run validate -- --delivery 查看待处理项。');
  }
  return recipientData(loadManifest());
}

const server = http.createServer(async (req, res) => {
  try {
    // A loopback listener alone does not establish the browser's request origin.
    const host = req.headers.host;
    const localPort = server.address().port;
    if (host !== `127.0.0.1:${localPort}` && host !== `localhost:${localPort}`) {
      return json(res, 403, { error: '请使用服务启动时显示的本机地址。' });
    }
    const origin = `http://${host}`;
    const url = new URL(req.url, origin);
    if (url.origin !== origin || (req.headers.origin !== undefined && req.headers.origin !== origin) ||
        (url.pathname.startsWith('/api/') && req.headers['sec-fetch-site'] === 'cross-site')) {
      return json(res, 403, { error: '请从当前工作区访问本地服务。' });
    }
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'GET' && url.pathname === '/api/manifest') return json(res, 200, loadManifest());
    if (req.method === 'GET' && url.pathname === '/api/delivery') return json(res,200,deliveryPreview());
    if (req.method === 'GET' && url.pathname === '/api/export-review') {
      const manifest = loadManifest();
      const module = manifest.modules.find(m => m.id === url.searchParams.get('id'));
      if (!module || module.kind === 'process') throw new Error('该模块不可导出');
      return json(res, 200, { manifest, ...reviewState(manifest, module) });
    }
    if (req.method === 'GET' && url.pathname === '/api/file') {
      const relative = url.searchParams.get('path');
      const absolute = assertEditable(relative);
      return json(res, 200, { path: relative, content: fs.readFileSync(absolute, 'utf8') });
    }
    if (req.method === 'PUT' && url.pathname === '/api/file') {
      const payload = await body(req);
      const manifest = loadManifest();
      const absolute = assertEditable(payload.path, manifest);
      if (typeof payload.content !== 'string') throw new Error('content must be a string');
      const currentContent = fs.readFileSync(absolute, 'utf8');
      if (payload.expectedContent !== undefined && payload.expectedContent !== currentContent) {
        return json(res, 409, { error: '文件已被其他编辑器更新。', currentContent });
      }
      if (path.extname(absolute) === '.json') {
        const parsed = JSON.parse(payload.content);
        const relative = safeRelative(payload.path).normalized;
        if (relative === 'living-prd.json') assertManifest(parsed);
        const page = manifest.pages.find((item) => item.annotationFile === relative);
        if (page) assertAnnotations(page, parsed);
      }
      const staging = fs.mkdtempSync(path.join(path.dirname(absolute), '.save-'));
      try {
        const file = path.join(staging, 'content');
        fs.writeFileSync(file, payload.content, { mode: fs.statSync(absolute).mode });
        fs.renameSync(file, absolute);
      } finally {
        fs.rmSync(staging, { recursive: true, force: true });
      }
      return json(res, 200, { ok: true, path: payload.path });
    }
    if (req.method === 'POST' && url.pathname === '/api/export') {
      const payload = await body(req);
      const manifest = loadManifest();
      const module = manifest.modules.find((item) => item.id === payload.moduleId);
      if (!module) throw new Error('Unknown module');
      if (module.kind === 'process') throw new Error('过程产物不可导出');
      const review = reviewState(manifest, module);
      if ((manifest.product.revision || payload.token !== undefined) && payload.token !== review.token) {
        return json(res, 409, { error: '导出期间工作区已更新，请刷新后重新导出。' });
      }
      const stamp = new Date().toISOString().replaceAll(':', '-').replace(/\.\d{3}Z$/, 'Z');
      const expected = new Set(module.pages);
      const screenshots = payload.screenshots ?? [];
      if (!Array.isArray(screenshots) || screenshots.length !== expected.size) throw new Error(`Expected ${expected.size} screenshots`);
      const images = new Map();
      const prd = fs.readFileSync(assertEditable(module.prd, manifest), 'utf8');
      const lines = [prd.trimEnd(), ''];
      if (review.label) lines.unshift('> ' + review.label, '');
      if (expected.size) lines.push('## 原型截图与标注', '');
      for (const screenshot of screenshots) {
        const page = manifest.pages.find((item) => item.id === screenshot.pageId && item.moduleId === module.id);
        if (!page || !expected.delete(page.id)) throw new Error(`Unknown or duplicate page ${screenshot.pageId}`);
        const filename = `${page.id}.png`;
        images.set(filename, dataUrlToBuffer(screenshot.dataUrl));
        const notes = JSON.parse(fs.readFileSync(assertEditable(page.annotationFile, manifest), 'utf8'));
        assertAnnotations(page, notes);
        checkReferences(prd, notes.annotations);
        lines.push(`### ${page.title}`, '', `![${page.title}](./${filename})`, '');
        if (notes.annotations.length) lines.push(...annotationTable(notes.annotations), '');
      }
      if (review.token !== reviewState(loadManifest(), module).token) {
        return json(res, 409, { error: '导出期间工作区已更新，请刷新后重新导出。' });
      }
      const exportsDir = safeRelative('exports').absolute;
      fs.mkdirSync(exportsDir, { recursive: true });
      const folder = fs.mkdtempSync(path.join(exportsDir, `${module.id}-${stamp}-`));
      try {
        for (const [filename, image] of images) fs.writeFileSync(path.join(folder, filename), image);
        fs.writeFileSync(path.join(folder, `${module.id}.md`), lines.join('\n'), 'utf8');
      } catch (error) {
        fs.rmSync(folder, { recursive: true, force: true });
        throw error;
      }
      return json(res, 200, { ok: true, folder: path.relative(workspace, folder), markdown: `${module.id}.md` });
    }
    if (req.method === 'GET' && url.pathname.startsWith('/content/')) {
      const relative = decodeURIComponent(url.pathname.slice('/content/'.length));
      const { absolute, normalized } = safeRelative(relative);
      if (!normalized.startsWith('prototypes/')) assertEditable(normalized);
      return serveFile(res, absolute);
    }
    const vendor = vendorFile(url.pathname);
    if (req.method === 'GET' && vendor) return serveFile(res, vendor);
    if (['/', '/index.html'].includes(url.pathname)) {
      const missing = ['/vendor/marked.js', '/vendor/mermaid.js', '/vendor/html2canvas.umd.js']
        .some(route => !fs.existsSync(vendorFile(route)));
      if (missing) return send(res, 503, '工作区依赖不完整。请在包含 living-prd.json 的目录运行 npm install，完成后刷新此页。', 'text/plain; charset=utf-8');
    }
    const requested = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const absolute = path.resolve(publicDir, requested);
    if (!absolute.startsWith(publicDir + path.sep) && absolute !== path.join(publicDir, 'index.html')) return send(res, 403, 'Forbidden', 'text/plain');
    return serveFile(res, absolute);
  } catch (error) {
    json(res, 400, { error: error.message });
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Living PRD: http://127.0.0.1:${server.address().port}`);
});
