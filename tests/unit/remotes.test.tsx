// @vitest-environment happy-dom
/**
 * Each React remote mounted alone (L21 §7): `mount(el, ctx)` with a simulated context and a fake
 * API, no shell, no federation. Checks the contract (returns an unmount that empties the slot),
 * the first render and the bus events a remote emits.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createBus, type BusEvents } from '../../packages/bus/src/index.ts';
import type { Mount, MountContext } from '../../packages/platform/src/index.ts';
import { mount as jamsMount } from '../../remotes/jams/src/mount.tsx';
import { mount as teamsMount } from '../../remotes/teams/src/mount.tsx';
import { mount as submissionsMount } from '../../remotes/submissions/src/mount.tsx';
import { mount as judgingMount } from '../../remotes/judging/src/mount.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const JAM = {
  id: 'jam_1',
  slug: 'tiny-worlds-2027',
  title: 'Tiny Worlds Jam 2027',
  ownerId: 'org_1',
  phase: 'judging',
  theme: 'Small but alive',
  timeZone: 'Europe/Madrid',
  maxTeamSize: 4,
  aiPolicy: 'disclosed',
  graceMinutes: 30,
  minRatings: 3,
  judgeWeight: 2,
  criteria: [
    { key: 'fun', name: 'Fun', weight: 3 },
    { key: 'theme', name: 'Theme fit', weight: 2 },
  ],
  schedule: {
    startsAt: '2027-03-09T00:00:00Z',
    submissionDeadline: '2027-03-12T00:00:00Z',
    judgingEndsAt: '2027-03-25T00:00:00Z',
  },
  createdAt: '2027-03-01T12:00:00Z',
};
const SUB = {
  id: 'sub_1',
  jamSlug: JAM.slug,
  teamId: 'team_1',
  teamName: 'Pixel Herons',
  title: 'Heron Run',
  description: '',
  buildUrl: 'https://example.test/b',
  sourceUrl: 'https://example.test/s',
  aiDeclaration: { used: true, tools: ['Claude'] },
  version: 1,
  late: false,
  status: 'open',
  coverSvg: null,
  createdAt: '2027-03-10T00:00:00Z',
  updatedAt: '2027-03-10T00:00:00Z',
};

type Route = (method: string, path: string, body: unknown) => { status: number; body?: unknown };
let route: Route;
const calls: { method: string; path: string; body: unknown }[] = [];

beforeEach(() => {
  calls.length = 0;
  sessionStorage.clear();
  vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const path = new URL(req.url).pathname + new URL(req.url).search;
    const text = req.method === 'GET' ? '' : await req.text();
    const body: unknown = text ? JSON.parse(text) : undefined;
    calls.push({ method: req.method, path, body });
    const r = route(req.method, path, body);
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), {
      status: r.status,
      headers: {
        'content-type': r.status >= 400 ? 'application/problem+json' : 'application/json',
      },
    });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function ctx(
  over: Partial<MountContext> = {},
): MountContext & { events: { type: string; detail: unknown }[] } {
  const target = new EventTarget();
  const events: { type: string; detail: unknown }[] = [];
  for (const t of [
    'katajam:rating-cast',
    'katajam:submission-saved',
    'katajam:team-changed',
  ] as const)
    target.addEventListener(t, (e) =>
      events.push({ type: t, detail: (e as CustomEvent<BusEvents[typeof t]>).detail }),
    );
  return {
    apiBase: '/api/v1',
    session: { token: 'tok', user: { id: 'u1', handle: 'ana', role: 'judge' } },
    params: { slug: JAM.slug },
    navigate: vi.fn(),
    bus: createBus(target),
    lang: 'en',
    events,
    ...over,
  };
}

async function render(
  mount: Mount,
  c: MountContext,
): Promise<{ el: HTMLElement; unmount: () => void }> {
  const el = document.createElement('div');
  document.body.append(el);
  let unmount: () => void = () => undefined;
  await act(async () => {
    unmount = mount(el, c);
    await new Promise((r) => setTimeout(r, 20));
  });
  return { el, unmount };
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
}

describe('mfe-jams', () => {
  it('lists jams and unmounts cleanly', async () => {
    route = () => ({ status: 200, body: { data: [JAM], nextCursor: null } });
    const { el, unmount } = await render(jamsMount, ctx({ params: {} }));
    await settle();
    expect(el.textContent).toContain('Tiny Worlds Jam 2027');
    expect(el.querySelector('ul a')?.getAttribute('href')).toBe('#/jams/tiny-worlds-2027');
    act(() => {
      unmount();
    });
    expect(el.childElementCount).toBe(0);
  });
  it('shows a jam with its criteria and an error for an unknown jam', async () => {
    route = (_m, path) =>
      path.includes('nope')
        ? { status: 404, body: { title: 'Not found', status: 404, code: 'not-found' } }
        : { status: 200, body: JAM };
    const ok = await render(jamsMount, ctx());
    await settle();
    expect(ok.el.textContent).toContain('Fun ×3, Theme fit ×2');
    const bad = await render(jamsMount, ctx({ params: { slug: 'nope' } }));
    await settle();
    expect(bad.el.querySelector('[role=alert]')?.textContent).toContain('Not found');
  });
});

describe('mfe-teams', () => {
  it('asks non-participants to sign in as participants', async () => {
    route = () => ({ status: 200, body: {} });
    const { el } = await render(teamsMount, ctx());
    expect(el.textContent).toContain('Sign in as a participant');
  });
  it('creates a team, remembers it and emits katajam:team-changed', async () => {
    route = (m) =>
      m === 'POST'
        ? {
            status: 201,
            body: {
              id: 'team_9',
              jamSlug: JAM.slug,
              name: 'Moths',
              captainId: 'u1',
              members: [],
              createdAt: JAM.createdAt,
            },
          }
        : {
            status: 200,
            body: {
              id: 'team_9',
              jamSlug: JAM.slug,
              name: 'Moths',
              captainId: 'u1',
              members: [{ participantId: 'u1', handle: 'ana', joinedAt: JAM.createdAt }],
              createdAt: JAM.createdAt,
            },
          };
    const c = ctx({
      session: { token: 'tok', user: { id: 'u1', handle: 'ana', role: 'participant' } },
    });
    const { el } = await render(teamsMount, c);
    const input = el.querySelector('input') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, 'Moths');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (el.querySelector('form') as HTMLFormElement).requestSubmit();
      await new Promise((r) => setTimeout(r, 30));
    });
    await settle();
    expect(sessionStorage.getItem(`katajam-team:u1:${JAM.slug}`)).toBe('team_9');
    expect(c.events).toEqual([
      { type: 'katajam:team-changed', detail: { jamSlug: JAM.slug, teamId: 'team_9' } },
    ]);
    expect(el.textContent).toContain('(captain)');
  });
});

describe('mfe-submissions', () => {
  it('asks for a team first', async () => {
    route = () => ({ status: 200, body: {} });
    const { el } = await render(
      submissionsMount,
      ctx({ session: { token: 't', user: { id: 'u1', handle: 'a', role: 'participant' } } }),
    );
    expect(el.textContent).toContain('Join a team first');
  });
  it('loads the team submission across pages', async () => {
    sessionStorage.setItem(`katajam-team:u1:${JAM.slug}`, 'team_1');
    route = (_m, path) => {
      if (path.includes('/submissions'))
        return path.includes('cursor=p2')
          ? { status: 200, body: { data: [SUB], nextCursor: null } }
          : { status: 200, body: { data: [], nextCursor: 'p2' } };
      return { status: 200, body: JAM };
    };
    const { el } = await render(
      submissionsMount,
      ctx({ session: { token: 't', user: { id: 'u1', handle: 'a', role: 'participant' } } }),
    );
    await settle();
    await settle();
    expect(el.textContent).toContain('Version 1');
    expect((el.querySelector('input') as HTMLInputElement).value).toBe('Heron Run');
  });
});

describe('mfe-judging', () => {
  it('lists submissions, rates one and emits katajam:rating-cast', async () => {
    route = (m, path) => {
      if (path.endsWith('/ratings/me') && m === 'GET')
        return { status: 404, body: { title: 'Not found', status: 404 } };
      if (path.endsWith('/ratings/me') && m === 'PUT') return { status: 201, body: {} };
      if (path.includes('/submissions'))
        return { status: 200, body: { data: [SUB], nextCursor: null } };
      return { status: 200, body: JAM };
    };
    const c = ctx();
    const { el } = await render(judgingMount, c);
    await settle();
    expect(el.querySelector('[data-judging-ui]')).not.toBeNull();
    const rate = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('Rate Heron Run'),
    ) as HTMLButtonElement;
    await act(async () => {
      rate.click();
      await new Promise((r) => setTimeout(r, 30));
    });
    const save = [...el.querySelectorAll('button')].find(
      (b) => b.textContent === 'Save rating',
    ) as HTMLButtonElement;
    await act(async () => {
      save.click();
      await new Promise((r) => setTimeout(r, 30));
    });
    await settle();
    const put = calls.find((x) => x.method === 'PUT');
    expect(put?.body).toEqual({ scores: { fun: 3, theme: 3 } });
    expect(c.events).toEqual([
      { type: 'katajam:rating-cast', detail: { jamSlug: JAM.slug, submissionId: 'sub_1' } },
    ]);
    expect(el.textContent).toContain('Rating saved for Heron Run.');
  });
});
