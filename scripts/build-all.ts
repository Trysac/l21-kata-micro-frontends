/**
 * pnpm build: the whole static site into dist/ (one Cloudflare Pages deploy).
 *   1. shell (dist/)  2. remotes, every published version (dist/remotes/), registry with SHA-384
 *   3. control SPA (dist/control/)  4. in-browser core: L13's service worker (pinned build, checked
 *   against vendor/l13-browser-core/PROVENANCE.json), the Temporal polyfill and the demo seed
 *   5. _headers and build times (.cache/build-times.json)
 * `--if-missing` skips when dist/ is complete. Builds run one at a time (laptop limit).
 */
import { CSP } from '../tools/rsbuild-remote.ts';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { publish } from '../tools/publish-remote.ts';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
if (
  process.argv.includes('--if-missing') &&
  ['index.html', 'control/index.html', 'registry/remotes.json', 'sw.js'].every((p) =>
    existsSync(join(dist, p)),
  )
) {
  console.log('build-all: dist/ complete, skipped');
  process.exit(0);
}
const times: Record<string, number> = {};
function step(name: string, cmd: string): void {
  const t0 = Date.now();
  const r = spawnSync(cmd, { shell: true, stdio: ['ignore', 'ignore', 'inherit'], cwd: root });
  if (r.status !== 0) {
    console.error(`build-all: ${name} failed`);
    process.exit(r.status ?? 1);
  }
  times[name] = Math.round((Date.now() - t0) / 100) / 10;
}

rmSync(dist, { recursive: true, force: true });
step('shell', 'rsbuild build -c apps/shell/rsbuild.config.ts');
const t0 = Date.now();
for (const [k, ms] of Object.entries(
  publish(['jams', 'teams', 'submissions', 'judging', 'leaderboard']),
))
  times[`remote ${k}`] = Math.round(ms / 100) / 10;
times['remotes total'] = Math.round((Date.now() - t0) / 100) / 10;
step('control', 'rsbuild build -c apps/control-spa/rsbuild.config.ts');

// In-browser core (L13 sheet S9 / L21 §3): verify the pinned build before shipping it.
const vendor = join(root, 'vendor', 'l13-browser-core');
const prov = JSON.parse(readFileSync(join(vendor, 'PROVENANCE.json'), 'utf8')) as {
  files: Record<string, string>;
};
for (const [file, sha] of Object.entries(prov.files)) {
  const got = createHash('sha256')
    .update(readFileSync(join(vendor, file)))
    .digest('hex');
  if (got !== sha) {
    console.error(`build-all: ${file} does not match PROVENANCE.json (${got})`);
    process.exit(1);
  }
}
mkdirSync(join(dist, 'core'), { recursive: true });
copyFileSync(join(vendor, 'l13-sw.js'), join(dist, 'core', 'l13-sw.js'));
copyFileSync(join(vendor, 'demo-seed.ndjson'), join(dist, 'demo-seed.ndjson'));
copyFileSync(
  join(root, 'node_modules', 'temporal-polyfill', 'global.js'),
  join(dist, 'core', 'temporal-polyfill.js'),
);
writeFileSync(
  join(dist, 'sw.js'),
  `// KataJam core in this tab: L13's service worker (pinned build), answering /api/v1/* only.\n// Browsers without Temporal get the polyfill first.\nif (typeof Temporal === 'undefined') importScripts('/core/temporal-polyfill.js');\nimportScripts('/core/l13-sw.js');\n`,
);
copyFileSync(join(root, 'apps', 'shell', 'public', 'favicon.svg'), join(dist, 'favicon.svg'));

writeFileSync(
  join(dist, '_headers'),
  `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Strict-Transport-Security: max-age=31536000; includeSubDomains\n  Content-Security-Policy: ${CSP}; frame-ancestors 'none'\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n/sw.js\n  Cache-Control: no-cache\n/registry/*\n  Cache-Control: no-cache\n/remotes/:name/:version/mf-manifest.json\n  Cache-Control: no-cache\n/remotes/:name/:version/static/*\n  Cache-Control: public, max-age=31536000, immutable\n/core/*\n  Cache-Control: no-cache\n/static/*\n  Cache-Control: public, max-age=31536000, immutable\n/control/static/*\n  Cache-Control: public, max-age=31536000, immutable\n`,
);
mkdirSync(join(root, '.cache'), { recursive: true });
writeFileSync(join(root, '.cache', 'build-times.json'), JSON.stringify(times, null, 2));
console.log(
  `build-all: ${Object.entries(times)
    .map(([k, v]) => `${k} ${String(v)} s`)
    .join(', ')}`,
);
