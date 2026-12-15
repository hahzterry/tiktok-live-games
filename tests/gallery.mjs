// Run against a static server at the root of the checkout, or pass a Pages URL.
import assert from 'node:assert/strict';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch();
const base = process.argv[2] || 'http://127.0.0.1:8901/';
const errors = [];
try {
  const context = await browser.newContext({viewport:{width:1366,height:900}});
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push([r.status(),r.url()]); });
  page.on('websocket', ws => errors.push(['unexpected socket',ws.url()]));
  await page.goto(base);
  const count = () => page.textContent('#count').then(Number);
  const filter = key => page.click(`#filters [data-key="${key}"]`);
  const close = () => page.click('.close');
  assert.equal(await count(),122);
  await page.click('#next');
  assert.equal(await page.textContent('#title'),'Pebbleton');
  await page.click('#help');
  await page.click('#connect');
  assert.match(await page.textContent('dialog'),/Start Pebbleton.cmd/);
  await close();
  await page.click('#setup');
  assert.equal(await page.locator('dialog a[href^="http://127.0.0.1:"]').count(),4);
  assert.equal(await page.locator('dialog a[href="http://127.0.0.1:8768/"]').count(),1);
  await close();
  await page.click('#previous');
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement.id),'query');
  await page.fill('#query','myas');
  assert.equal(await count(),2);
  await page.fill('#query','no such game');
  assert.ok(await page.isVisible('#empty'));
  await page.click('#reset');
  await filter('live');
  assert.equal(await count(),3);
  await page.selectOption('#sort','number');
  assert.equal(await page.locator('article').first().getAttribute('data-id'),'111');
  await page.click('[data-id="121"] .save');
  await page.reload();
  await page.click('#favorites');
  assert.equal(await count(),1);
  assert.equal(await page.textContent('article h3'),'Pebbleton');
  const panel = await context.newPage();
  await panel.goto(new URL('panel.html#121-pebbleton',base).href);
  await panel.waitForSelector('#btnFav[aria-pressed=true]');
  await page.click('.save');
  await panel.waitForSelector('#btnFav[aria-pressed=false]');
  assert.match(await panel.textContent('#familySel option[value=favorites]'),/\(0\)/);
  await panel.close();
  assert.equal(await count(),0);
  await page.click('#discover');
  let total = 0;
  for (const key of ['battle','sport','adventure','simulation','party']) {
    await filter(key);
    total += await count();
  }
  assert.equal(total,122);
  await filter('all');
  while (await page.isVisible('#more')) await page.click('#more');
  assert.equal(await page.locator('article').count(),122);
  await page.evaluate(() => Promise.all([...document.querySelectorAll('article img')].map(img => {
    img.loading = 'eager';
    return img.decode();
  })));
  console.log('PASS search, categories, sorting, favorites, setup and 122 covers');
  for (const id of [111,119,121,1,101]) {
    await page.click(`[data-id="${id}"] .cover`);
    await page.waitForSelector('form button:enabled');
    const frame = page.frames().find(f => f.url().includes('/games/'));
    assert.ok(frame);
    assert.equal(await frame.evaluate(() => Number(window.__tiklive.gameId.slice(0,3))),id);
    await page.fill('#message',id === 121 ? 'DUCK' : id === 119 ? 'mint' : 'FISH');
    await page.click('form button');
    for (const type of ['like','gift','share']) await page.click(`[data-event="${type}"]`);
    await frame.waitForFunction(() => ['comment','like','gift','share'].every(
      type => window.__tiklive.events.some(event => event.type === type)));
    assert.ok((await page.getAttribute('dialog .button[href^="panel"]','href')).includes('#'+String(id).padStart(3,'0')));
    await close();
    await page.waitForSelector('iframe',{state:'detached'});
  }
  console.log('PASS interactive demos for three local editions and two browser games');
  for (const width of [320,390,600,720,820,1024,1280,1920]) {
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth),'overflow at '+width);
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(new URL('?play=121',base).href);
  await page.waitForSelector('form button:enabled');
  assert.match(await page.textContent('#dialogTitle'),/Pebbleton/);
  assert.ok(await page.evaluate(() => {
    const el = document.querySelector('dialog');
    return el.scrollWidth <= el.clientWidth;
  }));
  await page.keyboard.press('Escape');
  await page.waitForSelector('iframe',{state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('PASS mobile, direct demo link, keyboard exit, no errors or live sockets');
} finally { await browser.close(); }
