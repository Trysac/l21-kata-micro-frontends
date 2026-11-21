/**
 * Platform contracts shared at build time by the shell, the remotes and the control SPA (L21 §3):
 * the `mount` contract, the session, hash routing, the remotes.json registry with canary and
 * integrity. Pure TypeScript, no framework: every remote bundles its own copy (it is tiny).
 */
import type { Bus } from '@katajam/bus';

export type Role = 'organizer' | 'participant' | 'judge';

export interface SessionUser {
  id: string;
  handle: string;
  role: Role;
  judgeType?: 'staff' | 'guest' | null;
}

export interface Session {
  token: string;
  user: SessionUser;
}

/** What the shell hands to every remote (L21 §3). Nothing else is shared at run time. */
export interface MountContext {
  apiBase: string;
  session: Session | null;
  /** Route parameters the remote needs (for example the jam slug). */
  params: Record<string, string>;
  navigate: (path: string) => void;
  bus: Bus;
  /** UI language of the page. */
  lang: 'en' | 'es';
}

/** The single module every remote exposes as `./mount`. */
export type Mount = (el: HTMLElement, ctx: MountContext) => () => void;

// ------------------------------------------------------------------ routing (URL is the truth)

export type RouteName =
  | 'jams'
  | 'jam'
  | 'team'
  | 'submission'
  | 'judging'
  | 'leaderboard'
  | 'account'
  | 'platform'
  | 'login'
  | 'not-found';

export interface Route {
  name: RouteName;
  params: Record<string, string>;
}

const JAM_PAGES: Record<string, RouteName> = {
  team: 'team',
  submission: 'submission',
  judging: 'judging',
  leaderboard: 'leaderboard',
};

/** `#/jams/tiny-worlds-2027/judging` → `{ name: 'judging', params: { slug } }`. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/';
  let parts: string[];
  try {
    parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return { name: 'not-found', params: {} }; // malformed %-escape (code review CR-5)
  }
  if (parts.length === 0) return { name: 'jams', params: {} };
  const [head, slug, page, ...rest] = parts;
  if (head === 'jams' && slug && !page && rest.length === 0)
    return { name: 'jam', params: { slug } };
  if (head === 'jams' && slug && page && rest.length === 0) {
    const name = JAM_PAGES[page];
    return name ? { name, params: { slug } } : { name: 'not-found', params: {} };
  }
  if (parts.length === 1 && (head === 'account' || head === 'platform' || head === 'login'))
    return { name: head, params: {} };
  return { name: 'not-found', params: {} };
}

export function routePath(name: RouteName, params: Record<string, string> = {}): string {
  const slug = encodeURIComponent(params.slug ?? '');
  switch (name) {
    case 'jams':
    case 'not-found':
      return '#/';
    case 'jam':
      return `#/jams/${slug}`;
    case 'team':
    case 'submission':
    case 'judging':
    case 'leaderboard':
      return `#/jams/${slug}/${name}`;
    default:
      return `#/${name}`;
  }
}

/** Which remote renders each route (the shell's only routing knowledge). */
export const ROUTE_REMOTE: Partial<Record<RouteName, RemoteName>> = {
  jams: 'jams',
  jam: 'jams',
  team: 'teams',
  submission: 'submissions',
  judging: 'judging',
  leaderboard: 'leaderboard',
};

// ------------------------------------------------------------------ registry (remotes.json)

export const REMOTE_NAMES = ['jams', 'teams', 'submissions', 'judging', 'leaderboard'] as const;
export type RemoteName = (typeof REMOTE_NAMES)[number];

export interface RemoteVersion {
  version: string;
  /** URL of mf-manifest.json, relative to remotes.json. */
  entry: string;
  /** `sha384-<base64>` of the mf-manifest.json bytes (L21 §8). */
  integrity: string;
}

export interface RegistryEntry extends RemoteVersion {
  name: RemoteName;
  canary?: (RemoteVersion & { percent: number }) | undefined;
  /** Older published versions, selectable in the platform panel (N-1 compatibility). */
  previous?: RemoteVersion[] | undefined;
}

export interface Registry {
  schema: 'remotes.v1';
  remotes: RegistryEntry[];
}

const SEMVER = /^\d+\.\d+\.\d+$/;
const INTEGRITY = /^sha384-[A-Za-z0-9+/]{64}$/;
/** Only `../remotes/<name>/<semver>/mf-manifest.json`: same origin by construction (security
 * review SR-3: `//host/…` and `/\\host/…` used to pass a scheme-only check). */
const ENTRY = /^\.\.\/remotes\/[a-z]+\/\d+\.\d+\.\d+\/mf-manifest\.json$/;

function isVersion(v: unknown): v is RemoteVersion {
  const o = v as Partial<RemoteVersion> | null;
  return (
    typeof o?.version === 'string' &&
    SEMVER.test(o.version) &&
    typeof o.entry === 'string' &&
    ENTRY.test(o.entry) &&
    typeof o.integrity === 'string' &&
    INTEGRITY.test(o.integrity)
  );
}

