/**
 * Web vitals on an emulated phone (L21 §9): LCP and INP with 4× CPU slowdown and the DevTools
 * "Fast 3G" network (562.5 ms RTT, 1.44 Mb/s down, 675 kb/s up), measured with web-vitals (the
 * role of u137-web-vitals-reporter), the MFE against the control SPA, median of N cold runs.
 *
 *   node scripts/eval.ts [--runs 5]
 *
 * Two journeys per app, each in a fresh browser context (empty HTTP cache, no service worker):
 *   - home:   open the jam list; INP = open the seeded jam from the list;
 *   - home-repeat: the same, for a returning visitor (service worker and HTTP cache warm);
 *   - voting: a judge who signed in earlier reopens the judging page with a cold HTTP cache;
 *             INP = open the rating form of the first submission.
 * Budgets: LCP < 2000 ms, INP < 200 ms. Writes evidence/web-vitals.json and .cache/eval.json.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, devices, type Page } from '@playwright/test';

const PORT = 22103;
const ORIGIN = `http://127.0.0.1:${String(PORT)}`;
const RUNS = Number(process.argv[process.argv.indexOf('--runs') + 1]) || 5;
const NETWORK = {
  name: 'DevTools Fast 3G',
  latency: 562.5,
  downloadThroughput: (1.44 * 1024 * 1024) / 8,
  uploadThroughput: (675 * 1024) / 8,
};
const CPU = 4;
const BUDGET = { lcp: 2000, inp: 200 };
const SEED_JAM = 'tiny-worlds-2027';
const APPS = [
  { name: 'mfe', base: '/' },
  { name: 'control', base: '/control/' },
] as const;

// A fixed session id whose canary bucket for judging is 45 (stable): measurements never mix the
// 20 % canary into the stable figures (code review CR-9).
const PIN_STABLE = `try { if (!sessionStorage.getItem('katajam-sid')) sessionStorage.setItem('katajam-sid', 'measure-stable-1'); } catch {}`;
const WEB_VITALS = readFileSync('node_modules/web-vitals/dist/web-vitals.iife.js', 'utf8');
// Collects the vitals in window.__vitals. Event timing with a 16 ms threshold backs up web-vitals,
// which reports INP only for interactions of 40 ms or more.
const PROBE = `${WEB_VITALS}
window.__vitals = { lcp: null, inp: null, maxEvent: 0 };
webVitals.onLCP((m) => { window.__vitals.lcp = m.value; }, { reportAllChanges: true });
webVitals.onINP((m) => { window.__vitals.inp = m.value; }, { reportAllChanges: true });
new PerformanceObserver((l) => {
  for (const e of l.getEntries()) if (e.interactionId) window.__vitals.maxEvent = Math.max(window.__vitals.maxEvent, e.duration);
}).observe({ type: 'event', durationThreshold: 16, buffered: true });`;

interface Sample {
  lcp: number;
  inp: number;
}

async function throttle(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...NETWORK });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
}

async function vitals(page: Page): Promise<Sample> {
  // Lets LCP settle, then reads it; INP is read after the interaction.
  return page.evaluate(() => {
    const v = (
      window as unknown as {
        __vitals: { lcp: number | null; inp: number | null; maxEvent: number };
      }
    ).__vitals;
    return { lcp: v.lcp ?? NaN, inp: v.inp ?? v.maxEvent };
  });
}

async function signInJudge(page: Page, base: string): Promise<void> {
  await page.goto(`${ORIGIN}${base}#/login`);
  await page.getByLabel('Role').selectOption('judge');
  await page.getByLabel('Handle').fill(`eval-judge-${String(Date.now())}`);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByText('(judge)').waitFor();
}

type Journey = 'home' | 'home-repeat' | 'voting';

async function run(app: (typeof APPS)[number], journey: Journey): Promise<Sample> {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ ...devices['Pixel 7'] });
    await context.addInitScript(PIN_STABLE);
    await context.addInitScript(PROBE);
    let page = await context.newPage();
    if (journey === 'home-repeat') {
      // A returning visitor: the service worker is installed and the HTTP cache is warm.
      await page.goto(`${ORIGIN}${app.base}#/`);
      await page
        .getByRole('link', { name: /Tiny Worlds/ })
        .first()
        .waitFor({ timeout: 60_000 });
      await page.close();
      page = await context.newPage();
    }
    if (journey === 'voting') {
      await signInJudge(page, app.base);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.clearBrowserCache');
    }
    await throttle(page);
    if (journey !== 'voting') {
      await page.goto(`${ORIGIN}${app.base}#/`);
      const link = page.getByRole('link', { name: /Tiny Worlds/ }).first();
      await link.waitFor({ timeout: 60_000 });
      await page.waitForTimeout(1500);
      const { lcp } = await vitals(page);
      await link.click();
      await page
        .getByRole('heading', { level: 1, name: /Tiny Worlds/ })
        .waitFor({ timeout: 60_000 });
      await page.waitForTimeout(1000);
      return { lcp, inp: (await vitals(page)).inp };
    }
    await page.goto(`${ORIGIN}${app.base}#/jams/${SEED_JAM}/judging`);
    await page.reload();
    const first = page.getByRole('list', { name: 'Submissions' }).getByRole('listitem').first();
    const rate = first.getByRole('button', { name: /^Rate / });
    await rate.waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    const { lcp } = await vitals(page);
    await rate.click();
    await first.getByRole('button', { name: 'Save rating' }).waitFor({ timeout: 30_000 });
    await page.waitForTimeout(1000);
    return { lcp, inp: (await vitals(page)).inp };
  } finally {
    await browser.close();
  }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  const at = (i: number) => s[i] ?? NaN;
  return s.length % 2 ? at(m) : (at(m - 1) + at(m)) / 2;
};

const server = spawn(process.execPath, ['scripts/serve.ts', 'dist', String(PORT)], {
  stdio: 'ignore',
});
const results: {
  app: string;
  journey: string;
  lcp: number;
  inp: number;
  samples: Sample[];
  pass: boolean;
}[] = [];
try {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${ORIGIN}/`)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  for (const app of APPS)
    for (const journey of ['home', 'home-repeat', 'voting'] as const) {
      const samples: Sample[] = [];
      for (let i = 0; i < RUNS; i++) samples.push(await run(app, journey));
      const lcp = Math.round(median(samples.map((s) => s.lcp)));
      const inp = Math.round(median(samples.map((s) => s.inp)));
      const pass = lcp < BUDGET.lcp && inp < BUDGET.inp;
      results.push({ app: app.name, journey, lcp, inp, samples, pass });
      console.log(
        `${pass ? '✓' : '✗'} ${app.name} ${journey}: LCP ${String(lcp)} ms, INP ${String(inp)} ms (median of ${String(RUNS)})`,
      );
    }
} finally {
  server.kill();
}

mkdirSync('evidence', { recursive: true });
mkdirSync('.cache', { recursive: true });
writeFileSync(
  'evidence/web-vitals.json',
  JSON.stringify(
    {
      schema: 'l21-web-vitals.v1',
      profile: { device: 'Pixel 7', cpuSlowdown: CPU, network: NETWORK, runs: RUNS },
      budget: BUDGET,
      results,
    },
    null,
    2,
  ) + '\n',
);
const failed = results.filter((r) => !r.pass).length;
writeFileSync('.cache/eval.json', JSON.stringify({ total: results.length, failed }) + '\n');
process.exit(failed ? 1 : 0);
