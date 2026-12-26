import { checkText, recipientHtml } from './delivery.mjs';
import { checkReferences, inspectTarget, requirementIds } from './trace.mjs';
import { marked } from '/vendor/marked.js';
import mermaid from '/vendor/mermaid.js';
import { buildFeishuNotionMarkdown } from './export-markdown.mjs';

mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict' });

const state = { manifest: null, module: null, page: null, view: 'document', annotations: [], annotate: false, showAnnotations: false, selectedAnnotation: null, frame: null, prototypeExpanded: false, inspectorTab: 'prd', inspectorOpen: true, currentMarkdown: '', zoom: .6, canvasPositions: new Map(), snapshots: new Map(), editorDirty: false };
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

async function api(url, options) {
  const response = await fetch(url, options);
  const value = await response.json();
  if (!response.ok) throw Object.assign(new Error(value.error || `HTTP ${response.status}`), { currentContent:value.currentContent });
  return value;
}

async function getFile(path) {
  const result = await api(`/api/file?path=${encodeURIComponent(path)}`);
  state.snapshots.set(path, result.content);
  return result.content;
}

async function saveFile(path, content, expectedContent) {
  await api('/api/file', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, content, expectedContent }) });
  state.snapshots.set(path, content);
  setStatus(`已保存 ${path}`);
  refreshReview();
}

function setStatus(message) { $('#save-state').textContent = message; }
function toast(message) {
  if ($('#export-dialog').open) { $('#export-status').textContent = message; return; }
  const node = $('#toast'); node.textContent = message; node.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => node.classList.remove('show'), 2400); }

async function boot() {
  state.manifest = await api('/api/manifest');
  renderNav();
  bind();
  await selectModule(firstVisibleModule()?.id);
  setInterval(refreshExternalChanges, 2500);
}

function moduleKind(module) { return module.kind || 'prd'; }
function visibleModules() { return state.manifest.modules.filter((module) => !module.hidden); }
function firstVisibleModule() { return visibleModules().find((module) => moduleKind(module) === 'prd') || visibleModules()[0] || null; }
function moduleNavNumber(module) {
  if (module.navNumber) return module.navNumber;
  if (module.kind === 'process') return '00';
  const formalModules = state.manifest.modules.filter((item) => moduleKind(item) === 'prd');
  return String(formalModules.indexOf(module) + 1).padStart(2, '0');
}

function updateProcessToggle() {
  const processModules = state.manifest.modules.filter((module) => module.kind === 'process');
  const button = $('#process-toggle');
  button.hidden = processModules.length === 0;
  if (!processModules.length) return;
  const allHidden = processModules.every((module) => module.hidden);
  button.textContent = allHidden ? '显示过程产物' : '隐藏过程产物';
  button.classList.toggle('active', !allHidden);
  button.setAttribute('aria-pressed', String(!allHidden));
}

function renderNav() {
  const { name, type, status, revision } = state.manifest.product;
  $('#product-name').textContent = name;
  $('#product-type').textContent = [type, status, revision?.id].filter(Boolean).join(' / ');
  const groups = [
    { title: '正式 PRD', kinds: ['prd'] },
    { title: '产品研究与参考', kinds: ['shaping', 'reference'] },
    { title: '作业过程', kinds: ['process'] },
  ];
  $('#nav-items').innerHTML = groups.map((group) => {
    const modules = visibleModules().filter((module) => group.kinds.includes(moduleKind(module)));
    if (!modules.length) return '';
    return `<section class="nav-section"><div class="nav-section-title">${group.title}</div>${modules.map((module) => `<button class="nav-item" data-module="${module.id}"><span class="nav-index">${escapeHtml(moduleNavNumber(module))}</span><span>${escapeHtml(module.title)}</span></button>`).join('')}</section>`;
  }).join('');
  $$('.nav-item').forEach((button) => button.addEventListener('click', async () => {
    closeMenu();
    setView('document');
    $('#compare-button').disabled = true;
    window.scrollTo(0, 0);
    await selectModule(button.dataset.module);
  }));
  updateProcessToggle();
}

// Preserve formatting in the comparison even when another editor writes compact JSON.
async function saveManifest(next) {
  const path = 'living-prd.json';
  const {content} = await api('/api/file?path=' + path);
  if (JSON.stringify(JSON.parse(content)) !== JSON.stringify(state.manifest)) {
    throw Error('项目结构已更新，请等待同步后再试');
  }
  await saveFile(path, JSON.stringify(next, null, 2) + '\n', content);
}

async function toggleProcessModules() {
  const processModules = state.manifest.modules.filter((module) => module.kind === 'process');
  if (!processModules.length) return;
  const hide = processModules.some((module) => !module.hidden);
  const nextManifest = structuredClone(state.manifest);
  for (const item of nextManifest.modules) if (item.kind === 'process') item.hidden = hide;
  try { await saveManifest(nextManifest); }
  catch (error) { toast(error.message); return; }
  processModules.forEach((module) => { module.hidden = hide; });
  renderNav();
  $('.nav-item[data-module="' + CSS.escape(state.module.id) + '"]')?.classList.add('active');
  if (state.module?.kind === 'process' && state.module.hidden) {
    const next = firstVisibleModule();
    if (next) await selectModule(next.id);
  }
  toast(hide ? '已隐藏过程产物，文件仍保留' : '已显示过程产物');
}

