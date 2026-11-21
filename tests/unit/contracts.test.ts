import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import Ajv2020 from 'ajv/dist/2020.js';
import fc from 'fast-check';
import { createBus, VALIDATORS, type BusEventName } from '../../packages/bus/src/index.ts';
import {
  allPages,
  createApi,
  isFinal,
  nextPhase,
  PHASES,
  problemCode,
  problemMessage,
} from '../../packages/api-client/src/index.ts';
import { caption, rows } from '../../remotes/leaderboard/src/model.ts';
import { parseRegistry } from '../../packages/platform/src/index.ts';

const root = join(import.meta.dirname, '..', '..');
const schema = JSON.parse(
  readFileSync(join(root, 'packages', 'bus', 'bus-events.schema.json'), 'utf8'),
) as Record<string, unknown>;
const ajv = new Ajv2020({ strict: false });
ajv.addSchema(schema);
const names = Object.keys(VALIDATORS) as BusEventName[];

describe('bus events: hand validators agree with the JSON Schema', () => {
  const samples: Record<BusEventName, unknown[]> = {
    'katajam:rating-cast': [
      { jamSlug: 'tiny-worlds-2027', submissionId: 'sub_1' },
      { jamSlug: 'x', submissionId: 'sub_1' },
      { jamSlug: 'tiny-worlds', submissionId: 'a b' },
      { jamSlug: 'tiny-worlds', submissionId: 'sub_1', extra: 1 },
      null,
      [],
    ],
    'katajam:submission-saved': [
      { jamSlug: 'tiny-worlds', submissionId: 'sub_1', version: 2 },
      { jamSlug: 'tiny-worlds', submissionId: 'sub_1', version: 0 },
      { jamSlug: 'tiny-worlds', submissionId: 'sub_1', version: 1.5 },
      { jamSlug: 'tiny-worlds', submissionId: 'sub_1' },
    ],
    'katajam:team-changed': [
      { jamSlug: 'tiny-worlds', teamId: 'team_1' },
      { jamSlug: 'tiny-worlds', teamId: null },
      { jamSlug: 'tiny-worlds', teamId: 3 },
    ],
  };
  for (const name of names) {
    it(name, () => {
      const check = ajv.getSchema(
        `https://katajam.example/schemas/bus-events.schema.json#/$defs/${name}`,
      );
      expect(check).toBeDefined();
      for (const s of samples[name])
        expect(VALIDATORS[name](s), JSON.stringify(s)).toBe(check?.(s) === true);
    });
  }
  it('agrees on random objects too (property)', () => {
    const check = ajv.getSchema(
      'https://katajam.example/schemas/bus-events.schema.json#/$defs/katajam:rating-cast',
    );
    fc.assert(
      fc.property(
        fc.record({
          jamSlug: fc.stringMatching(/^[a-z0-9-]{0,8}$/),
          submissionId: fc.stringMatching(/^[A-Za-z0-9_ -]{0,6}$/),
        }),
        (o) => VALIDATORS['katajam:rating-cast'](o) === (check?.(o) === true),
      ),
    );
  });
});

describe('bus behaviour', () => {
  it('delivers valid events, drops invalid ones and unsubscribes', () => {
    const target = new EventTarget();
    const invalid: string[] = [];
    const bus = createBus(target, (t) => invalid.push(t));
    const got: unknown[] = [];
    const off = bus.on('katajam:rating-cast', (d) => got.push(d));
    bus.emit('katajam:rating-cast', { jamSlug: 'tiny-worlds', submissionId: 's1' });
    target.dispatchEvent(new CustomEvent('katajam:rating-cast', { detail: { evil: true } }));
    off();
    bus.emit('katajam:rating-cast', { jamSlug: 'tiny-worlds', submissionId: 's2' });
    expect(got).toEqual([{ jamSlug: 'tiny-worlds', submissionId: 's1' }]);
    expect(invalid).toEqual(['katajam:rating-cast']);
    expect(() => bus.emit('katajam:team-changed', { jamSlug: 'X', teamId: null })).toThrow(
      /invalid/,
    );
    expect(() =>
      createBus().emit('katajam:team-changed', { jamSlug: 'ok-jam', teamId: null }),
    ).not.toThrow();
  });
});

