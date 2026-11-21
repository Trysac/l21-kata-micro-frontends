/**
 * The generated API types match the pinned contract (r2-katajam-spec v1.0.0): regenerates
 * packages/api-client/src/schema.d.ts into .cache/ and compares. Fix with `pnpm api:types`.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

const SPEC = 'vendor/katajam-spec/openapi/katajam.openapi.yaml';
const OUT = '.cache/schema.d.ts';
mkdirSync('.cache', { recursive: true });
const r = spawnSync(`openapi-typescript ${SPEC} -o ${OUT}`, { shell: true, encoding: 'utf8' });
if (r.status !== 0) {
  console.error(r.stderr);
  process.exit(1);
}
const norm = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n').trim();
if (norm(OUT) !== norm('packages/api-client/src/schema.d.ts')) {
  console.error('api-types: schema.d.ts is stale, run pnpm api:types');
  process.exit(1);
}
console.log('api-types: schema.d.ts matches the pinned contract');