async function selectModule(id) {
  state.module = state.manifest.modules.find((item) => item.id === id);
  if (!state.module) return;
  $('#review-state').textContent = '';
  refreshReview();
  $$('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.module === id));
  try { await renderDocument(); }
  catch (error) {
    if (state.module?.id !== id) return;
    $('#markdown').textContent = $('#split-markdown').textContent = '文档加载失败：' + error.message;
  }
  if (state.module?.id !== id) return;
  renderPageSelect();
  const firstPage = state.manifest.pages.find((page) => state.module.pages.includes(page.id));
  if (firstPage) await selectPage(firstPage.id); else clearPrototype();
  $('#compare-button').disabled = !firstPage;
  $('#compare-button').textContent = firstPage ? '对照原型' : '暂无原型';
  const kind = moduleKind(state.module);
  const example = visibleModules().find(module => module.id === 'foundation' && module.pages.length);
  const canTry = !firstPage && kind === 'prd' && example;
  $('#open-example').hidden = !canTry;
  $('#compare-button').hidden = Boolean(canTry);
  $('#document-context').textContent = kind === 'process' ? '作业过程用于计划与审核，最终交付时可隐藏。'
    : kind !== 'prd' ? '产品研究与参考资料，不计入正式 PRD。'
    : firstPage ? '可对照当前模块的原型，点击页面上的位置添加标注。'
    : canTry ? '本模块暂无原型。可先编辑源文件，或打开「组件与状态」练习标注。'
    : '本模块暂无原型。可编辑源文件或导出文档。';
  $('#export-button').disabled = kind === 'process';
  $('#export-button').textContent = kind === 'prd' ? '导出当前模块' : kind === 'process' ? '过程产物不导出' : '导出当前资料';
  if (state.view === 'canvas') renderCanvas();
}

async function renderDocument(content) {
  const current = state.module;
  content ??= await getFile(current.prd);
  if (current !== state.module) return;
  state.currentMarkdown = content;
  await renderMarkdownInto($('#markdown'), content);
  if (current !== state.module) return;
  await renderMarkdownInto($('#split-markdown'), content);
  if (state.page?.moduleId === current.id) renderAnnotationList();
}

async function renderMarkdownInto(container, content) {
  if (!container) return;
  container.innerHTML = marked.parse(content);
  container.querySelectorAll('pre > code.language-mermaid').forEach((code) => {
    const div = document.createElement('div'); div.className = 'mermaid'; div.textContent = code.textContent; code.parentElement.replaceWith(div);
  });
  try { await mermaid.run({ nodes: container.querySelectorAll('.mermaid') }); } catch (error) { toast(`Mermaid: ${error.message}`); }
}

function renderPageSelect() {
  const pages = state.manifest.pages.filter((page) => state.module.pages.includes(page.id));
  $('#page-select').innerHTML = pages.map((page) => `<option value="${page.id}">${escapeHtml(page.title)}</option>`).join('');
}

async function selectPage(id) {
  state.page = state.manifest.pages.find((item) => item.id === id);
  $('#prototype-stage').replaceChildren();
  state.annotations = [];
  renderAnnotationList();
  if (!state.page) return;
  state.annotate = false;
  state.showAnnotations = false;
  state.selectedAnnotation = null;
  state.frame = null;
  updateAnnotationControls();
  $('#page-select').value = id;
  $('#viewport-label').textContent = `${state.page.device} / ${state.page.viewport.width} × ${state.page.viewport.height}`;
  try { await loadAnnotations(); }
  catch (error) {
    if (state.page?.id !== id) return;
    state.annotationBase = null;
    toast('标注加载失败，请编辑源文件修复：' + error.message);
  }
  if (state.page?.id !== id) return;
  try { await getFile(state.page.file); }
  catch (error) { toast('原型读取失败：' + error.message); }
  if (state.page?.id === id && state.view === 'prototype') renderPrototype();
}

function clearPrototype() {
  state.annotate = false; state.page = null; state.annotations = []; state.frame = null; state.showAnnotations = false; state.selectedAnnotation = null;
  updateAnnotationControls();
  $('#prototype-stage').innerHTML = '<div class="empty">该模块没有原型页。</div>';
  renderAnnotationList();
}

async function loadAnnotations(content) {
  if (!state.page) return;
  const current = state.page;
  content ??= await getFile(current.annotationFile);
  if (current !== state.page) return;
  const data = JSON.parse(content);
  if (data.pageId !== current.id || !Array.isArray(data.annotations)) throw Error('标注文件格式不正确');
  state.annotationBase = content;
  state.annotations = data.annotations;
  renderAnnotationList();
}

function renderPrototype() {
  if (!state.page) return clearPrototype();
  const stage = $('#prototype-stage');
  const available = Math.max(1, stage.clientWidth - 24);
  const scale = Math.min(1, available / state.page.viewport.width, 660 / state.page.viewport.height);
  const width = state.page.viewport.width * scale, height = state.page.viewport.height * scale;
  if (state.frame?.isConnected && state.frame.dataset.page === state.page.id) {
    Object.assign(state.frame.parentElement.style, { width: width + 'px', height: height + 'px' });
    state.frame.style.transform = 'scale(' + scale + ')';
    $('.annotation-overlay').classList.toggle('annotating', state.annotate);
    renderBubbles();
    return;
  }
  stage.innerHTML = `<div class="frame-wrap"  style="width:${width}px;height:${height}px"><iframe title="${escapeHtml(state.page.title)}" src="/content/${encodeURI(state.page.file)}?v=${Date.now()}" style="width:${state.page.viewport.width}px;height:${state.page.viewport.height}px;transform:scale(${scale});transform-origin:top left"></iframe><div class="annotation-overlay ${state.annotate ? 'annotating' : ''}"></div></div>`;
  const frame = stage.querySelector('iframe');
  state.frame = frame;
  frame.dataset.page = state.page.id;
  frame.addEventListener('load', () => {
    if (state.frame !== frame) return;
    bindPrototypeNavigation(frame);
    frame.contentWindow?.addEventListener('scroll', renderBubbles, { passive: true });
    try {
      const relative = decodeURIComponent(frame.contentWindow.location.pathname).replace(/^\/content\//, '');
      const navigated = state.manifest.pages.find((page) => page.file === relative);
      if (navigated && navigated.id !== state.page.id) selectPage(navigated.id);
    } catch {}
    renderAnnotationList();
    renderBubbles();
  });
  renderBubbles();
}

function bindPrototypeNavigation(frame) {
  frame.contentDocument?.addEventListener('click', (event) => {
    const target = event.target.closest('[data-nav]');
    if (!target || event.defaultPrevented) return;
    event.preventDefault();
    const next = state.manifest.pages.find((page) => page.id === target.dataset.nav);
    if (next) { const module = state.manifest.modules.find((item) => item.id === next.moduleId); if (module.id !== state.module.id) selectModule(module.id).then(() => { setView('prototype'); selectPage(next.id); }); else selectPage(next.id); }
  });
}

function renderBubbles() {
  const overlay = $('.annotation-overlay');
  if (!overlay) return;
  if (!state.showAnnotations && !state.annotate) { overlay.innerHTML = ''; return; }
  overlay.innerHTML = state.annotations.filter((item) => item.status !== 'resolved').map((item) => {
    const position = annotationPosition(item);
    if (!position || position.x < 0 || position.x > 1 || position.y < 0 || position.y > 1) return '';
    return `<button class="bubble ${state.selectedAnnotation === item.id ? 'selected' : ''}" data-annotation="${escapeHtml(item.id)}" title="${escapeHtml(item.title)}" style="left:${position.x * 100}%;top:${position.y * 100}%">${item.number}</button>`;
  }).join('');
  overlay.onclick = async (event) => {
    const bubble = event.target.closest('.bubble');
    if (bubble) { event.stopPropagation(); focusAnnotation(bubble.dataset.annotation); return; }
    if (!state.annotate) return;
    if (!state.annotationBase) return toast('标注文件读取失败，请先修复源文件');
    const bounds = overlay.getBoundingClientRect();
    const frameWindow = state.frame?.contentWindow;
    const frameDocument = state.frame?.contentDocument;
    const documentWidth = Math.max(state.page.viewport.width, frameDocument?.documentElement.scrollWidth || 0);
    const documentHeight = Math.max(state.page.viewport.height, frameDocument?.documentElement.scrollHeight || 0);
    const viewportX = (event.clientX - bounds.left) / bounds.width * state.page.viewport.width;
    const viewportY = (event.clientY - bounds.top) / bounds.height * state.page.viewport.height;
    const x = Math.max(0, Math.min(1, ((frameWindow?.scrollX || 0) + viewportX) / documentWidth));
    const y = Math.max(0, Math.min(1, ((frameWindow?.scrollY || 0) + viewportY) / documentHeight));
    openNoteDialog(+x.toFixed(4), +y.toFixed(4));
  };
}

function guardDismiss(dialog, cancel, busy, dirty, prompt) {
  const mayClose = () => !busy() && (!dirty() || confirm(prompt));
  dialog.oncancel = event => { if (!mayClose()) event.preventDefault(); };
  cancel.onclick = () => { if (mayClose()) dialog.close(); };
}

function noteDirty() {
  return $('#note-title').value.trim() || $('#note-body').value.trim() ||
    $('#note-rule').value || $('#note-external').checked;
}

function feedbackDirty() {
  return $('#feedback-message').value.trim() || $('#feedback-author').value.trim();
}

function openNoteDialog(x, y) {
  const dialog = $('#note-dialog');
  const form = $('#note-form');
  const title = $('#note-title');
  const status = $('#note-status');
  const page = state.page;
  form.reset();
  const rules = requirementIds(state.currentMarkdown);
  $('#rule-label').hidden = !rules.length;
  $('#note-rule').replaceChildren(new Option('不关联', ''), ...rules.map(id => new Option(id, id)));
  status.textContent = '';
  $('#note-heading').textContent = '添加标注 · ' + page.title;
  const save = $('#note-save');
  guardDismiss(dialog, $('#note-cancel'), () => save.disabled, noteDirty, '放弃未保存的标注？');
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled) return;
    if (!title.value.trim()) {
      status.textContent = '请填写标注标题';
      title.focus();
      return;
    }
    if (state.page !== page) {
      status.textContent = '页面已切换，请复制内容后重新选择标注位置。';
      return;
    }
    const number = Math.max(0, ...state.annotations.map(item => item.number)) + 1;
    const draft = {
      id: 'a-' + page.id + '-' + String(number).padStart(3, '0'),
      number, coordinateSpace: 'document', x, y,
      title: title.value.trim(), content: $('#note-body').value.trim(), status: 'active'
    };
    if ($('#note-external').checked) draft.external = true;
    if ($('#note-rule').value) draft.requirementId = $('#note-rule').value;
    status.textContent = '保存中…';
    for (const field of form.elements) field.disabled = true;
    try {
      await persistAnnotations(draft);
      dialog.close();
      state.annotate = false;
      updateAnnotationControls();
      renderPrototype();
      focusAnnotation(draft.id);
      toast('标注已保存');
    } catch (error) {
      status.textContent = '标注未保存：' + error.message;
      if (typeof error.currentContent === 'string' && page === state.page) {
        await loadAnnotations(error.currentContent);
        renderBubbles();
        status.textContent += ' 已载入其他标注，请核对后再次保存。';
      }
    } finally {
      for (const field of form.elements) field.disabled = false;
    }
  };
  dialog.showModal();
}

