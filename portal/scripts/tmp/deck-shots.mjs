import { chromium } from 'playwright';
import fs from 'node:fs';

const OUT = '/tmp/deck-shots';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:3100';

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1360, height: 850 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto(BASE + '/sign-in', { waitUntil: 'networkidle' });
await p.fill('#email', 'customer@example.test');
await p.fill('#password', 'local-dev-password-1');
await p.click('button[type="submit"]');
await p.waitForTimeout(5000);

// kill the Next.js dev indicator so it never lands in a capture
const hideDev = () => p.addStyleTag({ content: 'nextjs-portal,[data-nextjs-toast],[data-nextjs-dev-tools-button]{display:none!important}' });

for (const [name, path, sel] of [
  ['usage', '/dashboard/usage', null],
  ['keys', '/dashboard/keys', null],
  ['billing', '/dashboard/billing', null],
]) {
  await p.goto(BASE + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(2500);
  await hideDev().catch(() => {});
  await p.waitForTimeout(400);
  if (sel) {
    const el = await p.$(sel);
    if (el) { await el.screenshot({ path: `${OUT}/${name}.png` }); console.log(name, 'element'); continue; }
  }
  await p.screenshot({ path: `${OUT}/${name}.png` });
  console.log(name, 'viewport');
}
await b.close();
