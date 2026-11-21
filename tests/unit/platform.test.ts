import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  canaryBucket,
  fnv1a,
  integrityOf,
  loadSession,
  myTeam,
  parseOverrides,
  parseRegistry,
  parseRoute,
  pickVersion,
  randomId,
  routePath,
  ROUTE_REMOTE,
  saveSession,
  sessionId,
  setMyTeam,
  type RegistryEntry,
} from '../../packages/platform/src/index.ts';

const I = (c: string) => `sha384-${c.repeat(64).slice(0, 64)}`;
const entry = (over: Partial<RegistryEntry> = {}): RegistryEntry => ({
  name: 'judging',
  version: '1.0.0',
  entry: '../remotes/judging/1.0.0/mf-manifest.json',
  integrity: I('a'),
  canary: {
    version: '2.0.0',
    entry: '../remotes/judging/2.0.0/mf-manifest.json',
    integrity: I('b'),
    percent: 20,
  },
  ...over,
});

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      m.set(k, v);
    },
    removeItem: (k: string) => {
      m.delete(k);
    },
  };
}

describe('hash routing (URL is the source of truth)', () => {
  it('parses every route and rejects the rest', () => {
    expect(parseRoute('')).toEqual({ name: 'jams', params: {} });
    expect(parseRoute('#/')).toEqual({ name: 'jams', params: {} });
    expect(parseRoute('#/jams/tiny-worlds')).toEqual({
      name: 'jam',
      params: { slug: 'tiny-worlds' },
    });
    for (const p of ['team', 'submission', 'judging', 'leaderboard'])
      expect(parseRoute(`#/jams/x-y/${p}/`)).toEqual({ name: p, params: { slug: 'x-y' } });
    expect(parseRoute('#/account').name).toBe('account');
    expect(parseRoute('#/platform').name).toBe('platform');
    expect(parseRoute('#/login').name).toBe('login');
    expect(parseRoute('#/jams/x/nope').name).toBe('not-found');
    expect(parseRoute('#/elsewhere/a/b/c').name).toBe('not-found');
  });
  it('round-trips paths', () => {
    for (const name of ['jam', 'team', 'submission', 'judging', 'leaderboard'] as const)
      expect(parseRoute(routePath(name, { slug: 'a-b' }))).toEqual({
        name,
        params: { slug: 'a-b' },
      });
    expect(routePath('jams')).toBe('#/');
    expect(routePath('not-found')).toBe('#/');
    expect(routePath('account')).toBe('#/account');
    expect(ROUTE_REMOTE.leaderboard).toBe('leaderboard');
  });
});

describe('registry (remotes.json)', () => {
  it('accepts a valid registry', () => {
    const r = parseRegistry({
      schema: 'remotes.v1',
      remotes: [
        entry(),
        { ...entry({ name: 'jams' }), canary: undefined, previous: [entry({ name: 'jams' })] },
      ],
    });
    expect(r.remotes).toHaveLength(2);
  });
  it('rejects bad shapes, unknown or duplicate remotes, absolute entries and bad canaries', () => {
    expect(() => parseRegistry(null)).toThrow(/schema/);
    expect(() =>
      parseRegistry({ schema: 'remotes.v1', remotes: [entry({ name: 'evil' as never })] }),
    ).toThrow(/unknown/);
    expect(() => parseRegistry({ schema: 'remotes.v1', remotes: [entry(), entry()] })).toThrow(
      /duplicate/,
    );
    expect(() =>
      parseRegistry({
        schema: 'remotes.v1',
        remotes: [entry({ entry: 'https://evil.example/mf-manifest.json' })],
      }),
    ).toThrow(/bad entry/);
    expect(() =>
      parseRegistry({ schema: 'remotes.v1', remotes: [entry({ integrity: 'sha256-x' })] }),
    ).toThrow(/bad entry/);
    expect(() =>
      parseRegistry({
        schema: 'remotes.v1',
        remotes: [entry({ canary: { ...entry().canary!, percent: 120 } })],
      }),
    ).toThrow(/canary/);
    expect(() =>
      parseRegistry({
        schema: 'remotes.v1',
        remotes: [entry({ previous: [{ version: 'x', entry: 'a', integrity: 'b' }] })],
      }),
    ).toThrow(/previous/);
  });
});

