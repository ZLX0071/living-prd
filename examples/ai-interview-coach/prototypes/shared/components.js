export function shell({ active = '', content = '', nav } = {}) {
  const links = nav || [
    { href: './components.html', label: '组件', pageId: 'components' },
    { href: './states.html', label: '状态', pageId: 'states' },
  ];
  const navHtml = links.map((link) => `<a class="button${link.pageId === active ? ' primary' : ''}" href="${link.href}" data-nav="${link.pageId}">${link.label}</a>`).join('');
  const heading = window.parent === window
    ? '<div class="demo-nav"><a class="wordmark" href="../../../../#flow-title">← 演示目录</a><button class="button" id="show-doc" aria-haspopup="dialog">查看文档</button></div>'
    : '<div class="wordmark">▲ 面试陪练</div>';
  return `<div class="app-shell"><header class="topbar">${heading}<nav>${navHtml}</nav></header>${content}</div>`;
}

export function mount(content) {
  document.querySelector('#app').innerHTML = content;
  const button = document.querySelector('#show-doc');
  if (button) {
    const open = async () => {
      try {
        const { openDocument } = await import('./reader.js');
        button.textContent = '查看文档';
        openDocument();
      } catch {
        button.textContent = '文档加载失败，点击重试';
      }
    };
    button.onclick = open;
    if (location.hash === '#doc') open();
  }
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-nav]');
  if (!target || window.parent === window) return;
  event.preventDefault();
  window.parent.postMessage({ type: 'living-prd:navigate', pageId: target.dataset.nav }, window.location.origin);
});
