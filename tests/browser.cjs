// Run against local static and disposable workspace servers only.
const {launch,viewport} = require('./engine.cjs');
const assert = require('node:assert/strict');
const site = 'http://127.0.0.1:' + Number(process.env.SITE_PORT || 49372);
const home = site + (process.env.SITE_PREFIX || '/');
const workspace = 'http://127.0.0.1:' + Number(process.env.TEST_PORT || 49373);
// Open the actual download in a fresh context without the workspace or a network.
async function readOffline(browser, width, delivery, press) {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'living-reader-'));
  const file = path.join(dir,'交付 文件.html');
  const reader = await browser.newPage(viewport(width));
  reader.setDefaultTimeout(6000);
  try {
    await delivery.saveAs(file);
    const errors = [];
    reader.on('pageerror', e => errors.push(e.message));
    await reader.route(/^https?:/, route => {
      errors.push(route.request().url());
      return route.abort();
    });
    await reader.goto(require('node:url').pathToFileURL(file).href);
    assert.equal(await reader.locator('script,iframe').count(),0);
    assert.equal(await reader.locator('section').count(),7);
    assert.equal(await reader.locator('nav a').count(),7);
    const images = await reader.locator('img').evaluateAll(nodes =>
      nodes.map(i => i.complete && i.naturalWidth > 0 && i.naturalHeight > 0));
    assert.deepEqual(images, Array(5).fill(true));
    await press(reader.locator('nav a[href="#m5"]'));
    await reader.waitForURL('**#m5');
    assert.match(await reader.locator('#m5 article').innerText(),/进度与软计时/);
    const label = reader.locator('#m5 .proof label').first();
    const shot = reader.locator('#m5 .shot').first();
    await press(label);
    if (width <= 430) assert.ok(await shot.evaluate(el => {
      el.scrollLeft = 100;
      return el.scrollLeft > 0 && document.documentElement.scrollWidth <= innerWidth;
    }));
    await press(label);
    assert.ok(await shot.evaluate(el => el.scrollWidth <= el.clientWidth));
    await press(reader.locator('#m5 a[href="#top"]'));
    await reader.waitForURL('**#top');
    assert.deepEqual(errors,[]);
    console.log('Offline reader passed',width);
  } finally {
    await reader.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}

