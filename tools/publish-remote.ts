/**
 * Publishes remotes into dist/remotes/<name>/<version>/ and rewrites dist/registry/remotes.json
 * with the SHA-384 of every mf-manifest.json (L21 §6, §8). The shell is not rebuilt: this is the
 * "independent deploy" the kata measures.
 *
 *   node tools/publish-remote.ts                 every remote and version of registry/remotes.config.json
 *   node tools/publish-remote.ts judging         only the versions of one remote, then the registry
 *   node tools/publish-remote.ts --registry-only only rewrite remotes.json from what is in dist/
 *
 * Versions already in dist/ are skipped: a published version is immutable. Add --rebuild only on
 * a throwaway dist/ (scripts/build-all.ts starts from an empty one, so it builds every version).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseRegistry,
  REMOTE_NAMES,
  type RegistryEntry,
  type RemoteName,
  type RemoteVersion,
} from '../packages/platform/src/index.ts';

const ROOT = join(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');

interface RemoteConfig {
  stable: string;
  canary?: { version: string; percent: number };
  previous?: string[];
  env?: Record<string, Record<string, string>>;
}
export interface Config {
  remotes: Record<RemoteName, RemoteConfig>;
}

export function loadConfig(): Config {
  return JSON.parse(readFileSync(join(ROOT, 'registry', 'remotes.config.json'), 'utf8')) as Config;
}

export function versionsOf(c: RemoteConfig): string[] {
  return [...new Set([c.stable, ...(c.canary ? [c.canary.version] : []), ...(c.previous ?? [])])];
}

/** Builds one version of one remote with rsbuild (sequential: laptop limit of 2 processes). */
export function buildRemote(
  name: RemoteName,
  version: string,
  env: Record<string, string> = {},
): number {
  const t0 = Date.now();
  const r = spawnSync(`rsbuild build -c remotes/${name}/rsbuild.config.ts`, {
    shell: true,
    cwd: ROOT,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, REMOTE_VERSION: version, ...env },
  });
  if (r.status !== 0) throw new Error(`build of ${name}@${version} failed`);
  return Date.now() - t0;
}

export function integrity(file: string): string {
  return `sha384-${createHash('sha384').update(readFileSync(file)).digest('base64')}`;
}

function version(name: RemoteName, v: string): RemoteVersion {
  const manifest = join(DIST, 'remotes', name, v, 'mf-manifest.json');
  if (!existsSync(manifest)) throw new Error(`missing ${name}@${v}: publish it first`);
  return {
    version: v,
    entry: `../remotes/${name}/${v}/mf-manifest.json`,
    integrity: integrity(manifest),
  };
}

export function writeRegistry(config: Config): void {
  const remotes: RegistryEntry[] = REMOTE_NAMES.map((name) => {
    const c = config.remotes[name];
    return {
      name,
      ...version(name, c.stable),
      ...(c.canary
        ? { canary: { ...version(name, c.canary.version), percent: c.canary.percent } }
        : {}),
      ...(c.previous?.length ? { previous: c.previous.map((v) => version(name, v)) } : {}),
    };
  });
  const registry = parseRegistry({ schema: 'remotes.v1', remotes });
  mkdirSync(join(DIST, 'registry'), { recursive: true });
  writeFileSync(join(DIST, 'registry', 'remotes.json'), JSON.stringify(registry, null, 2) + '\n');
}

/**
 * Builds the versions of `names` that are not in dist/ yet, then rewrites the registry. A version
 * already published is never rebuilt (its URL is cached as immutable by browsers): reviews AR-1 and
 * CR-2. `rebuild` exists only for local experiments on a throwaway dist/.
 */
export function publish(
  names: readonly RemoteName[],
  config = loadConfig(),
  rebuild = false,
): Record<string, number> {
  const times: Record<string, number> = {};
  for (const name of names) {
    const c = config.remotes[name];
    for (const v of versionsOf(c)) {
      if (!rebuild && existsSync(join(DIST, 'remotes', name, v, 'mf-manifest.json'))) continue;
      times[`${name}@${v}`] = buildRemote(name, v, c.env?.[v] ?? {});
    }
  }
  writeRegistry(config);
  return times;
}

if (import.meta.main) {
  const arg = process.argv.slice(2).find((a) => a !== '--rebuild');
  const rebuild = process.argv.includes('--rebuild');
  const config = loadConfig();
  if (arg === '--registry-only') writeRegistry(config);
  else {
    const names = arg ? [arg as RemoteName] : REMOTE_NAMES;
    if (arg && !(REMOTE_NAMES as readonly string[]).includes(arg)) {
      console.error(`unknown remote ${arg}; one of ${REMOTE_NAMES.join(', ')}`);
      process.exit(2);
    }
    const times = publish(names, config, rebuild);
    for (const [k, ms] of Object.entries(times))
      console.log(`published ${k} in ${(ms / 1000).toFixed(1)} s`);
  }
  console.log('wrote dist/registry/remotes.json');
}
