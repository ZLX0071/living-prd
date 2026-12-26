// 本地演示只使用预设题目。JD 和回答均留在当前页面。
const questions = [
  '请介绍一次你推动跨团队合作的经历。',
  '如果新用户留存下降，你会怎么排查？',
  '介绍一个你负责的项目，以及你观察到的数据变化。',
  '面对两项冲突的需求，你会如何排序？',
  '如何把一个模糊的需求拆解成可交付的任务？',
  '如何验证一次改版是否有效？',
  '如果公众号粉丝增长停滞，你的下一步动作是什么？',
  '分享一次项目失败的经历，你做了哪些调整？',
  '如何设计一次目标用户访谈？',
  '你希望在这个岗位上解决什么问题？',
];
const $ = selector => document.querySelector(selector);
const lengthOf = value => [...value.trim()].length;

const params = new URLSearchParams(location.search);
const preview = params.has('capture') || params.has('canvas');

export function rememberPractice(mode) {
  if (preview) return;
  try { sessionStorage.setItem('living-prd:practice',mode); }
  catch { /* Continue with the default example when storage is unavailable. */ }
}

export function prepare() {
  const jd = $('#jd-textarea');
  const hint = $('#generate-hint');
  const button = $('#generate-btn');
  const [company, role] = document.querySelectorAll('.field input');
  hint.setAttribute('role', 'status');
  hint.textContent = '演示使用预设题单，不上传岗位信息。';
  jd.oninput = () => {
    $('#jd-counter').textContent = lengthOf(jd.value);
    button.disabled = lengthOf(jd.value) > 6000;
    hint.textContent = button.disabled ? '请精简至 6000 字以内' : '留空可使用通用题单';
  };
  button.onclick = () => {
    if ([company, role].some(field => !lengthOf(field.value) || lengthOf(field.value) > 30)) {
      hint.textContent = '请填写公司和岗位，各 1–30 字';
      return;
    }
    if (lengthOf(jd.value) && lengthOf(jd.value) < 50) {
      hint.textContent = '请填写至少 50 字的 JD，或留空使用通用题单';
      return;
    }
    const card = document.createElement('article');
    card.className = 'prep-card';
    card.id = 'sample-list';
    card.innerHTML = '<h2></h2><ol></ol><a class="button primary" data-nav="interview-session" href="./interview-session.html">开始模拟</a>';
    card.querySelector('h2').textContent = company.value.trim() + ' · ' + role.value.trim() + (lengthOf(jd.value) ? ' · 示例题单' : ' · 通用题单');
    for (const question of questions) {
      const li = document.createElement('li');
      li.textContent = question;
      card.querySelector('ol').append(li);
    }
    card.querySelector('a').onclick = () => rememberPractice('start');
    $('#sample-list')?.remove();
    $('.stack').prepend(card);
    hint.textContent = '已生成 10 道示例题';
    card.scrollIntoView({block:'center'});
  };
}

export function interview() {
  let mode;
  if (!preview) {
    try {
      mode = sessionStorage.getItem('living-prd:practice');
      sessionStorage.removeItem('living-prd:practice');
    } catch { /* The standalone demo still works without storage. */ }
  }
  const single = mode && mode !== 'start';
  let index = mode ? 0 : 2;
  let hints = 2;
  const end = Date.now() + (mode ? 1500 : 1112) * 1000;
  const input = $('#answer-input');
  const send = $('#send-btn');
  const hint = $('#hint-button');
  const notice = document.createElement('div');
  notice.setAttribute('role','status');
  notice.style.gridColumn = '1/-1';
  $('.composer').append(notice);
  const update = () => {
    const remaining = Math.ceil((end - Date.now()) / 1000);
    const time = remaining > 0 ? '剩余 ' + Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2,'0') : '已超时，可继续';
    $('#session-progress').textContent = (single ? '单题精练' : '第 ' + (index+1) + '/10 题 · ' + time) + ' · 提示剩 ' + hints;
    $('.fill').style.width = (single ? 100 : (index + 1) * 10) + '%';
    hint.textContent = '提示 · 剩 ' + hints + ' 次';
    hint.disabled = !hints;
  };
  function add(label, text, me = false) {
    const row = document.createElement('div');
    row.className = 'bubble-row';
    row.innerHTML = '<div class="bubble"><span class="who"></span></div>';
    row.firstChild.classList.toggle('me', me);
    row.querySelector('span').textContent = label;
    row.firstChild.append(text);
    $('.chat').append(row);
  }
  if (mode) {
    $('.eyebrow').textContent = 'Mock Interview · 本地示例';
    $('h1').textContent = single ? '错题重练' : '整场模拟进行中';
    $('.chat').replaceChildren();
    add('面试官', single ? mode : questions[index]);
  }
  update();
  const timer = setInterval(update, 1000);
  hint.onclick = () => {
    add('答题提示', hints === 2 ? '先交代背景和目标，再说明你的具体行动。' : '用前后数据验证结果，说明如何排除其他因素。');
    hints--;
    update();
    send.scrollIntoView({block:'end'});
  };
  input.onkeydown = event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    send.click();
  };
  send.onclick = () => {
    const size = lengthOf(input.value);
    if (size < 20 || size > 2000) {
      notice.textContent = '回答需 20–2000 字，当前 ' + size + ' 字。可以先请求提示。';
      return;
    }
    notice.textContent = '';
    add('你', input.value.trim(), true);
    input.value = '';
    if (single || index === questions.length - 1) {
      clearInterval(timer);
      $('.composer').replaceChildren('本次演示已完成，可查看下方示例报告。');
      $('#session-progress').textContent = '已完成';
    } else {
      index++;
      add('面试官 · 第 ' + (index+1) + ' 题', questions[index]);
      update();
      input.focus();
    }
    $('.composer').scrollIntoView({block:'end'});
  };
}
