/**
 * Platform behaviour of the micro-frontends shell (L21 §7, §8): isolation of a broken remote,
 * integrity check of the manifest, N-1 compatibility, deterministic canary, version override.
 * Runs on the `mfe` project only (the control SPA has no registry).
 */
import { expect, test, type Page } from '@playwright/test';
import { canaryBucket } from '../packages/platform/src/index.ts';
import { checkA11y, handle, ready, SEED_JAM, signIn } from './helpers';

interface Registry {
  remotes: {
    name: string;
    version: string;
    entry: string;
    integrity: string;
    canary?: { version: string; percent: number };
  }[];
}

async function patchRegistry(page: Page, patch: (r: Registry) => void): Promise<void> {
  await page.route('**/registry/remotes.json', async (route) => {
    const res = await route.fetch();
    const r = (await res.json()) as Registry;
    patch(r);
    await route.fulfill({ response: res, json: r });
  });
}

/** A session id whose canary bucket for `remote` is below (or not below) `percent`. */
function sid(remote: string, percent: number, inside: boolean): string {
  for (let i = 0; i < 10_000; i++) {
    const id = `test-${String(i)}`;
    if (canaryBucket(id, remote) < percent === inside) return id;
  }
  throw new Error('no session id found');
}

async function withSid(page: Page, id: string): Promise<void> {
  await page.addInitScript((value) => {
    sessionStorage.setItem('katajam-sid', value);
  }, id);
}

test('a remote with a broken entry shows an accessible fallback; the rest works', async ({
  page,
}) => {
  await patchRegistry(page, (r) => {
    const j = r.remotes.find((x) => x.name === 'judging');
    if (j) {
      j.entry = '../remotes/judging/9.9.9/mf-manifest.json';
      delete j.canary;
    }
  });
  await ready(page);
  await page.goto(`#/jams/${SEED_JAM}/judging`);
  await expect(
    page.getByRole('heading', { name: 'This part of the app is unavailable' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await checkA11y(page, 'fallback');
  await page.getByRole('link', { name: 'Go to the jams' }).click();
  await expect(page.getByRole('heading', { name: 'Jams' })).toBeVisible();
  await page.goto(`#/jams/${SEED_JAM}/leaderboard`);
  await expect(page.getByRole('table')).toBeVisible();
});

test('a manifest that does not match its SHA-384 is never registered', async ({ page }) => {
  await page.route('**/remotes/leaderboard/**/mf-manifest.json', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: `${await res.text()} ` });
  });
  await ready(page);
  await page.goto(`#/jams/${SEED_JAM}/leaderboard`);
  await expect(
    page.getByRole('heading', { name: 'This part of the app is unavailable' }),
  ).toBeVisible();
  await page.goto('#/platform');
  await expect(page.getByText('integrity-mismatch')).toBeVisible();
});

test('the current shell runs the previous version of a remote (N-1)', async ({ page }) => {
  await ready(page, '?mfe=judging@1.0.0');
  await signIn(page, 'judge', handle('judge'));
  await page.goto(`?mfe=judging@1.0.0#/jams/${SEED_JAM}/judging`);
  const view = page.locator('[data-judging-ui]');
  await expect(view).toHaveAttribute('data-judging-ui', 'select');
  await expect(view).toHaveAttribute('data-remote-version', '1.0.0');
  const item = page.getByRole('list', { name: 'Submissions' }).getByRole('listitem').first();
  const title = (await item.getByRole('heading').innerText()).trim();
  await item.getByRole('button', { name: `Rate ${title}` }).click();
  await item.getByLabel(/^Fun/).selectOption('5');
  await item.getByRole('button', { name: 'Save rating' }).click();
  await expect(item.getByText(`Rating saved for ${title}.`)).toBeVisible();
});

test('the canary goes to the sessions of its bucket, and only to them', async ({ browser }) => {
  for (const [inside, ui] of [
    [true, 'stars'],
    [false, 'select'],
  ] as const) {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:22102/' });
    const page = await ctx.newPage();
    await withSid(page, sid('judging', 20, inside));
    await ready(page);
    await page.goto(`#/jams/${SEED_JAM}/judging`);
    await expect(page.locator('[data-judging-ui]')).toHaveAttribute('data-judging-ui', ui);
    await ctx.close();
  }
});

test('the platform page overrides a version for this tab', async ({ page }) => {
  await withSid(page, sid('judging', 20, false));
  await ready(page);
  await page.goto('#/platform');
  await expect(page.getByRole('heading', { name: 'Platform' })).toBeVisible();
  // The canary of the published registry, whatever its number (CS1 bumped it).
  const canary = await page.evaluate(async () => {
    const r = (await (await fetch('/registry/remotes.json')).json()) as {
      remotes: { name: string; canary?: { version: string } }[];
    };
    return r.remotes.find((e) => e.name === 'judging')?.canary?.version ?? '';
  });
  await page.getByLabel('Version of mfe-judging').selectOption(canary);
  await page.getByRole('button', { name: 'Reload with these versions' }).click();
  await page.goto(`#/jams/${SEED_JAM}/judging`);
  await expect(page.locator('[data-judging-ui]')).toHaveAttribute('data-remote-version', canary);
  await checkA11y(page, `judging ${canary}`);
});

test('an invalid bus event is dropped, never delivered', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'warning') warnings.push(m.text());
  });
  await ready(page);
  await page.goto(`#/jams/${SEED_JAM}/leaderboard`);
  await expect(page.getByRole('table')).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent('katajam:rating-cast', { detail: { jamSlug: 'x', evil: true } }),
    );
  });
  await expect
    .poll(() => warnings.some((w) => w.includes('dropped an invalid katajam:rating-cast')))
    .toBe(true);
});

test('the phone layout has no horizontal scroll @mobile', async ({ page }) => {
  await ready(page);
  for (const path of ['', `#/jams/${SEED_JAM}`, `#/jams/${SEED_JAM}/leaderboard`, '#/platform']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
