const {launch,viewport} = require('./engine.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');

async function test(browser,width) {
  const p = await browser.newPage(viewport(width));
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(3500);
  const root = 'http://127.0.0.1:49872/';
  const url = root+'pages/shortlist.html';
  await p.route('**/*',r=>{
    const file = r.request().url().split('?')[0].slice(root.length);
    if (!['pages/shortlist.html','shared/proof.js','shared/draft.js','shared/proof.css'].includes(file)) return r.abort();
    return r.fulfill({path:path.join(__dirname,'../examples/shortlist/prototypes',file)});
  });
  await p.clock.install();
  const key = 'proof:shortlist:v2.2';
  const read = ()=>p.evaluate(k=>JSON.parse(sessionStorage.getItem(k)),key);
  const seed = data=>p.evaluate(([k,v])=>sessionStorage.setItem(k,v),[key,data]);
  const click = id=>p.click('#'+id);
  const pick = i=>p.click('[data-id="'+i+'"]');
  const enable = async()=>{
    await click('toggle');
    assert.ok(await p.isDisabled('#allow'));
    await p.check('#personal');
    await click('allow');
  };
  const empty = async()=>{
    assert.equal(await read(),null);
    assert.equal(await p.locator('[aria-pressed=true]').count(),0);
    assert.ok(await p.isHidden('#resume'));
  };
  await p.goto(url);
  await pick(0); await p.click('main a'); await click('close-help');
  await click('toggle'); await click('cancel');
  assert.equal(await read(),null);
  assert.match(await p.innerText('#count'),/1 /);
  await p.reload(); await empty();
  await pick(0); await enable();
  const {start} = await read();
  await p.clock.fastForward(60000);
  await pick(2);
  const draft = {scope:'sample-A/coast-1',start,ids:[0,2]};
  assert.deepEqual(await read(),draft);
  for (const flag of ['canvas','capture']) {
    await p.goto(url+'?'+flag+'=1');
    assert.ok(await p.isHidden('#resume'));
    await pick(1); assert.ok(await p.isDisabled('#toggle'));
    await click('end'); assert.deepEqual(await read(),draft);
  }
  await p.goto(url);
  assert.ok(await p.isVisible('#resume'));
  assert.ok(await p.isDisabled('[data-id="0"]'));
  assert.equal(await p.locator('[aria-pressed=true]').count(),0);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click('restore'); await click('review');
  assert.match(await p.innerText('#ids'),/01 潮线、03 潮线/);
  await p.clock.fastForward(841000);
  await empty(); assert.equal(await p.textContent('#ids'),'');
  await pick(0); await pick(2); await enable(); await p.reload();
  await click('restore'); await click('review'); await click('send');
  assert.equal(await read(),null);
  await p.getByText('重试提交').waitFor(); await click('send');
  await p.getByText(/模拟回执 P-001.*01 潮线、03 潮线/).waitFor();
  await p.reload(); await empty();
  if (width===390) {
    await pick(1); await enable(); await click('toggle');
    assert.equal(await read(),null); assert.match(await p.innerText('#count'),/1 /);
    await enable(); await pick(1); await empty();
    await pick(1); await enable(); await p.reload(); await click('discard'); await empty();
    await pick(1); await enable();
    const valid = await read();
    for (const change of [{scope:'other'}, {ids:[1,1]}, {ids:[10]}, {start}, {start:valid.start+50000},null]) {
      await seed(change ? JSON.stringify({...valid,...change}) : '{');
      await p.reload(); await empty();
    }
    await pick(1); await enable(); await p.reload();
    await p.evaluate(()=>document.body.dataset.access='denied');
    await click('restore');
    assert.equal(await read(),null); assert.equal(await p.locator('#sheet').count(),0);
    await p.reload(); await pick(1); await enable(); await click('end');
    assert.equal(await read(),null);
    await p.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get(){throw new Error('blocked')}}));
    await p.reload(); await pick(1); await enable(); await pick(2);
    assert.ok(await p.isEnabled('#review'));
    assert.match(await p.innerText('#notice'),/无法确认/);
  }
  assert.deepEqual(errors,[]);
  await p.close();
  console.log('shortlist',width,'passed');
}

(async()=>{
  const browser = await launch();
  try { for (const width of [390,1440]) await test(browser,width); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
