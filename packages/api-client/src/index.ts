/**
 * Typed client of the KataJam OpenAPI (generated with openapi-typescript 7, calls with
 * openapi-fetch). Adds the bearer token and an Idempotency-Key on every mutation (I10), and turns
 * `problem+json` errors into readable messages (client side of u053).
 */
import createClient, { type Middleware } from 'openapi-fetch';
import type { components, paths } from './schema';

export type Schemas = components['schemas'];
export type Jam = Schemas['jam.schema'];
export type Team = Schemas['team.schema'];
export type Submission = Schemas['submission.schema'];
export type Rating = Schemas['rating.schema'];
export type Provisional = Schemas['Provisional'];
export type Final = Schemas['Final'];
export type Leaderboard = Provisional | Final;
export type Problem = Schemas['problem.schema'];

export interface ClientOptions {
  apiBase: string;
  token?: string | null | undefined;
  /** Injected for tests; defaults to globalThis.fetch. */
  fetch?: typeof fetch;
}

function idempotencyKey(): string {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function createApi(opts: ClientOptions) {
  // openapi-fetch joins baseUrl with the spec paths, which already start with /api/v1.
  const baseUrl = opts.apiBase.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
  const base = opts.fetch ?? ((r: Request) => globalThis.fetch(r));
  // A rejected fetch (offline, worker not ready) becomes a 503 problem+json, so every caller goes
  // through its error branch instead of an unhandled rejection (code review CR-11).
  const fetchOrProblem = async (r: Request): Promise<Response> => {
    try {
      return await base(r);
    } catch {
      return new Response(
        JSON.stringify({
          type: 'about:blank',
          title: 'Network error',
          status: 503,
          code: 'network-error',
          detail: 'The demo backend could not be reached. Reload the page and try again.',
        }),
        { status: 503, headers: { 'content-type': 'application/problem+json' } },
      );
    }
  };
  const client = createClient<paths>({ baseUrl, fetch: fetchOrProblem });
  const auth: Middleware = {
    onRequest({ request }) {
      if (opts.token) request.headers.set('authorization', `Bearer ${opts.token}`);
      if (request.method !== 'GET' && !request.headers.has('idempotency-key'))
        request.headers.set('idempotency-key', idempotencyKey());
      return request;
    },
  };
  client.use(auth);
  return client;
}

export type Api = ReturnType<typeof createApi>;

/**
 * Every item of a cursor-paginated list (u052 client side): follows `nextCursor` until it is null,
 * with a page cap so a misbehaving server cannot loop forever.
 */
export async function allPages<T>(
  page: (cursor: string | undefined) => Promise<{ data: T[]; nextCursor: string | null }>,
  maxPages = 50,
): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const r = await page(cursor);
    out.push(...r.data);
    if (!r.nextCursor) return out;
    cursor = r.nextCursor;
  }
  return out;
}

/** An API failure as an Error, carrying the problem+json body (code, status, detail). */
export class ProblemError extends Error {
  readonly problem: unknown;
  constructor(problem: unknown) {
    super(problemMessage(problem));
    this.name = 'ProblemError';
    this.problem = problem;
  }
}

/** A readable message from an error body (problem+json) or anything else. */
export function problemMessage(error: unknown, fallback = 'Something went wrong.'): string {
  const p = error as Partial<Problem> | null;
  if (p && typeof p === 'object') {
    const detail = typeof p.detail === 'string' ? p.detail : '';
    const title = typeof p.title === 'string' ? p.title : '';
    if (title && detail && detail !== title) return `${title}: ${detail}`;
    if (title || detail) return title || detail;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}

/** The problem code (`conflict-of-interest`, `submission-locked`…), when there is one. */
export function problemCode(error: unknown): string | null {
  const p = (error instanceof ProblemError ? error.problem : error) as { code?: unknown } | null;
  return p && typeof p.code === 'string' ? p.code : null;
}

export function isFinal(board: Leaderboard): board is Final {
  return board.status === 'final';
}

export const PHASES: Schemas['Phase'][] = [
  'draft',
  'registration',
  'running',
  'submissions_closed',
  'judging',
  'results',
  'archived',
];

/** The phase after `p`, or null at the end (I1). */
export function nextPhase(p: Schemas['Phase']): Schemas['Phase'] | null {
  const i = PHASES.indexOf(p);
  return i >= 0 && i < PHASES.length - 1 ? (PHASES[i + 1] ?? null) : null;
}
