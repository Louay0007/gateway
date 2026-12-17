import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:3100';
const EMAIL = process.env.EMAIL ?? 'customer@example.test';
const PASSWORD = process.env.PASSWORD ?? 'local-dev-password-1';
const OUT = process.env.OUT ?? '/tmp/shots';
const TAG = process.env.TAG ?? 'before';
const PATH = process.env.PATHNAME ?? '/dashboard/settings';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(`${BASE}/sign-in`, { waitUntil: 'domcontentloaded' });
await page.fill('input[type="email"]', EMAIL);
await page.fill('input[type="password"]', PASSWORD);
await page.click('button[type="submit"]');
await page.waitForURL(/\/(chat|dashboard)/, { timeout: 40000 });

for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
  await page.setViewportSize({ width, height });
  await page.goto(`${BASE}${PATH}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${TAG}-${name}-light.png`, fullPage: true });
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${TAG}-${name}-dark.png`, fullPage: true });
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
}

console.log('URL', page.url());
console.log('rel', await page.evaluate(() => document.documentElement.className));
for (const e of errors.slice(0, 12)) console.log('CONSOLE', e);
await browser.close();
