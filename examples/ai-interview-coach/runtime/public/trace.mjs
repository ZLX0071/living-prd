// One rule per ATX heading. Ignore fenced examples in authoring notes.
export function* outsideFences(markdown) {
  let fence;
  for (const line of markdown.split(/\r?\n/)) {
    if (fence) {
      if (fence.test(line)) fence = null;
      continue;
    }
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (marker) {
      fence = new RegExp('^ {0,3}' + marker[1][0] + '{' + marker[1].length + ',}\\s*$');
      continue;
    }
    yield line;
  }
}

export function requirementIds(markdown) {
  const ids = [];
  for (const line of outsideFences(markdown)) {
    const match = line.match(/^ {0,3}#{1,6}\s+(F-[a-z0-9]+(?:-[a-z0-9]+)*-\d+)(?=\s|$)/);
    if (match) ids.push(match[1]);
  }
  return ids;
}

export function checkReferences(markdown, notes) {
  const ids = requirementIds(markdown);
  for (const note of notes) {
    if (note.status === 'resolved' || note.requirementId === undefined) continue;
    const count = ids.filter(id => id === note.requirementId).length;
    if (count !== 1) throw Error(`标注 ${note.id} 引用的 ${note.requirementId} 在所属文档中匹配 ${count} 个标题，应恰好一个`);
  }
}

export function inspectTarget(doc, item) {
  if (!doc || !item.target) return {};
  let nodes;
  try { nodes = doc.querySelectorAll(item.target); }
  catch { return { warning: '选择器无效' }; }
  if (nodes.length !== 1) return { warning: nodes.length ? '匹配多个元素' : '找不到目标' };
  const target = nodes[0];
  const declared = target.getAttribute('data-requirement');
  if (declared && item.requirementId && declared !== item.requirementId) {
    return { warning: '原型规则 ' + declared + ' 与标注不符' };
  }
  if (!target.getClientRects().length) return { warning: '目标在当前状态不可见' };
  return { target };
}