function annotationPosition(item) {
  const frameWindow = state.frame?.contentWindow;
  const frameDocument = state.frame?.contentDocument;
  if (!frameWindow || !frameDocument) return item.coordinateSpace === 'document' ? null : { x: item.x, y: item.y };
  if (item.target) {
    try {
      const { target } = inspectTarget(frameDocument, item);
      if (target) {
        const rect = target.getBoundingClientRect();
        const anchorX = Number.isFinite(item.anchor?.x) ? item.anchor.x : .5;
        const anchorY = Number.isFinite(item.anchor?.y) ? item.anchor.y : .5;
        return { x: (rect.left + rect.width * anchorX) / state.page.viewport.width, y: (rect.top + rect.height * anchorY) / state.page.viewport.height };
      }
    } catch {}
  }
  if (item.coordinateSpace !== 'document') return { x: item.x, y: item.y };
  const documentWidth = Math.max(state.page.viewport.width, frameDocument.documentElement.scrollWidth);
  const documentHeight = Math.max(state.page.viewport.height, frameDocument.documentElement.scrollHeight);
  return { x: (item.x * documentWidth - frameWindow.scrollX) / state.page.viewport.width, y: (item.y * documentHeight - frameWindow.scrollY) / state.page.viewport.height };
}

async function persistAnnotations(draft) {
  const page = state.page;
  const base = state.annotationBase;
  const data = JSON.parse(base);
  const doc = await api('/api/file?path=' + encodeURIComponent(state.module.prd));
  checkReferences(doc.content, [draft]);
  data.annotations.push(draft);
  const content = JSON.stringify(data, null, 2) + '\n';
  await saveFile(page.annotationFile, content, base);
  if (state.page !== page) return;
  await loadAnnotations(content);
  renderBubbles();
}

function annotationHint(item) {
  if (item.status === 'resolved') return '<small>已解决' + (item.requirementId ? ' · ' + escapeHtml(item.requirementId) : '') + '</small>';
  const hints = [];
  if (item.requirementId) {
    try { checkReferences(state.currentMarkdown, [item]); hints.push(item.requirementId); }
    catch (error) { hints.push(error.message); }
  }
  const { warning } = inspectTarget(state.frame?.contentDocument, item);
  if (warning) hints.push(warning + '，按备用坐标定位');
  return hints.length ? '<small>' + escapeHtml(hints.join(' · ')) + '</small>' : '';
}

function renderAnnotationList() {
  const root = $('#annotation-list');
  root.innerHTML = '<h2>页面标注</h2>' + (state.annotations.length ? state.annotations.map((item) => `<div class="annotation-item ${state.selectedAnnotation === item.id ? 'selected' : ''}" data-annotation="${escapeHtml(item.id)}"><strong><span class="annotation-number">${item.number}</span>${escapeHtml(item.title)}</strong>${annotationHint(item)}<p>${escapeHtml(item.content)}</p>${feedbackHistory(item)}<button class="button feedback-button">处理反馈</button></div>`).join('') : '<div class="empty">点击“添加标注”，再在原型的准确位置落点。</div>');
  root.querySelectorAll('[data-annotation]').forEach(item => item.onclick = event => {
    if (event.target.closest('.feedback-button')) return openFeedback(item.dataset.annotation);
    focusAnnotation(item.dataset.annotation);
  });
}

const feedbackActions = {reply:'回复',resolve:'解决',reopen:'重开'};

function feedbackHistory(item) {
  return (item.feedback || []).map(entry => `<div class="discussion"><small>${escapeHtml(entry.author)} · ${entry.ticket ? escapeHtml(entry.from + ' / ' + entry.ticket) + ' · ' : ''}${feedbackActions[entry.action]} · ${escapeHtml(new Date(entry.at).toLocaleString('zh-CN'))}</small><p>${escapeHtml(entry.message)}</p></div>`).join('');
}

