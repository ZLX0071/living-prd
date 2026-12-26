// Keep this projection separate from the internal review exports. No raw objects
// from the workspace are serialized in the recipient file.
import { checkReferences } from './trace.mjs';

export function checkText(value, field) {
  if (typeof value !== 'string') throw Error(field + ' 格式错误');
  const text = value.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'');
  if (/(?:内部(?:专用|评审|备注|资料|机密)|仅供内部|不得外发|保密|\[敏感\]|<!--|\b(?:password|api[_-]?key|access[_-]?token|secret)\s*[:=]|Bearer\s+\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b1[3-9]\d[ -]?\d{4}[ -]?\d{4}\b|(?:https?|file):\/\/|(?:localhost|127\.0\.0\.1)\b|\/(?:Users|home|private|tmp)\/|[a-z]:\\|(?:shaping|annotations|reference)\/|living-prd\.json|(?:^|[^\w-])[EV]-\d+\b|(?:依据|内部决定|意图裁决)[：:见 \t]*D-\d+\b)/i.test(text)) {
    throw Error(field + ' 含疑似敏感信息、内部引用或外链，请清理后重试');
  }
  return value;
}

export function publicPrd(text, field) {
  const lines = [];
  let privateSection = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '<!-- internal -->' && !privateSection) { privateSection = true; continue; }
    if (line.trim() === '<!-- /internal -->' && privateSection) { privateSection = false; continue; }
    if (/<!--\s*\/?internal/i.test(line)) throw Error(field + ' 内部区块标记不匹配');
    if (privateSection || /^\s*(?:- )?依据[：:]\s*D-\d+(?:[、,，\s]+D-\d+)*\s*$/.test(line)) continue;
    lines.push(line);
  }
  const result = lines.join('\n').trim();
  if (privateSection || !result) throw Error(field + ' 内部区块未关闭或正文为空');
  if (/^\s*(?:- )?依据[：:].*D-\d+/m.test(result)) throw Error(field + ' 请移除内部决定引用');
  return checkText(result,field);
}

export function publicNotes(prd, notes, field) {
  const chosen = notes.filter(n => n.external === true);
  // Even resolved explanations need a live reference for recipients.
  checkReferences(prd,chosen.map(n => ({id:n.id,requirementId:n.requirementId})));
  return chosen.map(n => ({
    number:n.number, title:checkText(n.title,field), content:checkText(n.content ?? '',field),
    rule:checkText(n.requirementId ?? '',field)
  }));
}

const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

// Parse into an inert template. Rebuild only text and structural elements,
// discarding attributes, handlers and source links.
function prose(markdown, parse) {
  const template = document.createElement('template');
  template.innerHTML = parse(markdown);
  for (const code of template.content.querySelectorAll('pre > code.language-mermaid')) {
    const lines = code.textContent.trim().split(/\r?\n/);
    const labels = new Map();
    const list = document.createElement('ul');
    const node = raw => {
      const match = raw.trim().match(/^([a-zA-Z0-9_]+)(?:\[([^\]]+)\])?$/);
      if (!match) throw Error('请将复杂流程图补充为独立可读的步骤说明');
      if (match[2]) labels.set(match[1], match[2]);
      return labels.get(match[1]) || match[1];
    };
    for (const line of lines) {
      if (!line.trim() || /^\s*(?:flowchart|graph)\s+\w+\s*$/.test(line)) continue;
      const steps = line.split('-->');
      if (steps.length < 2) throw Error('请将复杂流程图改为文字步骤');
      const li = document.createElement('li');
      li.textContent = steps.map(node).join(' → ');
      list.append(li);
    }
    code.parentNode.replaceWith(list);
  }
  const walk = node => {
    if (node.nodeType === 3) return esc(node.data);
    const tag = node.localName;
    if (!tag) return '';
    if (['img','video','audio','script','style','iframe','object','svg','form','input','a'].includes(tag)) {
      throw Error('正文包含链接、嵌入资源或活动内容，请改为独立可读的文字');
    }
    const body = [...node.childNodes].map(walk).join('');
    if (!/^(h[1-6]|p|ul|ol|li|blockquote|strong|em|del|code|pre|br|hr|table|thead|tbody|tr|th|td)$/.test(tag)) return body;
    return `<${tag}>${body}</${tag}>`;
  };
  checkText(template.content.textContent,'可见正文');
  return [...template.content.childNodes].map(walk).join('');
}

