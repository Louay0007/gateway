import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome' }).catch(async () => chromium.launch());
const p = await b.newPage({ viewport: { width: 1280, height: 1500 } });
await p.goto('http://localhost:3116/download', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/download-page.png' });
await b.close();
console.log('ok');
