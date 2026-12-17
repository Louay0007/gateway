import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1360, height: 850 } });
const p = await ctx.newPage();
await p.goto('http://localhost:3100/sign-in', { waitUntil: 'networkidle' });
await p.fill('#email', 'customer@example.test');
await p.fill('#password', 'local-dev-password-1');
await p.click('button[type="submit"]');
await p.waitForTimeout(5000);
const out = await p.evaluate(async () => {
  const now = new Date();
  const from = new Date(now.getTime() - 30 * 86400000);
  const r = await fetch(`/api/usage/summary?bucket=day&from=${from.toISOString()}&to=${now.toISOString()}`);
  const j = await r.json();
  return {
    totals: j.totals,
    nonzero: j.points.filter(x => x.requests > 0).length,
    last5: j.points.slice(-5).map(x => [x.bucket.slice(0,10), x.requests, x.blendedTokens]),
  };
});
console.log(JSON.stringify(out));
await b.close();
