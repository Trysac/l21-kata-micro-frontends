/**
 * Visual regression (L21 §7). One baseline per page, shared by both projects: the
 * micro-frontends and the control SPA must render the same pixels, so a remote that drifts from
 * the design system fails here. Pages with seeded, time-independent content only.
 *
 * Update the baselines with: pnpm exec playwright test e2e/visual.spec.ts --update-snapshots
 */
import { expect, test } from '@playwright/test';
import { ready, SEED_JAM } from './helpers';

const PAGES = [
  { name: 'jams', path: '#/', ready: 'Jams' },
  { name: 'jam', path: `#/jams/${SEED_JAM}`, ready: null },
  { name: 'sign-in', path: '#/login', ready: 'Sign in' },
  { name: 'not-found', path: '#/nowhere', ready: null },
  // Svelte custom element in the MFE, React in the control: the same pixels.
  { name: 'leaderboard', path: `#/jams/${SEED_JAM}/leaderboard`, ready: null },
] as const;

test.describe('visual @visual', () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  for (const p of PAGES)
    test(`${p.name} looks the same on both apps`, async ({ page }) => {
      await ready(page, p.path);
      if (p.ready)
        await expect(page.getByRole('heading', { level: 1, name: p.ready })).toBeVisible();
      await page.waitForLoadState('networkidle');
      // The frame differs on purpose (title, Platform link); the content must not.
      await expect(page.locator('main')).toHaveScreenshot(`${p.name}.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.001,
      });
    });
});
