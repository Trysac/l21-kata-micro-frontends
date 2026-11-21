import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const server = spawn(process.execPath, ['scripts/serve.ts', 'dist', '22109'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.type(), m.text().slice(0, 300)); });
page.on('pageerror', (e) => console.log('pageerror', e.message));
for (const base of ['http://127.0.0.1:22109/', 'http://127.0.0.1:22109/control/']) {
  await page.goto(base);
  await page.waitForTimeout(2500);
  console.log(base, '|', (await page.locator('main').innerText().catch(() => 'no main')).slice(0, 300).replace(/\n/g, ' / '));
  await page.goto(base + '#/jams/tiny-worlds-2027/leaderboard');
  await page.waitForTimeout(2000);
  console.log('leaderboard |', (await page.locator('main').innerText().catch(() => 'no main')).slice(0, 200).replace(/\n/g, ' / '));
}
await browser.close();
server.kill();
