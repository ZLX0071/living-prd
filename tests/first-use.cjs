// Pass the installed skill directory to exercise its packaged files. Never writes to it.
const {launch,viewport} = require('./engine.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');
const { once } = require('node:events');

async function run() {
  const skill = path.resolve(process.argv[2] || path.join(__dirname, '..'));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'living-prd-first-'));
  let browser, server;
  try {
    const cwd = execFileSync('python3', [path.join(skill,'scripts/init_living_prd.py'), '--name','测试 笔记','--type','Web'],
      {cwd:root,encoding:'utf8'}).trim();
    assert.equal(path.dirname(cwd),fs.realpathSync(root));
    const read = name => fs.readFileSync(path.join(cwd,name),'utf8');
    const manifest=JSON.parse(read('living-prd.json'));
    const mobile=manifest.pages.find(item=>item.id==='states');
    manifest.relations.push({id:'back',from:'states',to:'components',label:'返回组件'});
    manifest.product.revision={id:'v2',affected:['foundation']};
    mobile.device='mobile';
    mobile.viewport={width:390,height:844};
    fs.writeFileSync(path.join(cwd,'living-prd.json'),JSON.stringify(manifest));
    const npm = (...args) => execFileSync('npm',args,{cwd,stdio:'inherit'});
    npm('install','--ignore-scripts','--no-audit','--no-fund','--prefer-offline');
    npm('run','validate');
    server = spawn(process.execPath,['runtime/server/server.mjs'],{cwd,env:{...process.env,PORT:'0'}});
    const [data] = await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{ throw Error('server stopped'); })]);
    const base = data.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await launch();
    for (const width of [390,1440]) {
      const page = await browser.newPage(viewport(width));
      const errors = [];
      page.on('pageerror',error=>errors.push(error.message));
      page.setDefaultTimeout(10000);
      await page.route('**/*',route=>new URL(route.request().url()).origin===base ? route.continue() : route.abort());
      await page.goto(base);
      const open = async () => {
        await page.click('#open-example');
        await page.frameLocator('#prototype-stage iframe').locator('main').waitFor();
        assert.equal(await page.inputValue('#page-select'),'components');
      };
      await open();
      const marker = '样例修改 ' + width;
      const rule = 'F-sample-' + width;
      await page.click('#edit-button');
      await page.waitForSelector('#editor-content:enabled');
      await page.fill('#editor-content',await page.inputValue('#editor-content') + '\n\n' + '### ' + rule + ' ' + marker);
      const docFile = path.join(cwd,'reference/components-and-states.md');
      const draft = await page.inputValue('#editor-content');
      for (const addition of ['Agent 修改','再次改动']) {
        fs.appendFileSync(docFile,'\n'+addition);
        await page.click('#save-editor');
        await page.waitForSelector('#conflict');
        assert.equal(await page.inputValue('#disk-content'),fs.readFileSync(docFile,'utf8'));
        assert.equal(await page.inputValue('#editor-content'),draft);
        assert.ok(await page.isDisabled('#save-editor'));
        await page.click('#merge-base');
      }
      await page.fill('#editor-content',draft+'\nAgent 修改\n再次改动');
      await page.click('#save-editor');
      await page.getByText('已保存',{exact:true}).waitFor();
      await page.keyboard.press('Escape');
      assert.ok(read('reference/components-and-states.md').includes(marker));
      const file = 'annotations/components.json';
      const before = read(file);
      const position = {x:width===390 ? 80 : 460, y:80};
      await page.click('#annotate-button');
      await page.locator('.annotation-overlay')[width===390?'tap':'click']({position});
      await page.fill('#note-title','取消测试');
      // Escape and Cancel must both allow the author to keep typing.
      for (const cancel of [()=>page.keyboard.press('Escape'),()=>page.click('#note-cancel')]) {
        page.once('dialog',d=>d.dismiss());
        await cancel();
        assert.ok(await page.isVisible('#note-dialog'));
        assert.equal(await page.inputValue('#note-title'),'取消测试');
      }
      page.once('dialog',d=>d.accept());
      await page.click('#note-cancel');
      assert.ok(await page.isHidden('#note-dialog'));
      assert.equal(read(file),before);
      await page.locator('.annotation-overlay')[width===390?'tap':'click']({position});
      await page.fill('#note-title','    ');
      await page.click('#note-save');
      assert.ok(await page.isVisible('#note-dialog'));
      assert.equal(read(file),before);
      await page.selectOption('#note-rule',rule);
      await page.fill('#note-title',marker);
      await page.fill('#note-body','测试 | 说明\n下一行');
      await page.route('**/api/file',route=>route.fulfill({status:409,json:{error:'冲突测试'}}),{times:1});
      await page.click('#note-save');
      await page.getByText(/冲突测试/).waitFor();
      assert.equal(await page.inputValue('#note-title'),marker);
      assert.equal(read(file),before);
      await page.click('#note-save');
      await page.waitForSelector('#note-dialog',{state:'hidden'});
      const notes = JSON.parse(read(file)).annotations;
      assert.equal(notes.length,JSON.parse(before).annotations.length+1);
      assert.equal(notes.at(-1).title,marker);
      assert.equal(notes.at(-1).requirementId,rule);
      await page.reload();
      await open();
      assert.ok((await page.textContent('#split-markdown')).includes(marker));
      await page.click('#annotation-visibility-button');
      await page.locator('.bubble[title="'+marker+'"]').click();
      await page.locator('#annotation-list').getByText(marker,{exact:false}).first().waitFor();
      const respond = async (action,message) => {
        await page.locator('.feedback-button').last().click();
        await page.fill('#feedback-author','测试');
        await page.selectOption('#feedback-action',action);
        await page.fill('#feedback-message',message);
        await page.click('#feedback-save');
        await page.waitForSelector('#feedback-dialog',{state:'hidden'});
      };
      // A reviewer tries to close an outdated copy while another session replies.
      await page.locator('.feedback-button').last().click();
      await page.fill('#feedback-author','旧会话');
      await page.selectOption('#feedback-action','resolve');
      await page.fill('#feedback-message','过期结论');
      const newer = JSON.parse(read(file));
      newer.annotations.at(-1).feedback = [{author:'测试',message:'请核对 | 异常',action:'reply',at:new Date().toISOString()}];
      fs.writeFileSync(path.join(cwd,file),JSON.stringify(newer));
      await page.click('#feedback-save');
      await page.locator('#feedback-status').filter({hasText:'原标注已变化'}).waitFor();
      assert.equal(await page.inputValue('#feedback-message'),'过期结论');
      assert.equal(await page.isDisabled('#feedback-save'),true);
      assert.equal(read(file),JSON.stringify(newer));
      page.once('dialog',d=>d.dismiss());
      await page.click('#feedback-cancel');
      assert.ok(await page.isVisible('#feedback-dialog'));
      assert.equal(await page.inputValue('#feedback-message'),'过期结论');
      page.once('dialog',d=>d.accept());
      await page.click('#feedback-cancel');
      await page.locator('#review-state').filter({hasText:'反馈待处理'}).waitFor();
      await page.reload();
      await open();
      await page.click('[data-inspector=annotations]');
      await page.locator('.annotation-item').last().locator('.discussion').filter({hasText:'请核对'}).waitFor();
      await respond('resolve','首次处理');
      await respond('reopen','复查失败');
      await respond('resolve','最终确认');
      const finalNote = JSON.parse(read(file)).annotations.at(-1);
      assert.equal(finalNote.id,notes.at(-1).id);
      assert.equal(finalNote.status,'resolved');
      assert.equal(finalNote.feedback.length,4);
      const prototype = path.join(cwd,manifest.pages.find(p=>p.id==='components').file);
      fs.appendFileSync(prototype,'<p>会话更新'+width+'</p>');
      await page.frameLocator('#prototype-stage iframe').getByText('会话更新'+width).waitFor();
      await page.click('#export-button');
      // An Agent edits the file between the two export snapshots.
      const docPath = path.join(cwd,manifest.modules.find(m=>m.id==='foundation').prd);
      const originalDoc = fs.readFileSync(docPath,'utf8');
      let reviews = 0;
      await page.route('**/api/export-review?*',async route=>{
        if (++reviews === 2) fs.appendFileSync(docPath,'\n新修订');
        await route.continue();
      });
      await page.click('#export-download-button');
      await page.locator('#export-status').filter({hasText:'请刷新后重新导出'}).waitFor();
      fs.writeFileSync(docPath,originalDoc);

      const [download] = await Promise.all([page.waitForEvent('download'),page.click('#export-download-button')]);
      assert.equal(download.suggestedFilename(),'foundation-feishu-notion.md');
      const [response] = await Promise.all([page.waitForResponse(r=>r.url()===base+'/api/export'),page.click('#export-bundle-button')]);
      const {folder,markdown} = await response.json();
      assert.ok(response.ok());
      for (const source of [read(path.join(folder,markdown)),fs.readFileSync(await download.path(),'utf8')]) {
        assert.match(source,/版本 v2 · 待复核/);
        assert.ok(source.includes(marker));
        assert.match(source,/首次处理.*复查失败.*最终确认.*已解决/);
        assert.ok(source.includes('请核对 \\| 异常'));
        assert.ok(source.includes('测试 \\| 说明 下一行'));
      }
      for (const id of ['components','states']) {
        const image = fs.readFileSync(path.join(cwd,folder,id+'.png'));
        assert.equal(image.readUInt32BE(16),id==='states'?390:1440);
        assert.equal(image.readUInt32BE(20),id==='states'?844:900);
        assert.ok(read(path.join(folder,markdown)).includes('./'+id+'.png'));
      }
      await page.keyboard.press('Escape');
      await page.click('[data-view="canvas"]');
      const preview=page.frameLocator('.canvas-card[data-page="states"] iframe').locator('main');
      await preview.waitFor();
      assert.deepEqual(await preview.evaluate(()=>[innerWidth,innerHeight]),[390,844]);
      const rows=await page.locator('#canvas-relations text').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('y')));
      assert.equal(new Set(rows).size,2);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'edit, annotate, reload, Markdown and bundle passed');
    }
    npm('run','validate');
  } finally {
    await browser?.close();
    if (server && server.exitCode===null) server.kill();
    fs.rmSync(root,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1});
