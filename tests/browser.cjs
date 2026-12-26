// Run against local static and disposable workspace servers only.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const site = 'http://127.0.0.1:' + Number(process.env.SITE_PORT || 49372);
const home = site + (process.env.SITE_PREFIX || '/');
const workspace = 'http://127.0.0.1:' + Number(process.env.TEST_PORT || 49373);
async function check(browser,width) {
  const page = await browser.newPage({viewport:{width,height:900}});
  const generated = 'http://127.0.0.1:' + Number(process.env.GENERATED_PORT || 49374);
  const errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (![workspace,site,generated].includes(url.origin)) return route.abort();
    if (route.request().method() === 'PUT') return route.fulfill({status:409,json:{error:'冲突测试'}});
    return route.continue();
  });
  const click = selector => page.locator(selector).first().click();
  async function layout() {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),page.url());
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
  const cards = page.locator('a.card');
  assert.equal(await cards.count(),titles.length);
  for (const [index,title] of titles.entries()) {
    await cards.nth(index).click();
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
  assert.equal(await page.inputValue('#answer-input'),'这是测试回答'.repeat(5));
  await page.press('#answer-input','Enter');
  assert.match(await page.innerText('#session-progress'),/2\/10/);
  await click('.session-links a:last-child');
  await click('#go-mistake-book');
  await click('.m-actions button');
  assert.equal(await page.locator('.count').first().innerText(),'3 题');
  await click('#retrain-button');
  assert.match(await page.innerText('.chat'),/Q7/);
  await page.goto(workspace);
  await page.waitForSelector('#markdown h1');
  await layout();
  if (width < 1000) await click('#menu');
  await click('[data-module="prep-planner"]');
  await click('#compare-button:enabled');
  await layout();
  const frame = page.frameLocator('#prototype-stage iframe');
  await frame.locator('#company').fill('测试');
  await click('#expand-prototype');
  assert.equal(await frame.locator('#company').inputValue(),'测试');
  await frame.locator('.prep-actions a').first().click();
  await frame.locator('#answer-input').waitFor();
  await click('#annotation-visibility-button');
  await page.waitForSelector('.annotation-overlay .bubble');
  await click('#exit-compare');
  await click('#edit-button');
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
  await page.keyboard.press('Escape');
  await click('[data-view="canvas"]');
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
  const browser = await chromium.launch({channel:'chrome'});
  try { for (const width of [390,1440]) await check(browser,width); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