describe('canary and overrides (u048 role)', () => {
  it('fnv1a matches the reference value and buckets are stable', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(canaryBucket('s1', 'judging')).toBe(canaryBucket('s1', 'judging'));
  });
  it('a bucket is always within 0..99 and the canary share is close to its percent (property)', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        const b = canaryBucket(s, 'judging');
        return b >= 0 && b < 100;
      }),
    );
    let hits = 0;
    for (let i = 0; i < 5000; i++)
      if (pickVersion(entry(), `sid-${String(i)}`).version === '2.0.0') hits++;
    expect(hits / 5000).toBeGreaterThan(0.17);
    expect(hits / 5000).toBeLessThan(0.23);
  });
  it('an override wins; an unknown override is ignored', () => {
    expect(pickVersion(entry(), 'x', '2.0.0').version).toBe('2.0.0');
    expect(
      pickVersion(
        entry({ previous: [{ version: '0.9.0', entry: 'a/mf-manifest.json', integrity: I('c') }] }),
        'x',
        '0.9.0',
      ).version,
    ).toBe('0.9.0');
    const noCanary = entry({ canary: undefined });
    expect(pickVersion(noCanary, 'x', '9.9.9').version).toBe('1.0.0');
  });
  it('parses ?mfe= overrides, ignoring junk', () => {
    expect(parseOverrides('?mfe=judging@1.0.0,jams@1.4.0')).toEqual({
      judging: '1.0.0',
      jams: '1.4.0',
    });
    expect(parseOverrides('?mfe=evil@1.0.0,judging@x,teams')).toEqual({});
    expect(parseOverrides('')).toEqual({});
  });
});

describe('integrity and ids', () => {
  it('computes the SRI-style SHA-384 of bytes', async () => {
    expect(await integrityOf(new TextEncoder().encode('abc'))).toBe(
      'sha384-ywB1P0WjXou1oD1pmsZQBycsMqsO3tFjGotgWkP/W+2AhgcroefMI1i67KE0yCWn',
    );
    expect(await integrityOf(new TextEncoder().encode('abc').buffer)).toMatch(/^sha384-/);
  });
  it('random ids are 24 hex characters', () => {
    expect(randomId()).toMatch(/^[0-9a-f]{24}$/);
  });
});

describe('session storage helpers', () => {
  it('saves, loads and clears a session; rejects junk', () => {
    const s = memory();
    expect(loadSession(s)).toBeNull();
    saveSession({ token: 't', user: { id: 'u1', handle: 'ana', role: 'participant' } }, s);
    expect(loadSession(s)?.user.handle).toBe('ana');
    saveSession(null, s);
    expect(loadSession(s)).toBeNull();
    s.setItem('katajam-session', '{bad');
    expect(loadSession(s)).toBeNull();
    s.setItem('katajam-session', '{"token":1}');
    expect(loadSession(s)).toBeNull();
  });
  it('keeps one session id per tab and remembers my team per jam', () => {
    const s = memory();
    const a = sessionId(s);
    expect(sessionId(s)).toBe(a);
    setMyTeam('jam-a', 'team1', s);
    expect(myTeam('jam-a', s)).toBe('team1');
    setMyTeam('jam-a', null, s);
    expect(myTeam('jam-a', s)).toBeNull();
  });
  it('survives storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(loadSession(broken)).toBeNull();
    expect(() => saveSession(null, broken)).not.toThrow();
    expect(sessionId(broken)).toBe('no-storage');
    expect(myTeam('x', broken)).toBeNull();
    expect(() => setMyTeam('x', 'y', broken)).not.toThrow();
  });
});