function openFeedback(id) {
  const page = state.page;
  const dialog = $('#feedback-dialog'), form = $('#feedback-form');
  const action = $('#feedback-action'), message = $('#feedback-message'), status = $('#feedback-status');
  const save = $('#feedback-save');
  let base = state.annotationBase;
  let changed = false;
  const original = state.annotations.find(note => note.id === id);
  const follow = state.manifest.product.revision?.reissue;
  const linked = follow?.page === page.id && follow.noteId === id;
  save.disabled = false;
  const actions = original.status === 'resolved' ? ['reopen'] : ['reply','resolve'];
  action.replaceChildren(...actions.map(value => new Option(feedbackActions[value],value)));
  $('#feedback-heading').textContent = '#' + original.number + ' ' + original.title;
  if (linked) $('#feedback-heading').textContent += ' · ' + follow.from + ' / ' + follow.ticket;
  message.value = status.textContent = '';
  $('#feedback-author').value = '';
  guardDismiss(dialog, $('#feedback-cancel'), () => save.disabled && !changed, feedbackDirty, '放弃未提交的反馈？');
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled || page !== state.page) return;
    const entry = { action:action.value, message:message.value.trim(), author:$('#feedback-author').value.trim(), at:new Date().toISOString() };
    if (linked) {
      entry.from = follow.from;
      entry.ticket = follow.ticket;
      if (entry.action === 'resolve' && !original.feedback?.some(e => e.ticket === entry.ticket && e.from === entry.from)) {
        status.textContent = '请先回复并记录本次客户意见，再复核解决。';
        return;
      }
    }
    if (!entry.message || !entry.author) { status.textContent = '请填写署名和处理依据'; return; }
    const data = JSON.parse(base);
    const item = data.annotations.find(note => note.id === id);
    (item.feedback ??= []).push(entry);
    item.status = action.value === 'resolve' ? 'resolved' : 'active';
    for (const field of form.elements) field.disabled = true;
    try {
      const doc = await api('/api/file?path=' + encodeURIComponent(state.module.prd));
      checkReferences(doc.content, [item]);
      const content = JSON.stringify(data,null,2) + '\n';
      await saveFile(page.annotationFile,content,base);
      await loadAnnotations(content);
      renderBubbles();
      dialog.close();
      toast('已记录反馈');
    } catch (error) {
      status.textContent = error.message;
      if (typeof error.currentContent === 'string') {
        const latest = JSON.parse(error.currentContent).annotations.find(note => note.id === id);
        if (JSON.stringify(latest) === JSON.stringify(original)) {
          base = error.currentContent;
          status.textContent += ' 目标标注未变，可再次提交。';
        } else {
          changed = true;
          status.textContent += ' 原标注已变化，请复制意见并关闭后重新核对。';
        }
      }
    } finally {
      for (const field of form.elements) field.disabled = false;
      save.disabled = changed;
    }
  };
  dialog.showModal();
}

function focusAnnotation(id) {
  const item = state.annotations.find((annotation) => annotation.id === id); if (!item) return;
  state.selectedAnnotation = id;
  state.showAnnotations = true;
  state.inspectorTab = 'annotations';
  state.inspectorOpen = true;
  updateAnnotationControls();
  updateReviewLayout();
  const { target, warning } = inspectTarget(state.frame?.contentDocument, item);
  if (warning) toast(warning + '，请核对标注 ' + item.number);
  if (!target && item.coordinateSpace === 'document' && state.frame) {
    const doc = state.frame.contentDocument.documentElement;
    state.frame.contentWindow.scrollTo({ top: item.y * doc.scrollHeight - doc.clientHeight / 2, behavior: 'smooth' });
  }
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
  renderAnnotationList();
  renderBubbles();
  const listItem = $(`.annotation-item[data-annotation="${CSS.escape(id)}"]`);
  if (listItem) {
    listItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    listItem.classList.remove('flash');
    void listItem.offsetWidth;
    listItem.classList.add('flash');
    setTimeout(() => listItem.classList.remove('flash'), 1100);
  }
  setTimeout(renderBubbles, 420);
}

function updateAnnotationControls() {
  const visibility = $('#annotation-visibility-button');
  const annotate = $('#annotate-button');
  if (visibility) { visibility.disabled = state.annotate; visibility.classList.toggle('active', state.showAnnotations); visibility.textContent = state.showAnnotations ? '隐藏标注' : '显示标注'; }
  if (annotate) { annotate.classList.toggle('active', state.annotate); annotate.textContent = state.annotate ? '结束添加' : '添加标注'; }
}

function setView(view) {
  state.view = view;
  $$('.view').forEach((node) => node.classList.toggle('active', node.id === `${view}-view`));
  $$('.tab').forEach((node) => node.classList.toggle('active', node.dataset.view === view || (view === 'prototype' && node.dataset.view === 'document')));
  if (view === 'prototype') { updateReviewLayout(); renderPrototype(); }
  if (view === 'canvas') renderCanvas();
}

function setInspectorTab(tab) {
  state.inspectorTab = tab;
  if (tab === 'annotations') renderAnnotationList();
  state.inspectorOpen = true;
  updateReviewLayout();
}

function updateReviewLayout() {
  const layout = $('#review-layout'); if (!layout) return;
  layout.classList.toggle('expanded', state.prototypeExpanded);
  layout.classList.toggle('inspector-open', !state.prototypeExpanded || state.inspectorOpen);
  $$('.inspector-tab').forEach((button) => button.classList.toggle('active', button.dataset.inspector === state.inspectorTab));
  $('#inspector-prd').classList.toggle('active', state.inspectorTab === 'prd');
  $('#inspector-annotations').classList.toggle('active', state.inspectorTab === 'annotations');
  $('#expand-prototype').textContent = state.prototypeExpanded ? '退出展开' : '展开原型';
  $('#floating-inspector').textContent = state.inspectorTab === 'prd' ? 'PRD' : '页面标注';
}

function renderCanvas() {
  const pages = state.manifest.pages;
  ensureCanvasPositions();
  const canvas = $('#canvas');
  canvas.style.transform = `scale(${state.zoom})`;
  const cards = pages.map(page => {
    const {width, height} = page.viewport;
    const scale = Math.min(438 / width, 264 / height);
    const left = (438 - width * scale) / 2;
    return `<article class="canvas-card" data-page="${page.id}"><header><strong>${escapeHtml(page.title)}</strong><span class="mono">${page.device}</span></header><iframe title="${escapeHtml(page.title)}" tabindex="-1" style="width:${width}px;height:${height}px;transform:translateX(${left}px) scale(${scale})" src="/content/${encodeURI(page.file)}?canvas=1"></iframe></article>`;
  }).join('');
  canvas.innerHTML = `<svg><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#666"/></marker></defs><g id="canvas-relations"></g></svg>${cards}`;
  canvas.querySelectorAll('.canvas-card').forEach((card) => {
    bindCanvasDrag(card);
    card.addEventListener('click', async () => {
      if (card.dataset.dragged === 'true') { card.dataset.dragged = 'false'; return; }
      const page = state.manifest.pages.find((p) => p.id === card.dataset.page); await selectModule(page.moduleId); await selectPage(page.id); setView('prototype');
    });
  });
  updateCanvasGeometry();
  $('#zoom-label').textContent = `${Math.round(state.zoom * 100)}%`;
}

