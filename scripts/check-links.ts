/**
 * External link check (common sheet §6, the role of lychee): every external URL listed by
 * check-dist in .cache/external-links.txt must answer 2xx/3xx. Internal links are checked by
 * check-dist itself. Skipped with CI_SKIP_NETWORK=1 (offline), like `pnpm audit`.
 */
import { existsSync, readFileSync } from 'node:fs';

if (process.env.CI_SKIP_NETWORK === '1') {
  console.log('check-links: skipped (CI_SKIP_NETWORK=1)');
  process.exit(0);
}
const file = '.cache/external-links.txt';
if (!existsSync(file)) {
  console.error('check-links: run node scripts/check-dist.ts first');
  process.exit(1);
}
const urls = readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
const broken: string[] = [];
for (const url of urls) {
  try {
    let res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 405 || res.status === 403)
      res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15_000) });
    if (res.status >= 400) broken.push(`${String(res.status)} ${url}`);
  } catch (e) {
    broken.push(`${e instanceof Error ? e.message : String(e)} ${url}`);
  }
}
if (broken.length) {
  console.error(
    `check-links: ${String(broken.length)} broken external link(s)\n  ${broken.join('\n  ')}`,
  );
  process.exit(1);
}
console.log(`check-links: ${String(urls.length)} external links ok`);
