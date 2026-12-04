import { chromium } from '@playwright/test';
const [base, out, ...specs] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' });
for (const spec of specs) {
  const [name, path, device, mode] = spec.split('|');
  const mob = device === 'mob';
  const p = await b.newPage({ viewport: mob ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: mob ? 2 : 1 });
  await p.goto(base + path, { waitUntil: 'networkidle' });
  if (mode === 'full') { await p.mouse.wheel(0, 20000); await p.waitForTimeout(600); await p.evaluate(() => window.scrollTo(0, 0)); }
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: mode === 'full' });
  await p.close();
}
await b.close();
