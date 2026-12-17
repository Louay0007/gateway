import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
await p.goto('http://localhost:3100/', { waitUntil: 'networkidle' });
await p.evaluate(() => {
  const s = document.querySelector('#clients-heading').closest('section');
  window.scrollTo({ top: s.getBoundingClientRect().top + window.scrollY - 24, behavior: 'instant' });
});
await p.waitForTimeout(2200);
await p.screenshot({ path: '/tmp/shot/products-1440.png' });
console.log('done');
await b.close();