function ensureCanvasPositions() {
  const pages = state.manifest.pages;
  const ids = new Set(pages.map((page) => page.id));
  const stale = state.canvasPositions.size !== pages.length || [...state.canvasPositions.keys()].some((id) => !ids.has(id));
  if (!stale) return;
  const saved = new Map(pages.map((page) => [page.id, { x: Number(page.canvas?.x), y: Number(page.canvas?.y) }]));
  state.canvasPositions = canvasPositionsValid(saved, pages) ? saved : computeAutoLayout();
  if (!canvasPositionsValid(saved, pages)) setStatus('检测到画布坐标缺失或重叠，已自动排列');
}

function canvasPositionsValid(positions, pages) {
  const cardW = 440, cardH = 300, gap = 40;
  if (pages.some((page) => { const p = positions.get(page.id); return !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.y < 0; })) return false;
  for (let index = 0; index < pages.length; index++) for (let next = index + 1; next < pages.length; next++) {
    const a = positions.get(pages[index].id), b = positions.get(pages[next].id);
    if (a.x < b.x + cardW + gap && a.x + cardW + gap > b.x && a.y < b.y + cardH + gap && a.y + cardH + gap > b.y) return false;
  }
  return true;
}

function computeAutoLayout() {
  const pages = state.manifest.pages;
  const pageOrder = new Map(pages.map((page, index) => [page.id, index]));
  const outgoing = new Map(pages.map((page) => [page.id, []]));
  const indegree = new Map(pages.map((page) => [page.id, 0]));
  for (const relation of state.manifest.relations) if (outgoing.has(relation.from) && indegree.has(relation.to)) { outgoing.get(relation.from).push(relation.to); indegree.set(relation.to, indegree.get(relation.to) + 1); }
  const rank = new Map();
  const queue = pages.filter((page) => indegree.get(page.id) === 0).map((page) => page.id);

  for (const id of queue) rank.set(id, 0);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const id = queue[cursor];
    for (const target of outgoing.get(id) || []) {
      rank.set(target, Math.max(rank.get(target) || 0, (rank.get(id) || 0) + 1));
      indegree.set(target, indegree.get(target) - 1);
      if (indegree.get(target) === 0) queue.push(target);
    }
  }
  // Walk remaining cycles in manifest order, ignoring edges back to a visited page.
  function visit(id, column) {
    if (rank.has(id)) return;
    rank.set(id, column);
    for (const target of outgoing.get(id)) visit(target, column + 1);
  }
  for (const id of [...rank.keys()]) {
    for (const target of outgoing.get(id)) visit(target, rank.get(id) + 1);
  }
  for (const page of pages) visit(page.id, 0);
  const columns = new Map();
  for (const page of pages) { const value = rank.get(page.id); if (!columns.has(value)) columns.set(value, []); columns.get(value).push(page); }
  const positions = new Map();
  for (const [column, items] of [...columns.entries()].sort((a, b) => a[0] - b[0])) {
    items.sort((a, b) => pageOrder.get(a.id) - pageOrder.get(b.id));
    items.forEach((page, row) => positions.set(page.id, { x: 80 + column * 620, y: 80 + row * 400 }));
  }
  return positions;
}

function updateCanvasGeometry() {
  const cardW = 440, cardH = 300;
  const canvas = $('#canvas'); if (!canvas) return;
  const positions = [...state.canvasPositions.values()];
  const width = Math.max(1200, ...positions.map((p) => p.x + cardW + 120));
  const height = Math.max(700, ...positions.map((p) => p.y + cardH + 120));
  canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
  const svg = canvas.querySelector('svg'); svg.setAttribute('width', width); svg.setAttribute('height', height);
  for (const card of canvas.querySelectorAll('.canvas-card')) { const p = state.canvasPositions.get(card.dataset.page); card.style.left = `${p.x}px`; card.style.top = `${p.y}px`; }
  const pages = new Map(state.manifest.pages.map((page) => [page.id, page]));
  const edges = new Set(state.manifest.relations.map(edge => edge.from + '/' + edge.to));
  $('#canvas-relations').innerHTML = state.manifest.relations.map((relation) => {
    if (!pages.has(relation.from) || !pages.has(relation.to)) return '';
    const from = state.canvasPositions.get(relation.from), to = state.canvasPositions.get(relation.to);
    const dx = to.x - from.x, dy = to.y - from.y;
    let x1, y1, x2, y2, c1x, c1y, c2x, c2y;
    if (dy === 0 && Math.abs(dx) >= 2 * cardW) {
      // Route long jumps around intermediate cards. Keep return paths separate.
      const above = dx > 0 && from.y >= 64;
      const edge = above ? from.y : from.y + cardH;
      const lane = edge + (above ? -42 : dx > 0 ? 64 : 36);
      const start = from.x + cardW / 2, end = to.x + cardW / 2;
      return `<path d="M${start},${edge} V${lane} H${end} V${edge}" fill="none" stroke="#666" stroke-width="2" marker-end="url(#arrow)"/><text x="${(start + end) / 2}" y="${lane - 6}" text-anchor="middle" font-size="12">${escapeHtml(relation.label)}</text>`;
    }
    if (Math.abs(dx) >= Math.abs(dy)) {
      const offset = edges.has(relation.to + '/' + relation.from) ? -Math.sign(dx) * 35 : 0;
      x1 = dx >= 0 ? from.x + cardW : from.x;
      x2 = dx >= 0 ? to.x : to.x + cardW;
      y1 = from.y + cardH / 2 + offset;
      y2 = to.y + cardH / 2 + offset;
      const bend = Math.max(70, Math.abs(x2 - x1) / 2); c1x = x1 + Math.sign(x2 - x1 || 1) * bend; c1y = y1; c2x = x2 - Math.sign(x2 - x1 || 1) * bend; c2y = y2;
    } else {
      x1 = from.x + cardW / 2 + Math.sign(dy) * 60; y1 = dy >= 0 ? from.y + cardH : from.y; x2 = to.x + cardW / 2 + Math.sign(dy) * 60; y2 = dy >= 0 ? to.y : to.y + cardH;
      const bend = Math.max(70, Math.abs(y2 - y1) / 2); c1x = x1; c1y = y1 + Math.sign(y2 - y1 || 1) * bend; c2x = x2; c2y = y2 - Math.sign(y2 - y1 || 1) * bend;
    }
    const labelX = (x1 + x2) / 2, labelY = (y1 + y2) / 2 - 8;
    return `<path d="M${x1},${y1} C${c1x},${c1y} ${c2x},${c2y} ${x2},${y2}" fill="none" stroke="#666" stroke-width="2" marker-end="url(#arrow)"/><text x="${labelX}" y="${labelY}" text-anchor="middle" font-size="12" fill="#4d4d4d" paint-order="stroke" stroke="#f4f4f4" stroke-width="5">${escapeHtml(relation.label || '')}</text>`;
  }).join('');
}

