/**
 * Remote registry of the shell (L21 §3, §8): reads /registry/remotes.json, picks a version per
 * remote (override, canary bucket or stable), checks the SHA-384 of each mf-manifest.json before
 * registering it with the Module Federation runtime, and loads `./mount` on demand.
 */
import { loadRemote, registerPlugins, registerRemotes } from '@module-federation/enhanced/runtime';
import {
  integrityOf,
  parseOverrides,
  parseRegistry,
  pickVersion,
  type Mount,
  type RegistryEntry,
  type RemoteName,
  type RemoteVersion,
} from '@katajam/platform';

export const REGISTRY_URL = '/registry/remotes.json';
const OVERRIDES_KEY = 'katajam-overrides';

export interface Picked {
  name: RemoteName;
  entry: RegistryEntry;
  chosen: RemoteVersion;
  manifestUrl: string;
  /** 'pending' until first loaded; 'ok' after the integrity check; otherwise why it failed. */
  status: 'pending' | 'ok' | 'integrity-mismatch' | 'unreachable';
}

export function storedOverrides(): Partial<Record<RemoteName, string>> {
  try {
    return JSON.parse(sessionStorage.getItem(OVERRIDES_KEY) ?? '{}') as Partial<
      Record<RemoteName, string>
    >;
  } catch {
    return {};
  }
}

export function storeOverrides(o: Partial<Record<RemoteName, string>>): void {
  try {
    sessionStorage.setItem(OVERRIDES_KEY, JSON.stringify(o));
  } catch {
    /* ignore */
  }
}

/** Picked remotes by manifest URL, for the integrity hook. */
const byManifest = new Map<string, Picked>();

/**
 * Runtime plugin: the Module Federation runtime fetches each mf-manifest.json once, on demand,
 * through this hook, which checks its SHA-384 against remotes.json before the runtime reads it.
 * (The first version fetched every manifest up front and the runtime fetched it again: one
 * round trip more on every cold start, devlog E013.)
 */
registerPlugins([
  {
    name: 'katajam-integrity',
    fetch(url: string, init: RequestInit) {
      const picked = byManifest.get(new URL(url, location.href).toString());
      if (picked) return verifiedFetch(picked, url, init);
      // Fail closed: a manifest the registry did not list is never fetched (security review SR-4).
      if (url.includes('mf-manifest.json'))
        return Promise.reject(new Error(`unlisted remote manifest: ${url}`));
      return undefined;
    },
  },
]);

async function verifiedFetch(picked: Picked, url: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    picked.status = 'unreachable';
    throw err;
  }
  if (!res.ok) {
    picked.status = 'unreachable';
    throw new Error(`${picked.name}: HTTP ${String(res.status)}`);
  }
  if ((await integrityOf(await res.clone().arrayBuffer())) !== picked.chosen.integrity) {
    picked.status = 'integrity-mismatch';
    throw new Error(`${picked.name}: integrity mismatch`);
  }
  picked.status = 'ok';
  return res;
}

/** Fetches and validates remotes.json and registers one version per remote; loads nothing yet. */
export async function loadRegistry(sessionId: string): Promise<Map<RemoteName, Picked>> {
  // Served with Cache-Control: no-cache (always revalidated) and preloaded by index.html.
  const res = await fetch(REGISTRY_URL);
  if (!res.ok) throw new Error(`remotes.json: HTTP ${String(res.status)}`);
  const registry = parseRegistry(await res.json());
  const overrides = { ...storedOverrides(), ...parseOverrides(location.search) };
  const base = new URL(REGISTRY_URL, location.href);
  const picked = registry.remotes.map((entry): Picked => {
    const chosen = pickVersion(entry, sessionId, overrides[entry.name]);
    const manifestUrl = new URL(chosen.entry, base).toString();
    return { name: entry.name, entry, chosen, manifestUrl, status: 'pending' };
  });
  for (const p of picked) byManifest.set(p.manifestUrl, p);
  registerRemotes(picked.map((p) => ({ name: `mfe_${p.name}`, entry: p.manifestUrl })));
  return new Map(picked.map((p) => [p.name, p]));
}

const loads = new Map<RemoteName, Promise<Mount>>();

/** Loads `mfe_<name>/mount` once; rejects when the remote is missing, broken or fails integrity. */
export function loadMount(picked: Picked | undefined): Promise<Mount> {
  if (!picked) return Promise.reject(new Error('This part of the app is not in the registry.'));
  let load = loads.get(picked.name);
  if (!load) {
    load = loadMountOnce(picked);
    loads.set(picked.name, load);
    // A failed load is not cached: "Try again" fetches again.
    load.catch(() => loads.delete(picked.name));
  }
  return load;
}

async function loadMountOnce(picked: Picked): Promise<Mount> {
  let mod: { mount?: Mount } | null | undefined;
  try {
    mod = await loadRemote<{ mount?: Mount }>(`mfe_${picked.name}/mount`);
  } catch {
    throw new Error(
      picked.status === 'integrity-mismatch'
        ? 'Integrity check failed for this part of the app.'
        : 'This part of the app could not be reached.',
    );
  }
  const mount = mod?.mount;
  if (typeof mount !== 'function') throw new Error('This part of the app has no mount function.');
  return mount;
}
