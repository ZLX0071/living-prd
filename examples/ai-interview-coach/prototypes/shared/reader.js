// The four sample documents use headings, lists, quotes and simple pipe tables.
// Keep all source text inert, including rules containing comparison operators.
function renderDocument(source) {
  const fragment = new DocumentFragment();
  let group;
  function append(parent, tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text.replace(/`([^`]+)`/g, '$1');
    parent.append(node);
    return node;
  }
  for (const line of source.split(/\r?\n/)) {
    if (line.startsWith('|')) {
      if (/^\|[\s:|-]+$/.test(line)) continue;
      const header = group?.tagName !== 'TABLE';
      if (header) group = append(fragment, 'table');
      const row = group.insertRow();
      for (const cell of line.slice(1,-1).split('|')) append(row, header ? 'th' : 'td', cell.trim());
    } else if (line.startsWith('- ')) {
      if (group?.tagName !== 'UL') group = append(fragment, 'ul');
      append(group, 'li', line.slice(2));
    } else {
      group = null;
      if (!line.trim()) continue;
      const heading = line.match(/^(#{1,3}) (.+)$/);
      if (heading) append(fragment, 'h' + heading[1].length, heading[2]);
      else append(fragment, 'p', line.replace(/^> /,''));
    }
  }
  return fragment;
}

async function loadDocument() {
  const base = new URL('../../', import.meta.url);
  const response = await fetch(new URL('living-prd.json', base));
  if (!response.ok) throw Error('manifest');
  const {pages, modules} = await response.json();
  const page = pages.find(item => new URL(item.file, base).pathname === location.pathname);
  const path = modules.find(item => item.id === page?.moduleId)?.prd;
  if (!/^(prd|reference)\/[a-z0-9-]+\.md$/.test(path)) throw Error('path');
  const doc = await fetch(new URL(path, base));
  if (!doc.ok) throw Error('document');
  const source = await doc.text();
  if (!source.startsWith('# ')) throw Error('format');
  return renderDocument(source);
}

export function openDocument() {
  if (document.querySelector('.reader')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'reader';
  dialog.setAttribute('aria-label','当前原型对应文档');
  dialog.innerHTML = `<form method="dialog"><strong>示例文档 · 只读</strong>
    <button class="button primary" autofocus>返回原型</button></form>
    <article tabindex="0" aria-live="polite"></article>
    <footer><a href="../../../../#local">如何在本地编辑与导出 →</a></footer>`;
  document.body.append(dialog);
  const article = dialog.querySelector('article');
  async function refresh() {
    article.textContent = '正在读取文档…';
    try {
      article.replaceChildren(await loadDocument());
    } catch {
      article.innerHTML = '<p>暂时无法读取文档。可以返回原型继续体验。</p><button class="button">重新加载</button>';
      article.querySelector('button').onclick = refresh;
    }
  }
  dialog.onclose = () => {
    if (location.hash === '#doc') history.replaceState(null, '', location.pathname + location.search);
    dialog.remove();
    // The close event may run after the user already focused the answer field.
    if (document.activeElement === document.body) {
      document.querySelector('#show-doc').focus({preventScroll:true});
    }
  };
  dialog.showModal();
  refresh();
}