function bindCanvasDrag(card) {
  const handle = card.querySelector('header');
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const origin = { ...state.canvasPositions.get(card.dataset.page) };
    const start = { x: event.clientX, y: event.clientY };
    let moved = false;
    card.classList.add('dragging'); handle.setPointerCapture?.(event.pointerId);
    const move = (next) => {
      const dx = (next.clientX - start.x) / state.zoom, dy = (next.clientY - start.y) / state.zoom;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      state.canvasPositions.set(card.dataset.page, { x: Math.max(0, Math.round(origin.x + dx)), y: Math.max(0, Math.round(origin.y + dy)) });
      updateCanvasGeometry();
    };
    const up = async (event) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); card.classList.remove('dragging');
      window.removeEventListener('pointercancel', up);
      if (event.type === 'pointercancel' || !moved) {
        state.canvasPositions.set(card.dataset.page, origin);
        updateCanvasGeometry();
        return;
      }
      card.dataset.dragged = 'true';
      await persistCanvasPositions();
    };
    window.addEventListener('pointercancel', up);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up, { once: true });
  });
}

async function persistCanvasPositions() {
  try {
    if (!canvasPositionsValid(state.canvasPositions, state.manifest.pages)) throw Error('卡片间距不足 40px');
    const pages = state.manifest.pages.map(page => ({ ...page, canvas: { ...state.canvasPositions.get(page.id) } }));
    await saveManifest({ ...state.manifest, pages });
    pages.forEach((page, index) => { state.manifest.pages[index].canvas = page.canvas; });
    toast('画布布局已保存');
  } catch (error) {
    state.canvasPositions.clear();
    renderCanvas();
    toast('布局未保存：' + error.message);
  }
}

async function autoLayoutCanvas() {
  state.canvasPositions = computeAutoLayout();
  renderCanvas();
  await persistCanvasPositions();
}

function editorOptions() {
  const options = [{ label: `文档 / ${state.module.title}`, path: state.module.prd }];
  if (state.page) { options.push({ label: `HTML / ${state.page.title}`, path: state.page.file }); options.push({ label: `标注 / ${state.page.title}`, path: state.page.annotationFile }); }
  return options;
}

async function openEditor() {
  const options = editorOptions();
  $('#editor-file').innerHTML = options.map((item) => `<option value="${item.path}">${escapeHtml(item.label)}</option>`).join('');
  $('#editor').showModal();
  await loadEditorFile();
}

const discardDraft = () => !state.editorDirty || confirm('放弃未保存的修改？');

async function loadEditorFile() {
  const select = $('#editor-file');
  if (!discardDraft()) { select.value = state.editorPath; return; }
  const path = select.value;
  $('#conflict').hidden = true;
  select.disabled = $('#save-editor').disabled = $('#editor-content').disabled = true;
  $('#editor-status').textContent = '正在读取…';
  try {
    const { content } = await api('/api/file?path=' + encodeURIComponent(path));
    state.editorPath = path;
    state.editorBase = content;
    $('#editor-content').value = content;
    state.editorDirty = false;
    $('#editor-status').textContent = '';
    $('#save-editor').disabled = $('#editor-content').disabled = false;
  } catch (error) {
    $('#editor-status').textContent = error.message;
    $('#editor-content').value = '';
    state.editorDirty = false;
  } finally { select.disabled = false; }
}

async function saveEditor() {
  const path = state.editorPath, content = $('#editor-content').value;
  $('#editor-file').disabled = $('#save-editor').disabled = $('#editor-content').disabled = true;
  try {
    if (path === state.page?.annotationFile && !Array.isArray(JSON.parse(content)?.annotations)) throw Error('标注需要 annotations 数组');
    await saveFile(path, content, state.editorBase);
    state.editorBase = content;
    state.editorDirty = false;
    $('#editor-status').textContent = '已保存';
    if (path === state.module.prd) await renderDocument(content);
    if (path === state.page?.annotationFile) { await loadAnnotations(content); renderBubbles(); }
    if (path === state.page?.file) { state.frame = null; renderPrototype(); }
  } catch (error) {
    if (typeof error.currentContent === 'string') {
      state.diskBase = error.currentContent;
      $('#disk-content').value = state.diskBase;
      $('#conflict').hidden = false;
      $('#editor-status').textContent = '保存冲突，草稿已保留';
      state.editorDirty = true;
    } else $('#editor-status').textContent = error.message;
  } finally {
    $('#editor-file').disabled = $('#save-editor').disabled = $('#editor-content').disabled = false;
    $('#save-editor').disabled = !$('#conflict').hidden;
  }
}

let reviewRequest = 0;
async function refreshReview() {
  const request = ++reviewRequest;
  const target = $('#review-state');
  if (!state.module || state.module.kind === 'process') return;
  try {
    const review = await exportReview();
    if (request !== reviewRequest) return;
    target.textContent = review.label;
    target.dataset.current = String(review.current);
  } catch {
    if (request === reviewRequest) target.textContent = '审核状态待同步';
  }
}

async function exportReview(previousToken) {
  const id = state.module.id;
  const review = await api('/api/export-review?id=' + encodeURIComponent(id));
  if (id !== state.module.id || JSON.stringify(review.manifest) !== JSON.stringify(state.manifest) ||
      (previousToken && previousToken !== review.token)) {
    throw new Error('工作区已更新，请刷新后重新导出。');
  }
  return review;
}

async function exportModule() {
  const pages = state.manifest.pages.filter((page) => state.module.pages.includes(page.id));
  const moduleId = state.module.id;
  $('#export-bundle-button').disabled = true;
  toast('正在生成资料包…');
  $('#export-button').disabled = true; setStatus(`正在截取 ${pages.length} 个原型…`);
  try {
    const { token } = await exportReview();
    const screenshots = [];
    for (const page of pages) screenshots.push({ pageId: page.id, dataUrl: await capturePage(page) });
    const result = await api('/api/export', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ moduleId, screenshots, token }) });
    toast(`已导出到 ${result.folder}`); setStatus('导出完成');
  } catch (error) { toast(`导出失败：${error.message}`); setStatus('导出失败'); }
  finally { $('#export-bundle-button').disabled = false; $('#export-button').disabled = moduleKind(state.module) === 'process'; }
}

function openExportDialog() {
  if (moduleKind(state.module) === 'process') return;
  const hasPages = state.module.pages.length > 0;
  $('#export-bundle-button').textContent = hasPages ? '资料包导出（文档、原型截图与标注）' : '保存文档到工作区 exports/';
  $('#export-status').textContent = hasPages ? '' : '当前模块没有原型，仅导出文档。';
  $('#export-dialog').showModal();
}

async function collectModuleExportData() {
  const { token, label } = await exportReview();
  const pages = state.manifest.pages.filter(page => state.module.pages.includes(page.id));
  // Export reads must not advance the editor's conflict-detection snapshots.
  const read = async path => (await api('/api/file?path=' + encodeURIComponent(path))).content;
  const annotationsByPage = {};
  const prd = await read(state.module.prd);
  for (const page of pages) {
    annotationsByPage[page.id] = JSON.parse(await read(page.annotationFile)).annotations || [];
    checkReferences(prd, annotationsByPage[page.id]);
  }
  await exportReview(token);
  return { pages, annotationsByPage, prd, reviewLabel: label };
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const textarea = document.createElement('textarea');
    textarea.value = text; textarea.style.position = 'fixed'; textarea.style.left = '-20000px';
    $('#export-dialog').appendChild(textarea); textarea.select();
    const copied = document.execCommand('copy'); textarea.remove();
    if (!copied) throw Error('浏览器未授权，请下载 Markdown');
  }
}

