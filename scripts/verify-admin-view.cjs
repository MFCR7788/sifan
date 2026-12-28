const { chromium } = require('/Users/aplle/.npm/_npx/a1722018f28f9df2/node_modules/playwright-core');
const EXEC = '/Users/aplle/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ADMIN = '90aee957-0600-4fc0-8126-5ca69272f6fd';
(async () => {
  const b = await chromium.launch({ executablePath: EXEC, headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: 'userId', value: ADMIN, domain: 'localhost', path: '/' }]);
  const p = await ctx.newPage();
  await p.goto('http://localhost:8080/admin', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(5000);
  console.log('URL:', p.url());
  await p.screenshot({ path: '/tmp/rebrand/10-admin.png', clip: { x: 0, y: 0, width: 560, height: 520 } });
  // 官网沿革
  const p2 = await ctx.newPage();
  await p2.goto('http://localhost:8080/', { waitUntil: 'domcontentloaded' });
  await p2.waitForTimeout(2800);
  await p2.evaluate(() => { const h=[...document.querySelectorAll('h2')].find(x=>x.textContent&&x.textContent.includes('思美杋')); if(h) h.scrollIntoView({block:'start'}); });
  await p2.waitForTimeout(2200);
  await p2.screenshot({ path: '/tmp/rebrand/11-timeline.png' });
  await b.close();
  console.log('ok');
})();