async function check(browser,width) {
  const page = await browser.newPage(viewport(width));
  const generated = 'http://127.0.0.1:' + Number(process.env.GENERATED_PORT || 49374);
  const errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && response.request().resourceType() === 'stylesheet') errors.push(response.url());
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (![workspace,site,generated].includes(url.origin)) return route.abort();
    if (route.request().method() === 'PUT') return route.fulfill({status:409,json:{error:'冲突测试'}});
    return route.continue();
  });
  const press = locator => width <= 430 ? locator.tap() : locator.click();
  const click = selector => press(page.locator(selector).first());
  async function layout() {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),page.url());
    if (width <= 430) assert.equal(await page.evaluate(()=>innerWidth), page.viewportSize().width, page.url());
  }
  // Keep clipboard tests inside the browser fixture.
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async text => { window.copiedText = text; } }
  }));
  await page.goto(home);
  await click('#copy');
  assert.equal(await page.evaluate(() => window.copiedText),'npx skills add ZLX0071/living-prd');
  await click('a[href$="#doc"]');
  await page.getByRole('heading',{name:'岗位准备与题单', exact:true}).waitFor();
  await click('.reader form button');
  await page.waitForSelector('.reader',{state:'detached'});
  assert.equal(new URL(page.url()).hash,'');
  await click('.wordmark');
  await page.waitForURL(home + '#flow-title');
  await click('[data-image="08-global-canvas"]');
  await page.locator("#preview").evaluate(img => img.decode());
  assert.equal(await page.getAttribute("#preview","alt"),"全局画布");
  await layout();
  const [original] = await Promise.all([page.waitForEvent('popup'),click('.zoom')]);
  await original.waitForLoadState();
  assert.equal(original.url(),await page.locator('#preview').evaluate(img=>img.src));
  await original.close();
  const titles = ['岗位准备与题单','模拟面试','报告与错题本','报告与错题本','模拟面试','组件与状态','组件与状态'];
  if (width <= 430) await page.setViewportSize({width:320,height:568});
  await layout();
  const cards = page.locator('a.card');
  assert.equal(await cards.count(),titles.length);
  for (const [index,title] of titles.entries()) {
    await press(cards.nth(index));
    await page.waitForSelector('main');
    assert.ok(page.url().startsWith(home + 'examples/ai-interview-coach/prototypes/pages/'));
    await layout();
    await click('#show-doc');
    await page.waitForSelector('.reader table');
    assert.equal(await page.innerText('.reader h1'),title);
    assert.ok(await page.locator('.reader').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await page.keyboard.press('Escape');
    await page.waitForSelector('.reader',{state:'detached'});
    if (page.url().endsWith('interview-states.html')) {
      await page.getByRole('button',{name:'重试',exact:true}).click();
      await page.getByText('已重新发送（演示）').waitFor();
    }
    await click('.wordmark');
    await page.waitForURL(home + '#flow-title');
  }
  if (width <= 430) await page.setViewportSize({width,height:900});
  await click('.cta');
  await page.fill('#company','临时岗位');
  await page.route('**/prd/05-prep-planner.md',route=>route.fulfill({status:503}),{times:1});
  await click('#show-doc');
  await click('.reader article button');
  await page.waitForSelector('.reader table');
  await click('.reader form button');
  assert.equal(await page.inputValue('#company'),'临时岗位');
  await click('#show-doc');
  await click('.reader footer a');
  await page.waitForURL(home + '#local');
  assert.match(await page.innerText('#local'),/npm run dev/);
  assert.match(await page.innerText('.install code'),/^npx skills add/);
  await click('.cta');
  await click('#generate-btn');
  assert.match(await page.innerText('#generate-hint'),/公司/);
  await page.fill('#company','测试公司');
  await page.fill('#role','产品经理');
  await page.fill('#jd-textarea','短');
  await click('#generate-btn');
  assert.match(await page.innerText('#generate-hint'),/50/);
  await page.fill('#jd-textarea','');
  await click('#generate-btn');
  assert.equal(await page.locator('#sample-list li').count(),10);
  await click('#sample-list a');
  await click('#hint-button');
  await click('#hint-button');
  assert.ok(await page.isDisabled('#hint-button'));
  await click('#send-btn');
  assert.match(await page.innerText('.composer'),/当前 0/);
  await page.fill('#answer-input','这是测试回答'.repeat(5));
  await click('#show-doc');
  await page.waitForSelector('.reader table');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.reader',{state:'detached'});
  await click('#show-doc');
  await page.waitForSelector('.reader table');
  // Model an immediate return to typing, before the deferred close event fires.
  await page.evaluate(()=>{
    document.querySelector('.reader').close();
    document.querySelector('#answer-input').focus();
  });
  await page.waitForSelector('.reader',{state:'detached'});
  assert.equal(await page.evaluate(()=>document.activeElement.id),'answer-input');
  assert.equal(await page.inputValue('#answer-input'),'这是测试回答'.repeat(5));
  await page.keyboard.press('Enter');
  assert.match(await page.innerText('#session-progress'),/2\/10/);
  await click('.session-links a:last-child');
  await click('#go-mistake-book');
  await click('.m-actions button');
  assert.equal(await page.locator('.count').first().innerText(),'3 题');
  await click('#retrain-button');
  assert.match(await page.innerText('.chat'),/Q7/);
  for (const flag of ['capture','canvas']) {
    await page.goto(workspace);
    await page.evaluate(() => sessionStorage.setItem('living-prd:practice','test-key'));
    await page.goto(workspace+'/content/prototypes/pages/interview-session.html?'+flag+'=1');
    await page.waitForSelector('#session-progress');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('living-prd:practice')), 'test-key');
    await page.goto(workspace+'/content/prototypes/pages/mistake-book.html?'+flag+'=1');
    await page.locator('#retrain-button').evaluate(link=>{
      link.addEventListener('click',event=>event.preventDefault());
      link.click();
    });
    assert.equal(await page.evaluate(() => sessionStorage.getItem('living-prd:practice')), 'test-key');
    await page.evaluate(() => sessionStorage.removeItem('living-prd:practice'));
  }
  await page.goto(workspace);
  await page.waitForSelector('#markdown h1');
  await layout();
  if (width <= 430) {
    await click('#menu');
    assert.ok(await page.locator('.shell').evaluate(el=>el.inert));
    await page.touchscreen.tap(width-16,60);
    assert.ok(await page.isHidden('#nav'));
    assert.ok(await page.isHidden('#export-dialog'));
    assert.equal(await page.getAttribute('#menu','aria-expanded'),'false');
    await click('#menu');
    await click('#nav-close');
    await click('#menu');
    await page.setViewportSize({width:1200,height:800});
    await page.waitForFunction(()=>!document.querySelector('.shell').inert);
    await page.setViewportSize({width,height:900});
    assert.ok(await page.isHidden('#nav'));
    await click('#menu');
  }
  await click('[data-module="prep-planner"]');
  await click('#compare-button:enabled');
  await layout();
  const frame = page.frameLocator('#prototype-stage iframe');
  if (width <= 430) {
    await page.setViewportSize({width:320,height:568});
    assert.ok(await page.locator('#page-select').evaluate(el=>el.clientWidth>=150));
    assert.ok(await page.locator('.prototype-toolbar').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await page.setViewportSize({width,height:900});
  }
  await frame.locator('#company').fill('测试');
  await click('#expand-prototype');
  assert.equal(await frame.locator('#company').inputValue(),'测试');
  await frame.locator('.prep-actions a').first().click();
  await frame.locator('#answer-input').waitFor();
  await click('#annotation-visibility-button');
  await page.waitForSelector('.annotation-overlay .bubble');
  await click('#exit-compare');
  await click('#edit-button');
  if (width <= 430) {
    await page.setViewportSize({width:320,height:568});
    await layout();
    assert.ok(await page.locator('#editor-content').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16));
    await page.setViewportSize({width:568,height:320});
    assert.ok(await page.locator('#editor-content').evaluate(el=>el.clientHeight>=120));
    await page.setViewportSize({width,height:900});
  }
  await page.fill('#editor-content','草稿');
  page.once('dialog', dialog => dialog.dismiss());
  await page.selectOption('#editor-file',{index:1});
  assert.equal(await page.inputValue('#editor-content'),'草稿');
  await click('#save-editor');
  await page.getByText('冲突测试').waitFor();
  page.once('dialog', dialog => dialog.accept());
  await page.keyboard.press('Escape');
  await click('#export-button');
  const [download] = await Promise.all([page.waitForEvent('download'),click('#export-download-button')]);
  const markdown = require('node:fs').readFileSync(await download.path(),'utf8');
  assert.match(markdown,/模拟面试/);
  assert.match(markdown,/面试边界状态/);
  assert.equal(download.suggestedFilename(),'mock-interview-feishu-notion.md');
  // A visible placeholder can contain personal data even if the input is empty.
  await page.route('**/content/prototypes/pages/*.html?capture=*',route=>route.fulfill({
    contentType:'text/html',body:'<body>Sample<input placeholder="138 0000 0000"></body>'
  }),{times:1});
  await click('#delivery-preview');
  await page.locator('#export-status').filter({hasText:'疑似敏感信息'}).waitFor();
  assert.doesNotMatch(await page.innerText('#export-status'),/138/);
  assert.equal(await page.locator('.capture-frame').count(),0);
  assert.ok(await page.isHidden('#delivery'));
  await click('#delivery-preview');
  await page.waitForSelector('#delivery[open]',{timeout:20000});
  assert.ok(await page.isDisabled('#delivery-save'));
  const preview = page.frameLocator('#delivery iframe');
  await preview.locator('nav').waitFor();
  assert.equal(await preview.locator('section').count(),7);
  assert.equal(await preview.locator('article').count(),1);
  assert.equal(await preview.locator('img').count(),5);
  assert.equal(await preview.locator('script').count(),0);
  const zoom = preview.locator('.proof label').first();
  const shot = preview.locator('.shot').first();
  await press(zoom);
  assert.ok(await shot.evaluate(el=>{
    el.scrollLeft=80;
    return el.scrollLeft>0 && document.documentElement.scrollWidth<=innerWidth;
  }));
  await press(zoom);
  assert.ok(await shot.evaluate(el=>el.scrollWidth<=el.clientWidth));
  if (width <= 430) {
    await page.setViewportSize({width:568,height:320});
    assert.ok(await page.locator('#delivery iframe').evaluate(el=>el.clientHeight>=155));
    await layout();
    await click('#delivery-check');
    assert.ok(await page.isEnabled('#delivery-save'));
    await click('#delivery-check');
    await page.setViewportSize({width:320,height:568});
    assert.ok(await page.locator('#delivery').evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  await click('#delivery-check');
  const [delivery] = await Promise.all([page.waitForEvent('download'),click('#delivery-save')]);
  const html = require('node:fs').readFileSync(await delivery.path(),'utf8');
  assert.match(html,/进度与软计时/);
  assert.doesNotMatch(html,/shaping\/05|#session-progress|a-int-session-|<script|<iframe|language-mermaid/);
  await readOffline(browser,width,delivery,press);
  await page.route('**/api/delivery',async route=>{
    const response=await route.fetch();
    const changed=await response.json();
    changed.modules[0].token='stale';
    await route.fulfill({json:changed});
  },{times:1});
  await click('#delivery-save');
  await page.locator('#delivery-info').filter({hasText:'材料已变化'}).waitFor();
  assert.ok(await page.isDisabled('#delivery-save'));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await click('[data-view="canvas"]');
  await page.waitForSelector('.canvas-card iframe[src$="?canvas=1"]');
  if (width <= 430) {
    await page.setViewportSize({width:568,height:320});
    assert.ok(await page.locator('#canvas-scroll').evaluate(el=>el.clientHeight>=210));
    await page.setViewportSize({width,height:900});
  }
  await click('#zoom-in');
  assert.equal(await page.innerText('#zoom-label'),'70%');
  await layout();
  if (process.env.GENERATED_PORT) {
    await page.goto(generated);
    await page.waitForSelector('#markdown h1');
    if (width < 1000) await click('#menu');
    await click('[data-module="foundation"]');
    await click('#compare-button:enabled');
    await frame.locator('nav [data-nav="states"]').click();
    await page.waitForFunction(() => document.querySelector('#page-select').value === 'states');
    await frame.locator('h1').waitFor();
    await layout();
    console.log('generated',width,await frame.locator('h1').innerText());
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width,'passed');
}
(async()=>{
  const browser = await launch();
  try { for (const width of [390,1440]) await check(browser,width); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