async function copyFeishuNotionMarkdown() {
  try {
    const data = await collectModuleExportData();
    const markdown = buildFeishuNotionMarkdown({ product: state.manifest.product, module: state.module, ...data });
    await copyText(markdown);
    toast('已复制飞书/Notion Markdown，可直接粘贴到文档');
  } catch (error) { toast(`复制失败：${error.message}`); }
}

async function downloadFeishuNotionMarkdown() {
  try {
    const data = await collectModuleExportData();
    const markdown = buildFeishuNotionMarkdown({ product: state.manifest.product, module: state.module, ...data });
    const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = `${state.module.id}-feishu-notion.md`; link.click();
    URL.revokeObjectURL(url);
    toast('已下载 Markdown 文件');
  } catch (error) { toast(`下载失败：${error.message}`); }
}

async function previewDelivery() {
  const button = $('#delivery-preview'), dialog = $('#delivery');
  const check = $('#delivery-check'), save = $('#delivery-save');
  button.disabled = true;
  toast('正在核对正式模块并截取原型…');
  try {
    const data = await api('/api/delivery');
    const snapshot = JSON.stringify(data);
    const verify = async () => {
      if (snapshot !== JSON.stringify(await api('/api/delivery'))) throw Error('材料已变化，请关闭后重新预览。');
    };
    const pages = data.modules.flatMap(m => m.pages);
    for (const page of pages) page.png = await capturePage(page,true);
    const html = recipientHtml(data, text => marked.parse(text));
    await verify();
    if (!$('#export-dialog').open) return;
    const preview = dialog.querySelector('iframe');
    preview.srcdoc = html;
    const count = pages.reduce((sum,p) => sum + p.notes.length,0);
    $('#delivery-info').textContent = `公开 ${count} 条标注，排除 ${data.omitted} 条。请逐页检查，自动检测无法识别图片中的敏感内容。`;
    check.checked = false;
    save.disabled = true;
    check.onchange = () => { save.disabled = !check.checked; };
    save.onclick = async () => {
      if (!check.checked) return;
      save.disabled = check.disabled = true;
      try {
        await verify();
        if (!dialog.open || preview.srcdoc !== html) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
        link.download = 'delivery' + (data.version ? '-' + data.version : '') + '.html';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href),1000);
      } catch (error) {
        $('#delivery-info').textContent = error.message;
        check.checked = false;
      } finally { check.disabled = false; save.disabled = !check.checked; }
    };
    dialog.onclose = () => { preview.removeAttribute('srcdoc'); save.onclick = null; };
    $('#export-status').textContent = '';
    dialog.showModal();
  } catch (error) { toast('无法生成对外材料：' + error.message); }
  finally { button.disabled = false; }
}

function capturePage(page, external = false) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.className = 'capture-frame';
    frame.inert = true;
    frame.setAttribute('aria-hidden','true');
    frame.width = page.viewport.width;
    frame.height = page.viewport.height;
    const cleanup = () => { clearTimeout(timer); frame.remove(); };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`${page.title} 截图超时，请检查图片和字体是否可用后重试`));
    }, 30000);
    frame.onload = async () => {
      try {
        const frameWindow = frame.contentWindow, frameDocument = frame.contentDocument;
        await inlineFrameStyles(frameDocument);
        await waitForFrameAssets(frameDocument);
        const html2canvas = await loadFrameHtml2Canvas(frameWindow, frameDocument);
        frameWindow.scrollTo(0, 0);
        const background = frameWindow.getComputedStyle(frameDocument.body).backgroundColor || '#ffffff';
        if (external) {
          const body = frameDocument.body;
          if (!body || (!body.innerText.trim() && !body.querySelector('img,canvas,svg'))) throw Error('原型内容为空');
          if (body.querySelector('[data-internal],input[type=password],iframe') ||
              [...frameDocument.images].some(img => !img.naturalWidth)) throw Error('请检查原型的内部元素、嵌入页或缺失图片');
          checkText([body.innerText,...[...body.querySelectorAll('input,textarea,select')].map(el => el.value || el.placeholder || '')].join('\n'),page.title);
        }
        const height = external ? Math.max(page.viewport.height,frameDocument.documentElement.scrollHeight) : page.viewport.height;
        const canvas = await html2canvas(frameDocument.body, { width:page.viewport.width, height, windowWidth:page.viewport.width, windowHeight:page.viewport.height, scrollX:0, scrollY:0, x:0, y:0, scale:1, useCORS:true, allowTaint:false, backgroundColor:background, logging:false });
        resolve(canvas.toDataURL('image/png'));
      } catch (error) { reject(error); } finally { cleanup(); }
    };
    frame.onerror = () => { cleanup(); reject(new Error(`无法加载 ${page.title}`)); };
    frame.src = `/content/${encodeURI(page.file)}?capture=${Date.now()}`;
    document.body.appendChild(frame);
  });
}

async function inlineFrameStyles(frameDocument) {
  const links = [...frameDocument.querySelectorAll('link[rel="stylesheet"]')];
  for (const link of links) {
    const response = await fetch(link.href, { cache:'no-store' });
    if (!response.ok) throw new Error(`无法读取原型样式：${link.href}`);
    const css = rebaseCssUrls(await response.text(), link.href);
    const style = frameDocument.createElement('style');
    style.dataset.exportStylesheet = link.href;
    style.textContent = css;
    // A clone can resolve the original relative link against the host URL.
    style.media = link.media;
    link.replaceWith(style);
  }
}

function rebaseCssUrls(css, stylesheetUrl) {
  return css.replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/g, (match, quote, value) => {
    const resource = value.trim();
    if (!resource || /^(data:|blob:|https?:|\/)/i.test(resource)) return match;
    return `url("${new URL(resource, stylesheetUrl).href}")`;
  });
}

async function waitForFrameAssets(frameDocument) {
  for (const image of frameDocument.images) image.loading = 'eager';
  await frameDocument.fonts?.ready;
  await Promise.all([...frameDocument.images].map(async (image) => {
    if (image.complete) { try { await image.decode?.(); } catch {} return; }
    await new Promise((resolve) => { image.addEventListener('load', resolve, { once:true }); image.addEventListener('error', resolve, { once:true }); });
  }));
  // Offscreen child frames can be suspended in WebKit. Wait on the visible host instead.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function loadFrameHtml2Canvas(frameWindow, frameDocument) {
  if (frameWindow.html2canvas) return Promise.resolve(frameWindow.html2canvas);
  return new Promise((resolve, reject) => {
    const script = frameDocument.createElement('script');
    script.src = '/vendor/html2canvas.umd.js';
    script.onload = () => frameWindow.html2canvas ? resolve(frameWindow.html2canvas) : reject(new Error('截图组件未初始化'));
    script.onerror = () => reject(new Error('无法加载截图组件'));
    frameDocument.head.appendChild(script);
  });
}