describe('api client helpers', () => {
  it('formats problems', () => {
    expect(problemMessage({ title: 'Locked', detail: 'Too late' })).toBe('Locked: Too late');
    expect(problemMessage({ title: 'Same', detail: 'Same' })).toBe('Same');
    expect(problemMessage({ detail: 'Only detail' })).toBe('Only detail');
    expect(problemMessage(new Error('boom'))).toBe('boom');
    expect(problemMessage(42, 'fallback')).toBe('fallback');
    expect(problemMessage(null)).toBe('Something went wrong.');
    expect(problemCode({ code: 'team-full' })).toBe('team-full');
    expect(problemCode('x')).toBeNull();
  });
  it('knows the phase order (I1)', () => {
    expect(PHASES[0]).toBe('draft');
    expect(nextPhase('judging')).toBe('results');
    expect(nextPhase('archived')).toBeNull();
  });
  it('follows cursors and caps the number of pages', async () => {
    const pages: Record<string, { data: number[]; nextCursor: string | null }> = {
      start: { data: [1, 2], nextCursor: 'c2' },
      c2: { data: [3], nextCursor: null },
    };
    expect(await allPages(async (c) => pages[c ?? 'start']!)).toEqual([1, 2, 3]);
    expect(await allPages(async () => ({ data: [1], nextCursor: 'again' }), 3)).toEqual([1, 1, 1]);
  });
  it('adds the bearer token and an Idempotency-Key to mutations only', async () => {
    const seen: Request[] = [];
    const fetchMock = (async (input: Request) => {
      seen.push(input);
      return new Response(JSON.stringify({ data: [], nextCursor: null }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as unknown as typeof fetch;
    // Node has no page origin: an absolute API base (the browser uses '/api/v1').
    const api = createApi({ apiBase: 'http://127.0.0.1/api/v1', token: 'tok', fetch: fetchMock });
    await api.GET('/api/v1/jams', {});
    await api.POST('/api/v1/conflicts', { body: { submissionId: 's1' } });
    expect(seen[0]?.headers.get('authorization')).toBe('Bearer tok');
    expect(seen[0]?.headers.get('idempotency-key')).toBeNull();
    expect(seen[1]?.headers.get('idempotency-key')).toMatch(/^[0-9a-f]{32}$/);
    expect(new URL(seen[0]?.url ?? '', 'http://x').pathname).toBe('/api/v1/jams');
  });
});

describe('leaderboard presentation (shared by Svelte and React views)', () => {
  it('provisional boards hide scores and sort by ratings', () => {
    const board = {
      jamSlug: 'j',
      status: 'provisional' as const,
      entries: [
        { submissionId: 'a', teamId: 't1', teamName: 'Beta', ratingsCount: 2 },
        { submissionId: 'b', teamId: 't2', teamName: 'Alpha', ratingsCount: 5 },
        { submissionId: 'c', teamId: 't3', teamName: 'Aardvark', ratingsCount: 2 },
      ],
    };
    expect(rows(board).map((r) => r.team)).toEqual(['Alpha', 'Aardvark', 'Beta']);
    expect(rows(board)[0]?.score).toBe('Hidden until results');
    expect(caption(board)).toMatch(/Provisional/);
    expect(isFinal(board)).toBe(false);
  });
  it('final boards show rank and score, and mark unranked entries', () => {
    const board = {
      jamSlug: 'j',
      status: 'final' as const,
      publishedAt: '2027-03-26T00:00:00Z',
      entries: [
        {
          rank: 1,
          ranked: true,
          submissionId: 'a',
          teamId: 't',
          teamName: 'Gold',
          ratingsCount: 3,
          weightedVotes: 4,
          rawScore: 4.5,
          score: 4.2,
          criteria: {},
        },
        {
          rank: null,
          ranked: false,
          submissionId: 'b',
          teamId: 'u',
          teamName: 'Late',
          ratingsCount: 1,
          weightedVotes: 1,
          rawScore: null,
          score: null,
          criteria: {},
        },
      ],
    };
    expect(rows(board)).toEqual([
      { key: 'a', rank: '1', team: 'Gold', score: '4.20', ratings: 3 },
      { key: 'b', rank: '—', team: 'Late', score: 'Unranked', ratings: 1 },
    ]);
    expect(caption(board)).toContain('2027-03-26');
    expect(isFinal(board)).toBe(true);
  });
});

describe('remotes.json: parseRegistry agrees with schemas/remotes.v1.schema.json', () => {
  const schema = JSON.parse(
    readFileSync(join(root, 'schemas', 'remotes.v1.schema.json'), 'utf8'),
  ) as object;
  const check = ajv.compile(schema);
  const hash = `sha384-${'A'.repeat(64)}`;
  const v = (version: string, name = 'judging') => ({
    version,
    entry: `../remotes/${name}/${version}/mf-manifest.json`,
    integrity: hash,
  });
  const valid = {
    schema: 'remotes.v1',
    remotes: [
      {
        name: 'judging',
        ...v('1.1.0'),
        canary: { ...v('2.1.0'), percent: 20 },
        previous: [v('1.0.0')],
      },
      { name: 'jams', ...v('1.7.0', 'jams') },
    ],
  };
  const parses = (r: unknown) => {
    try {
      parseRegistry(r);
      return true;
    } catch {
      return false;
    }
  };
  it('both accept a valid registry', () => {
    expect(check(valid)).toBe(true);
    expect(parses(valid)).toBe(true);
  });
  it('both reject the same bad registries', () => {
    const bad = (patch: Record<string, unknown>) => ({
      schema: 'remotes.v1',
      remotes: [{ name: 'judging', ...v('1.1.0'), ...patch }],
    });
    for (const r of [
      bad({ entry: '//evil.test/mf-manifest.json' }),
      bad({ entry: '/\\evil.test/mf-manifest.json' }),
      bad({ entry: 'https://evil.test/mf-manifest.json' }),
      bad({ integrity: 'sha256-x' }),
      bad({ version: '1.1' }),
      bad({ name: 'evil' }),
      bad({ canary: { ...v('2.1.0'), percent: 120 } }),
      bad({ previous: [{ version: 'x', entry: 'a', integrity: 'b' }] }),
      { schema: 'remotes.v2', remotes: [] },
    ]) {
      expect(check(r), JSON.stringify(r)).toBe(false);
      expect(parses(r), JSON.stringify(r)).toBe(false);
    }
  });
});
