/**
 * Checks on the built dist/ (L21 §8 and common sheet §6), run by `pnpm ci` after the build:
 *
 *   - every HTML page validates (html-validate), carries the CSP meta, loads only same-origin
 *     scripts and has no inline script or style;
 *   - remotes.json lists only files that exist and whose SHA-384 matches;
 *   - React and ReactDOM are bundled once (by the shell): no remote ships its own copy;
 *   - budgets (gzip): shell initial JS < 120 KB, voting route (shell + judging, worst version)
 *     < 250 KB; the control SPA is measured the same way, for the comparison only.
 *
 * Writes .cache/dist-report.json (read by scripts/metrics.ts) and .cache/external-links.txt.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { FileSystemConfigLoader, HtmlValidate } from 'html-validate';

const DIST = 'dist';
const KB = 1024;
export const BUDGET = { shellInitial: 120 * KB, votingRoute: 250 * KB };

const problems: string[] = [];
const gz = (buf: Buffer) => gzipSync(buf, { level: 9 }).length;
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const js = (dir: string) => (existsSync(dir) ? walk(dir).filter((f) => f.endsWith('.js')) : []);
const gzOf = (files: string[]) => files.reduce((sum, f) => sum + gz(readFileSync(f)), 0);
const rel = (f: string) => relative(DIST, f).split('\\').join('/');

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('check-dist: dist/ is missing, run pnpm build first');
  process.exit(1);
}

// ------------------------------------------------------------------ HTML pages
const validator = new HtmlValidate(new FileSystemConfigLoader());
const pages = walk(DIST).filter((f) => f.endsWith('.html'));
const external = new Set<string>();
for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  const report = await validator.validateString(html, page);
  for (const r of report.results)
    for (const m of r.messages) problems.push(`${rel(page)}:${m.line} ${m.ruleId} ${m.message}`);
  if (!/<meta http-equiv="Content-Security-Policy" content="default-src 'self'/.test(html))
    problems.push(`${rel(page)}: missing CSP meta`);
  // Cloudflare Web Analytics (cookieless): Pages injects its beacon, so the CSP allows its script and report hosts.
  if (
    !/script-src 'self' https:\/\/static\.cloudflareinsights\.com;[^"]*connect-src 'self' https:\/\/cloudflareinsights\.com;/.test(
      html,
    )
  )
    problems.push(`${rel(page)}: CSP does not allow Cloudflare Web Analytics`);
  for (const [, attrs, body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    const src = /src="([^"]+)"/.exec(attrs ?? '')?.[1];
    if (!src && body?.trim()) problems.push(`${rel(page)}: inline script`);
    if (src && (src.startsWith('//') || src.startsWith('http:') || src.startsWith('https:')))
      problems.push(`${rel(page)}: external script ${src}`);
    if (src && !existsSync(join(DIST, src.replace(/^\//, ''))))
      problems.push(`${rel(page)}: missing script ${src}`);
  }
  if (/<style[\s>]|style="/.test(html)) problems.push(`${rel(page)}: inline style`);
  for (const [, href] of html.matchAll(/href="(https?:\/\/[^"]+)"/g)) if (href) external.add(href);
}

// ------------------------------------------------------------------ registry integrity
interface Version {
  version: string;
  entry: string;
  integrity: string;
}
const registry = JSON.parse(readFileSync(join(DIST, 'registry', 'remotes.json'), 'utf8')) as {
  remotes: (Version & { name: string; canary?: Version; previous?: Version[] })[];
};
const versions: Record<string, string[]> = {};
for (const r of registry.remotes) {
  for (const v of [r, ...(r.canary ? [r.canary] : []), ...(r.previous ?? [])]) {
    const file = join(DIST, 'registry', v.entry);
    (versions[r.name] ??= []).push(v.version);
    if (!existsSync(file)) {
      problems.push(`remotes.json: ${r.name}@${v.version} entry missing`);
      continue;
    }
    const hash = `sha384-${createHash('sha384').update(readFileSync(file)).digest('base64')}`;
    // Public build hashes, not a secret: a timing-safe compare buys nothing here.
    // eslint-disable-next-line security/detect-possible-timing-attacks
    if (hash !== v.integrity) problems.push(`remotes.json: ${r.name}@${v.version} integrity`);
  }
}

// ------------------------------------------------------------------ what a remote loads
// From mf-manifest.json: the remote entry plus the assets of `./mount`. The `shared` assets are
// fallbacks for a host that does not provide React; under the shell they are never fetched.
interface Assets {
  js: { sync: string[]; async: string[] };
}
interface Manifest {
  metaData: { remoteEntry: { name: string } };
  shared: { name: string; assets: Assets }[];
  exposes: { name: string; assets: Assets }[];
}
// A marker string that exists only in the react-dom client bundle.
const REACT_DOM = 'Minified React error #';
const remoteDirs = Object.entries(versions).flatMap(([name, vs]) =>
  vs.map((v) => ({ name, version: v, dir: join(DIST, 'remotes', name, v) })),
);
const perRemote = remoteDirs.map((r) => {
  const m = JSON.parse(readFileSync(join(r.dir, 'mf-manifest.json'), 'utf8')) as Manifest;
  const fallback = new Set(m.shared.flatMap((s) => [...s.assets.js.sync, ...s.assets.js.async]));
  const loaded = [
    m.metaData.remoteEntry.name,
    ...m.exposes.flatMap((e) => [...e.assets.js.sync, ...e.assets.js.async]),
  ].filter((f) => !fallback.has(f));
  const files = [...new Set(loaded)].map((f) => join(r.dir, f));
  for (const f of files)
    if (readFileSync(f, 'utf8').includes(REACT_DOM))
      problems.push(`${rel(f)}: bundles its own React (singleton broken)`);
  return { name: r.name, version: r.version, files: files.length, gzip: gzOf(files) };
});

// ------------------------------------------------------------------ budgets
// The shell's own JS: entry, bootstrap, React (shared, loaded once) and the MF runtime.
const shellFiles = js(join(DIST, 'static'));
const shellInitial = gzOf(shellFiles);
const judgingWorst = Math.max(...perRemote.filter((r) => r.name === 'judging').map((r) => r.gzip));
const votingRoute = shellInitial + judgingWorst;
const control = gzOf(js(join(DIST, 'control')));
const core = gzOf(js(join(DIST, 'core'))) + gz(readFileSync(join(DIST, 'sw.js')));

if (shellInitial >= BUDGET.shellInitial)
  problems.push(`budget: shell initial JS ${(shellInitial / KB).toFixed(1)} KB ≥ 120 KB`);
if (votingRoute >= BUDGET.votingRoute)
  problems.push(`budget: voting route ${(votingRoute / KB).toFixed(1)} KB ≥ 250 KB`);

mkdirSync('.cache', { recursive: true });
const report = {
  pages: pages.map(rel),
  bytesGzip: { shellInitial, votingRoute, control, core },
  remotes: perRemote,
  budget: BUDGET,
  problems,
};
writeFileSync('.cache/dist-report.json', JSON.stringify(report, null, 2) + '\n');
writeFileSync(
  '.cache/external-links.txt',
  [...external].sort().join('\n') + (external.size ? '\n' : ''),
);

const kb = (n: number) => `${(n / KB).toFixed(1)} KB`;
console.log(
  `check-dist: ${String(pages.length)} pages; shell ${kb(shellInitial)}, voting route ${kb(votingRoute)}, control SPA ${kb(control)} (gzip)`,
);
for (const r of perRemote)
  console.log(`  ${r.name}@${r.version}: ${kb(r.gzip)} in ${String(r.files)} files`);
if (problems.length) {
  for (const p of problems) console.error(`  ✗ ${p}`);
  process.exit(1);
}
