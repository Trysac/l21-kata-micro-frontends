/**
 * pnpm deploy: uploads dist/ to Cloudflare Pages (wave 2 rule 4: where a sheet says GitHub Pages,
 * read Cloudflare Pages on `<slug>.<PORTFOLIO_DOMAIN>`), with the pinned wrangler. The app uses
 * root-relative paths (`/sw.js`, `/registry/…`, `/remotes/…`), so it needs its own (sub)domain,
 * not a sub-path. Stops with a clear message when the settings only Miguel can provide are missing.
 *
 *   PORTFOLIO_DOMAIN=…  CLOUDFLARE_API_TOKEN=…  CLOUDFLARE_ACCOUNT_ID=…  node scripts/deploy.ts
 *   … node scripts/deploy.ts --remote judging   republish one remote and the registry only
 *
 * With --remote the shell is not rebuilt: dist/ must hold the last full build (docs/runbook.md).
 */
import { spawnSync } from 'node:child_process';

const need = ['PORTFOLIO_DOMAIN', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'];
const missing = need.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(
    `deploy: missing ${missing.join(', ')}. See docs/handoff/miguel-checklist.md (Cloudflare token and domain).`,
  );
  process.exit(1);
}
const i = process.argv.indexOf('--remote');
const remote = i > 0 ? process.argv[i + 1] : undefined;
if (remote !== undefined && !/^[a-z]+$/.test(remote)) {
  console.error('deploy: --remote takes a remote name, for example judging');
  process.exit(2);
}
const sub = process.env.PROJECT_SUBDOMAIN ?? 'mfe';
for (const cmd of [
  remote ? `node tools/publish-remote.ts ${remote}` : 'node scripts/build-all.ts',
  'node scripts/check-dist.ts',
  'pnpm exec wrangler pages deploy dist --project-name katajam-mfe --branch main',
]) {
  const r = spawnSync(cmd, { shell: true, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`deploy: ${cmd} failed`);
    process.exit(r.status ?? 1);
  }
}
console.log(`deploy: published https://${sub}.${process.env.PORTFOLIO_DOMAIN ?? ''}/`);