/** Validates remotes.json (shape, known names, same-origin relative entries, percent 0–100). */
export function parseRegistry(raw: unknown): Registry {
  const r = raw as Partial<Registry> | null;
  if (r?.schema !== 'remotes.v1' || !Array.isArray(r.remotes))
    throw new Error('remotes.json: bad schema');
  const seen = new Set<string>();
  for (const e of r.remotes) {
    const name = String((e as { name?: unknown }).name);
    if (!(REMOTE_NAMES as readonly string[]).includes(name))
      throw new Error(`remotes.json: unknown remote ${name}`);
    if (seen.has(name)) throw new Error(`remotes.json: duplicate remote ${name}`);
    seen.add(name);
    if (!isVersion(e)) throw new Error(`remotes.json: bad entry for ${name}`);
    if (e.canary !== undefined) {
      if (
        !isVersion(e.canary) ||
        typeof e.canary.percent !== 'number' ||
        e.canary.percent < 0 ||
        e.canary.percent > 100
      )
        throw new Error(`remotes.json: bad canary for ${e.name}`);
    }
    for (const p of e.previous ?? [])
      if (!isVersion(p)) throw new Error(`remotes.json: bad previous version for ${e.name}`);
  }
  return { schema: 'remotes.v1', remotes: r.remotes };
}

/** FNV-1a 32-bit: a stable, cheap hash for canary buckets. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Bucket 0–99 of a session for one remote (the same session always lands in the same bucket). */
export function canaryBucket(sessionId: string, remote: string): number {
  return fnv1a(`${sessionId}:${remote}`) % 100;
}

/**
 * The version a session gets (role of u048-feature-flags-files): an explicit override first (the
 * platform panel or `?mfe=name@version`), then the canary when the bucket falls under its percent.
 */
export function pickVersion(
  entry: RegistryEntry,
  sessionId: string,
  override?: string,
): RemoteVersion {
  const all = [entry, ...(entry.canary ? [entry.canary] : []), ...(entry.previous ?? [])];
  if (override) {
    const hit = all.find((v) => v.version === override);
    if (hit) return hit;
  }
  if (entry.canary && canaryBucket(sessionId, entry.name) < entry.canary.percent)
    return entry.canary;
  return entry;
}

/** `?mfe=judging@1.0.0,jams@1.0.0` → `{ judging: '1.0.0', jams: '1.0.0' }`. */
export function parseOverrides(search: string): Partial<Record<RemoteName, string>> {
  const out: Partial<Record<RemoteName, string>> = {};
  const value = new URLSearchParams(search).get('mfe');
  if (!value) return out;
  for (const part of value.split(',')) {
    const [name, version] = part.split('@');
    if (
      name &&
      version &&
      (REMOTE_NAMES as readonly string[]).includes(name) &&
      SEMVER.test(version)
    )
      out[name as RemoteName] = version;
  }
  return out;
}

/** `sha384-<base64>` of some bytes, with Web Crypto (browser and Node 24). */
export async function integrityOf(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await crypto.subtle.digest('SHA-384', data as Uint8Array<ArrayBuffer>);
  let bin = '';
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return `sha384-${btoa(bin)}`;
}

/** Random id for Idempotency-Key headers and demo session ids. */
export function randomId(): string {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ------------------------------------------------------------------ session storage

const SESSION_KEY = 'katajam-session';
const SID_KEY = 'katajam-sid';

export function loadSession(storage: Pick<Storage, 'getItem'> = sessionStorage): Session | null {
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Session> | null;
    if (
      typeof s?.token !== 'string' ||
      typeof s.user?.id !== 'string' ||
      typeof s.user.handle !== 'string'
    )
      return null;
    return s as Session;
  } catch {
    return null;
  }
}

export function saveSession(
  s: Session | null,
  storage: Pick<Storage, 'setItem' | 'removeItem'> = sessionStorage,
): void {
  try {
    if (s) storage.setItem(SESSION_KEY, JSON.stringify(s));
    else storage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable: the session lives only in memory */
  }
}

/** Stable per-tab id for canary buckets (sessionStorage; a new tab may land in another bucket). */
export function sessionId(storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage): string {
  try {
    const old = storage.getItem(SID_KEY);
    if (old) return old;
    const id = randomId();
    storage.setItem(SID_KEY, id);
    return id;
  } catch {
    return 'no-storage';
  }
}

/** The team a user created or joined, per jam (the API has no "my teams" read). Keyed by user, so
 * another account in the same tab never inherits it (code review CR-4). */
export function myTeam(
  slug: string,
  userId: string | undefined,
  storage: Pick<Storage, 'getItem'> = sessionStorage,
): string | null {
  if (!userId) return null;
  try {
    return storage.getItem(`katajam-team:${userId}:${slug}`);
  } catch {
    return null;
  }
}

export function setMyTeam(
  slug: string,
  userId: string | undefined,
  teamId: string | null,
  storage: Pick<Storage, 'setItem' | 'removeItem'> = sessionStorage,
): void {
  if (!userId) return;
  try {
    if (teamId) storage.setItem(`katajam-team:${userId}:${slug}`, teamId);
    else storage.removeItem(`katajam-team:${userId}:${slug}`);
  } catch {
    /* ignore */
  }
}
