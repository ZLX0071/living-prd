// Use installed Playwright engines. Missing browsers must fail the requested run.
const playwright = require('playwright');
const name = process.env.TEST_BROWSER || 'chrome';
if (!['chrome','firefox','webkit'].includes(name)) throw Error('Unknown TEST_BROWSER: '+name);

async function launch() {
  const browser = name === 'chrome' ? await playwright.chromium.launch({channel:'chrome'})
    : await playwright[name].launch();
  console.log(name,browser.version());
  return browser;
}

function viewport(width,height=900) {
  const touch = width <= 430;
  return {viewport:{width,height},hasTouch:touch,...(touch && name !== 'firefox' ? {isMobile:true} : {})};
}
module.exports = {launch,viewport};
