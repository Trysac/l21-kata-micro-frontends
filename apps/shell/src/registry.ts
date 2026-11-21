/**
 * Remote registry of the shell (L21 §3, §8): reads /registry/remotes.json, picks a version per
 * remote (override, canary bucket or stable), checks the SHA-384 of each mf-manifest.json before
 * registering it with the Module Federation runtime, and loads `./mount` on demand.
 */
import { loadRemote, registerRemotes } from '@module-federation/enhanced/runtime';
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
  /** 'ok' after the integrity check; otherwise why the remote is unavailable. */
  status: 'ok' | 'integrity-mismatch' | 'unreachable';
}

export function storedOverrides(): Partial<Record<RemoteName, string>> {
  try {
    return JSON.parse(sessionStorage.getItem(OVERRIDES_KEY) ?? '{}') as Partial<Record<RemoteName, string>>;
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

/** Fetches, validates and registers every remote; never throws for a single broken remote. */
export async function loadRegistry(sessionId: string): Promise<Map<RemoteName, Picked>> {
  const res = await fetch(REGISTRY_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error(`remotes.json: HTTP ${String(res.status)}`);
  const registry = parseRegistry(await res.json());
  const overrides = { ...storedOverrides(), ...parseOverrides(location.search) };
  const base = new URL(REGISTRY_URL, location.href);
  const picked = await Promise.all(
    registry.remotes.map(async (entry): Promise<Picked> => {
      const chosen = pickVersion(entry, sessionId, overrides[entry.name]);
      const manifestUrl = new URL(chosen.entry, base).toString();
      try {
        const m = await fetch(manifestUrl, { cache: 'no-store' });
        if (!m.ok) return { name: entry.name, entry, chosen, manifestUrl, status: 'unreachable' };
        const ok = (await integrityOf(await m.arrayBuffer())) === chosen.integrity;
        return { name: entry.name, entry, chosen, manifestUrl, status: ok ? 'ok' : 'integrity-mismatch' };
      } catch {
        return { name: entry.name, entry, chosen, manifestUrl, status: 'unreachable' };
      }
    }),
  );
  registerRemotes(picked.filter((p) => p.status === 'ok').map((p) => ({ name: `mfe_${p.name}`, entry: p.manifestUrl })));
  return new Map(picked.map((p) => [p.name, p]));
}

/** Loads `mfe_<name>/mount`; rejects when the remote is missing, broken or fails integrity. */
export async function loadMount(picked: Picked | undefined): Promise<Mount> {
  if (!picked) throw new Error('This part of the app is not in the registry.');
  if (picked.status !== 'ok')
    throw new Error(picked.status === 'integrity-mismatch' ? 'Integrity check failed for this part of the app.' : 'This part of the app could not be reached.');
  const mod = await loadRemote<{ mount?: Mount; default?: Mount }>(`mfe_${picked.name}/mount`);
  const mount = mod?.mount ?? mod?.default;
  if (typeof mount !== 'function') throw new Error('This part of the app has no mount function.');
  return mount;
}
