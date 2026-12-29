const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.BASE_URL || 'http://127.0.0.1:4735';
(async () => {
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROME, args: ['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
  const localOnly = (route) => new URL(route.request().url()).host === new URL(base).host ? route.continue() : route.abort();
  const actual = {};
  try {
    async function check(page, label) {
      const values = await page.evaluate(() => {
        function read(scope) {
          const el = document.querySelector(`[data-scope="${scope}"]`);
          const css = getComputedStyle(el);
          return {color: css.color, background: css.backgroundColor, name: css.animationName,
            duration: css.animationDuration, before: getComputedStyle(el, '::before').content,
            border: css.borderTopWidth};
        }
        return {amber: read('amber'), blue: read('blue'), outside: read('outside'),
          dynamic: read('dynamic'), global: read('global'), external: read('external')};
      });
      actual[label] = values;
    }
    const noJS = await browser.newContext({javaScriptEnabled: false, viewport: {width: 900, height: 700}});
    await noJS.route('**/*', localOnly);
    const before = await noJS.newPage();
    await before.goto(base, {waitUntil: 'load'});
    assert.equal(await before.locator('main').getAttribute('data-hydrated'), 'no');
    await check(before, 'server HTML without hydration');
    await noJS.close();
    const context = await browser.newContext({viewport: {width: 900, height: 700}});
    await context.route('**/*', localOnly);
    const page = await context.newPage();
    await page.goto(base, {waitUntil: 'load'});
    await page.locator('main[data-hydrated="yes"]').waitFor();
    await check(page, 'hydrated');
    // A marker on window persists on client navigation but not a document reload.
    await page.evaluate(() => { window.__gardenNavigationMarker = true; });
    await page.getByRole('link', {name: 'Other garden'}).click();
    await page.waitForURL('**/other');
    await page.locator('main[data-hydrated="yes"]').waitFor();
    assert.equal(await page.evaluate(() => window.__gardenNavigationMarker), true, 'SPA navigation');
    await check(page, 'after SPA navigation');
    await context.close();
    // The keys are generated names; equality/difference matters, not spelling.
    for (const row of Object.values(actual)) {
      const names = new Map();
      for (const cell of Object.values(row)) {
        if (cell.name !== 'none') {
          if (!names.has(cell.name)) names.set(cell.name, names.size + 1);
          cell.name = 'local:' + names.get(cell.name);
        }
      }
    }
    for (const phase of ['hydrated', 'after SPA navigation']) {
      assert.equal(actual[phase].dynamic.color, 'rgb(40, 70, 90)', phase);
      assert.equal(actual[phase].global.color, 'rgb(90, 77, 39)', phase);
      assert.equal(actual[phase].external.border, '3px', phase);
    }
    if (process.env.COMPARE_WITH) assert.deepEqual(actual, require(require('node:path').resolve(process.env.COMPARE_WITH)));
    console.log(JSON.stringify(actual, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
