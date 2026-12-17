import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await page.goto('https://zaino-ai.com/pricing', { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.screenshot({ path: '.live/live-top.png', clip: { x: 0, y: 0, width: 1440, height: 1000 } });
const m = await page.evaluate(() => {
  const h1 = document.querySelector('h1');
  const anchors = [...document.querySelectorAll('li')].filter(l => /DT|talk/i.test(l.textContent||'')).slice(0,3).map(l=>l.textContent.trim().replace(/\s+/g,' '));
  return { h1: h1?.textContent, anchorRow: anchors };
});
console.log(JSON.stringify(m, null, 1));
await browser.close();
