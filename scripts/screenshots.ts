/**
 * README and release screenshots from the built dist/ (docs/img/): the Platform page (versions,
 * canary bucket, integrity), the judging page of both judging UIs (canary 2.x stars, 1.x
 * select, pinned with ?mfe=), and the control SPA.
 *
 *   node scripts/screenshots.ts
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PORT = 22106;
const ORIGIN = `http://127.0.0.1:${String(PORT)}`;
const SEED = 'tiny-worlds-2027';
const server = spawn(process.execPath, ['scripts/serve.ts', 'dist', String(PORT)], {
  stdio: 'ignore',
});
mkdirSync('docs/img', { recursive: true });
try {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${ORIGIN}/`)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  const browser = await chromium.launch();
  const shots: [string, string, string][] = [
    ['platform', `${ORIGIN}/#/platform`, 'Platform'],
    ['judging', `${ORIGIN}/?mfe=judging@2.1.0#/jams/${SEED}/judging`, 'Judging'],
    ['judging-v1', `${ORIGIN}/?mfe=judging@1.0.0#/jams/${SEED}/judging`, 'Judging'],
    ['control', `${ORIGIN}/control/#/jams/${SEED}`, 'Tiny Worlds'],
  ];
  for (const [name, url, heading] of shots) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
    if (name.startsWith('judging')) {
      await page.goto(`${ORIGIN}/#/login`);
      await page.getByLabel('Role').selectOption('judge');
      await page.getByLabel('Handle').fill(`shot-${name}`);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.getByText('(judge)').waitFor();
    }
    await page.goto(url);
    await page.getByRole('heading', { level: 1, name: heading }).waitFor();
    if (name.startsWith('judging')) {
      const first = page.getByRole('list', { name: 'Submissions' }).getByRole('listitem').first();
      await first.getByRole('button', { name: /^Rate / }).click();
      await first.getByRole('button', { name: 'Save rating' }).waitFor();
    }
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `docs/img/${name}.png` });
    await page.close();
    console.log(`docs/img/${name}.png`);
  }
  await browser.close();
} finally {
  server.kill();
}