export function recipientHtml(data, parse) {
  const pages = data.modules.flatMap(m => m.pages);
  const num = i => String(i + 1).padStart(2,'0');
  const title = esc(data.name);
  const nav = data.modules.map((m,i) => `<a href="#m${i}">${num(i)}　${esc(m.title)}</a>`).join('');
  const feedback = (m,p,n) => {
    if (!data.version || !n.rule) return '';
    const ref = [data.version,m.title,p.title,'#' + n.number,n.rule].join(' / ');
    return `<details><summary>反馈此项</summary><p>复制以下内容，补充现象和期望后通过原渠道反馈。请勿附个人信息。</p><textarea aria-label="反馈定位与填写提示" rows="5" readonly>${esc(ref)}
观察到的现象：
期望的结果：</textarea></details>`;
  };
  const sections = data.modules.map((m,i) => `<section id="m${i}">
    <header><b>${num(i)}　${esc(m.title)}</b><a href="#top">返回目录 ↑</a></header>
    ${prose(m.prd,parse)}
    ${m.pages.map(p => {
      if (!/^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(p.png)) throw Error('缺少原型截图');
      return `<figure><div class="proof">
        <label><input type="checkbox">原尺寸查看<span> · 可滚动</span></label>
        <div class="shot" tabindex="0" role="region" aria-label="${esc(p.title)}截图"><img alt="${esc(p.title)}原型截图" src="${p.png}"></div>
        </div>
        <figcaption><small>原型视口 · ${p.viewport.width} × ${p.viewport.height}</small><h2>${esc(p.title)}</h2>
        ${p.notes.map(n => `<article><b>${n.number}　${esc(n.title)}</b><small>${esc(n.rule)}</small><p>${esc(n.content)}</p>${feedback(m,p,n)}</article>`).join('') || '<p>本页无公开标注。</p>'}
        </figcaption></figure>`;
    }).join('')}
  </section>`).join('');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${title} · 产品需求</title><style>
*{box-sizing:border-box}body{margin:0;background:#f5f6f2;color:#193c38;font:16px/1.8 system-ui,sans-serif;overflow-wrap:anywhere}
main{max-width:960px;margin:auto;padding:clamp(16px,4vw,42px)}nav,section{background:white;padding:clamp(18px,4vw,40px);border:1px solid #dce5dd;border-radius:14px;margin:18px 0}
nav{background:#163938;color:white}h1,h2,h3{line-height:1.4}nav h1{font-size:clamp(30px,5vw,46px);margin:.35em 0}
a{color:inherit;text-underline-offset:4px}nav a{display:block;padding:9px 0;border-top:1px solid #54716d;text-decoration:none}a:hover{text-decoration:underline}
header{display:flex;justify-content:space-between;gap:10px;color:#43766b;font-size:14px}header a{flex:none}small{display:block;opacity:.82}
details{font-size:14px}summary{color:#256354;cursor:pointer}textarea{display:block;width:100%;border:1px solid #bdcfc6;border-radius:6px;padding:10px;background:#f6f8f5;color:inherit;font:inherit;user-select:all}
.update{padding:14px 16px;background:#254b49;border-left:3px solid #b6ddd3}
figure{margin:28px 0 0;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:24px;border-top:1px solid #dae4de;padding-top:24px}
img{display:block;width:100%;height:auto;border:1px solid #dce5dd;border-radius:8px}article{border-top:1px solid #dce5dd;padding:14px 0}article p,pre{white-space:pre-wrap}table{display:block;overflow:auto;border-collapse:collapse}td,th{padding:8px;border:1px solid #dce5dd}
.proof{min-width:0}.proof label{display:flex;align-items:center;gap:6px;min-height:44px;cursor:pointer;font-size:14px;color:#256354}
.proof input{width:18px;height:18px;accent-color:#256354}.proof span{display:none}
.shot{overflow:auto;max-width:100%}.proof:has(:checked) span{display:inline}
@media screen{.proof:has(:checked) .shot{max-height:70vh}.proof:has(:checked) img{width:auto;max-width:none}}
@media print{.proof label{display:none}.shot{overflow:visible}}
@media(max-width:680px){figure{grid-template-columns:1fr}}@media print{section{break-before:page}nav{background:white;color:black}a{display:none}figure{break-inside:avoid}}
</style><main id="top"><nav><small>产品需求文档　${esc(data.version)} ${data.simulated?'· 模拟项目':''}</small>
<h1>${title}</h1><b>${data.modules.length} 个模块　${pages.length} 张原型截图　${pages.reduce((n,p)=>n+p.notes.length,0)} 条说明</b>
${data.update ? `<p class="update"><b>自 ${esc(data.update.from)} 更新</b><br>${esc(data.update.summary)}</p>` : ''}
<p>点击目录跳转。原型为静态截图，请按功能编号对照下方说明。</p>${nav}</nav>${sections}</main></html>`;
}
