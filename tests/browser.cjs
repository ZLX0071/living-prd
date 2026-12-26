// Run against local static and disposable workspace servers only.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const site = 'http://127.0.0.1:' + Number(process.env.SITE_PORT || 49372);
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
  await page.goto(site);
  await click('[data-image="08-global-canvas"]');
  await page.locator("#preview").evaluate(img => img.decode());
  assert.equal(await page.getAttribute("#preview","alt"),"全局画布");
  await layout();
  const [original] = await Promise.all([page.waitForEvent('popup'),click('.zoom')]);
  await original.waitForLoadState();
  assert.equal(original.url(),await page.locator('#preview').evaluate(img=>img.src));
  await original.close();
  const links = await page.locator('a[href*="prototypes/pages"]').evaluateAll(nodes => [...new Set(nodes.map(n=>n.href))]);
  assert.equal(links.length,7);
  for (const url of links) {
    await page.goto(url);
    await page.waitForSelector('main');
    await layout();
  }
  await page.goto(links.find(url=>url.endsWith('prep-home.html')));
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
