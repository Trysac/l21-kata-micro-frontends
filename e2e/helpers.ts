import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const SEED_JAM = 'tiny-worlds-2027';

/** Calls the in-browser API (answered by the core's service worker) from the page itself. */
export async function api<T = unknown>(
  page: Page,
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<{ status: number; data: T }> {
  return page.evaluate(
    async ({ method, path, body, token }) => {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (token) headers.authorization = `Bearer ${token}`;
      if (method !== 'GET') headers['idempotency-key'] = crypto.randomUUID();
      const res = await fetch(`/api/v1${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, data: (text ? JSON.parse(text) : null) as never };
    },
    { method, path, body, token },
  );
}

export interface User {
  token: string;
  id: string;
  handle: string;
}

export async function token(
  page: Page,
  role: 'organizer' | 'participant' | 'judge',
  handle: string,
): Promise<User> {
  const r = await api<{ accessToken: string; user: { id: string; handle: string } }>(
    page,
    'POST',
    '/auth/demo-token',
    { role, handle },
  );
  expect(r.status).toBe(200);
  return { token: r.data.accessToken, id: r.data.user.id, handle: r.data.user.handle };
}

/** Waits until the app has started (core controlling the page, first view rendered). */
export async function ready(page: Page, path = ''): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 20_000 });
}

/** Signs in through the UI (the same form in the shell and the control). */
export async function signIn(
  page: Page,
  role: 'organizer' | 'participant' | 'judge',
  handle: string,
): Promise<void> {
  await page.goto('#/login');
  await page.getByLabel('Role').selectOption(role);
  await page.getByLabel('Handle').fill(handle);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(`${handle} (${role})`)).toBeVisible();
}

/** A fresh jam owned by `org`, advanced to `phase` through the API. */
export async function jamIn(
  page: Page,
  org: User,
  slug: string,
  phase: string,
  extra: Record<string, unknown> = {},
): Promise<void> {
  const created = await api(
    page,
    'POST',
    '/jams',
    {
      slug,
      title: `Jam ${slug}`,
      theme: 'Hidden lanterns',
      timeZone: 'America/Lima',
      maxTeamSize: 2,
      aiPolicy: 'disclosed',
      graceMinutes: 30,
      minRatings: 1,
      judgeWeight: 2,
      criteria: [
        { key: 'fun', name: 'Fun', weight: 2 },
        { key: 'theme', name: 'Theme', weight: 1 },
      ],
      schedule: {
        startsAt: '2027-04-01T09:00:00Z',
        submissionDeadline: '2027-04-03T21:00:00Z',
        judgingEndsAt: '2027-04-10T21:00:00Z',
      },
      ...extra,
    },
    org.token,
  );
  expect(created.status, JSON.stringify(created.data)).toBe(201);
  const order = ['draft', 'registration', 'running', 'submissions_closed', 'judging', 'results'];
  for (const to of order.slice(1, order.indexOf(phase) + 1)) await advance(page, org, slug, to);
}

export async function advance(page: Page, org: User, slug: string, to: string): Promise<void> {
  const r = await api(page, 'POST', `/jams/${slug}/phase-transitions`, { to }, org.token);
  expect(r.status, `${to}: ${JSON.stringify(r.data)}`).toBe(200);
}

/** axe with WCAG 2.1 A/AA tags (L21 §7): no serious or critical violation. */
export async function checkA11y(page: Page, state: string): Promise<void> {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${state}: ${v.id} (${String(v.nodes.length)})`)).toEqual([]);
}

let counter = 0;
/** A handle unique within the test run, valid for the spec pattern ^[a-z0-9][a-z0-9-]{2,31}$. */
export function handle(prefix: string): string {
  counter += 1;
  return `${prefix}-${String(Date.now() % 100000)}-${String(counter)}`.slice(0, 32);
}