async function refreshExternalChanges() {
  if (!state.module || state.editorDirty || document.querySelector('dialog[open]')) return;
  try {
    const currentModule = state.module, currentPage = state.page;
    const paused = () => currentModule !== state.module || currentPage !== state.page || document.querySelector('dialog[open]');
    const manifest = await api('/api/manifest');
    if (paused()) return;
    if (JSON.stringify(manifest) !== JSON.stringify(state.manifest)) { const moduleId = state.module.id; state.manifest = manifest; state.canvasPositions = new Map(); renderNav(); const current = manifest.modules.find((module) => module.id === moduleId && !module.hidden); await selectModule(current?.id || firstVisibleModule()?.id); toast('已加载 Agent 更新的项目结构'); return; }
    const watched = [state.module.prd, state.page?.file, state.page?.annotationFile].filter(Boolean);
    for (const path of watched) {
      const result = await api(`/api/file?path=${encodeURIComponent(path)}`);
      if (paused()) return;
      if (state.snapshots.has(path) && state.snapshots.get(path) !== result.content) {
        state.snapshots.set(path, result.content);
        if (path === state.module.prd) await renderDocument(result.content);
        if (state.page && path === state.page.file) { state.frame = null; renderPrototype(); }
        if (state.page && path === state.page.annotationFile) { await loadAnnotations(result.content); renderBubbles(); }
        setStatus('已加载 Agent 更新');
      }
    }
    refreshReview();
  } catch (error) { setStatus(`同步失败：${error.message}`); }
}

function closeMenu() {
  if (!$('#nav').classList.contains('open')) return;
  $('#nav').classList.remove('open');
  $('#menu').setAttribute('aria-expanded', 'false');
  $('#nav-dismiss').hidden = true;
  $('.shell').inert = false;
  if ($('#menu').getClientRects().length) $('#menu').focus({preventScroll:true});
}

function bind() {
  $('#merge-base').onclick = () => {
    state.editorBase = state.diskBase;
    $('#conflict').hidden = true;
    $('#save-editor').disabled = false;
    $('#editor-status').textContent = '已更新比较基准，尚未保存';
    $('#editor-content').focus();
  };
  $('#menu').onclick = () => {
    if ($('#nav').classList.contains('open')) return closeMenu();
    $('#nav').classList.add('open');
    $('#menu').setAttribute('aria-expanded', 'true');
    $('#nav-dismiss').hidden = false;
    $('.shell').inert = true;
    ($('.nav-item.active') || $('#nav-close')).focus();
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('#nav').classList.contains('open')) {
      closeMenu();
    }
  });
  $('#nav-close').onclick = $('#nav-dismiss').onclick = closeMenu;
  matchMedia('(max-width:1150px)').addEventListener('change', closeMenu);
  $$('.tab').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  $('#page-select').addEventListener('change', (event) => selectPage(event.target.value));
  $('#open-example').addEventListener('click', async () => {
    await selectModule('foundation');
    if (state.module?.id === 'foundation' && state.page) $('#compare-button').click();
  });
  $('#compare-button').addEventListener('click', () => { if (state.page) { state.prototypeExpanded = false; state.inspectorOpen = true; state.inspectorTab = 'prd'; setView('prototype'); } });
  $('#exit-compare').addEventListener('click', () => setView('document'));
  $('#expand-prototype').addEventListener('click', () => { state.prototypeExpanded = !state.prototypeExpanded; state.inspectorOpen = !state.prototypeExpanded; updateReviewLayout(); requestAnimationFrame(renderPrototype); });
  $('#floating-inspector').addEventListener('click', () => { state.inspectorOpen = true; updateReviewLayout(); });
  $('#close-inspector').addEventListener('click', () => { if (state.prototypeExpanded) { state.inspectorOpen = false; updateReviewLayout(); } });
  $$('.inspector-tab').forEach((button) => button.addEventListener('click', () => setInspectorTab(button.dataset.inspector)));
  $('#annotation-visibility-button').addEventListener('click', () => { state.showAnnotations = !state.showAnnotations; updateAnnotationControls(); renderBubbles(); });
  $('#annotate-button').addEventListener('click', () => { state.annotate = !state.annotate; if (state.annotate) { state.showAnnotations = true; toast('请在原型上点击要标注的位置'); } updateAnnotationControls(); renderPrototype(); });
  $('#process-toggle').addEventListener('click', toggleProcessModules);
  $('#edit-button').addEventListener('click', openEditor); $('#editor-file').addEventListener('change', loadEditorFile); $('#save-editor').addEventListener('click', (event) => { event.preventDefault(); saveEditor(); });
  const guardClose = event => {
    if ($('#editor-file').disabled || !discardDraft()) event.preventDefault();
    else state.editorDirty = false;
  };
  $('#editor').addEventListener('cancel', guardClose);
  $('#editor form').addEventListener('submit', guardClose);
  window.addEventListener('beforeunload', event => {
    if (state.editorDirty || ($('#feedback-dialog').open && feedbackDirty()) || ($('#note-dialog').open && noteDirty())) { event.preventDefault(); event.returnValue = true; }
  });
  $('#editor-content').addEventListener('input', () => {
    state.editorDirty = $('#editor-content').value !== state.editorBase;
    $('#editor-status').textContent = !$('#conflict').hidden ? '保存冲突，草稿已保留' : state.editorDirty ? '未保存' : '';
  });
  $('#delivery-preview').addEventListener('click',previewDelivery);
  $('#export-button').addEventListener('click', openExportDialog);
  $('#export-bundle-button').addEventListener('click', () => { exportModule(); });
  $('#export-copy-button').addEventListener('click', copyFeishuNotionMarkdown);
  $('#export-download-button').addEventListener('click', downloadFeishuNotionMarkdown);
  $('#auto-layout').addEventListener('click', autoLayoutCanvas);
  $('#zoom-in').addEventListener('click', () => { state.zoom = Math.min(1, state.zoom + .1); renderCanvas(); });
  $('#zoom-out').addEventListener('click', () => { state.zoom = Math.max(.3, state.zoom - .1); renderCanvas(); });
  window.addEventListener('message', async (event) => {
    if (event.source !== state.frame?.contentWindow || event.origin !== window.location.origin || event.data?.type !== 'living-prd:navigate') return;
    const next = state.manifest.pages.find((page) => page.id === event.data.pageId);
    if (!next) return;
    if (next.moduleId !== state.module.id) await selectModule(next.moduleId);
    await selectPage(next.id);
    setView('prototype');
  });
  window.addEventListener('resize', () => { if (state.view === 'prototype') renderPrototype(); });
}

function escapeHtml(value='') { return String(value).replace(/[&<>"]/g, (character) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[character])); }

boot().catch((error) => { document.body.innerHTML = `<pre style="padding:32px">${escapeHtml(error.stack || error.message)}</pre>`; });
