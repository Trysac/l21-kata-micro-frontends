/**
 * node scripts/release.ts <version> — writes project-release.v1 (common protocol) to
 * evidence/<date>/project-release.json for Resonar. Every figure is read from
 * evidence/comparison.json and evidence/web-vitals.json; nothing is typed. Run before tagging.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('usage: node scripts/release.ts 1.0.0');
  process.exit(2);
}
for (const f of ['evidence/comparison.json', 'evidence/web-vitals.json'])
  if (!existsSync(f)) {
    console.error(`release: ${f} is missing (pnpm eval, then node scripts/metrics.ts)`);
    process.exit(1);
  }
const c = JSON.parse(readFileSync('evidence/comparison.json', 'utf8')) as {
  kibPerRoute: Record<string, Record<string, number>>;
  bundles: { shellInitialKiB: number; votingRouteKiB: number };
};
const w = JSON.parse(readFileSync('evidence/web-vitals.json', 'utf8')) as {
  results: { app: string; journey: string; lcp: number; inp: number }[];
};
const lcp = (app: string) => w.results.find((r) => r.app === app && r.journey === 'home')?.lcp ?? 0;
const kb = (app: string) => c.kibPerRoute[app]?.jams ?? 0;
const domain = process.env.PORTFOLIO_DOMAIN;
const today = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
const es = (n: number) => new Intl.NumberFormat('es').format(n);
const en = (n: number) => new Intl.NumberFormat('en').format(n);
const release = {
  schema: 'project-release.v1',
  repo: 'Trysac/l21-kata-micro-frontends',
  version,
  tag: `v${version}`,
  date: today,
  url: domain ? `https://${process.env.PROJECT_SUBDOMAIN ?? 'mfe'}.${domain}/` : null,
  screenshots: ['docs/img/platform.png', 'docs/img/judging.png'],
  metrics: { kibPerRoute: c.kibPerRoute, bundles: c.bundles, webVitals: w.results },
  text: {
    es: `La misma app de KataJam como micro-frontends (shell y cinco remotos con Module Federation 2) y como SPA modular, con las mismas pruebas: los remotos se despliegan solos, con canary e integridad, y el precio medido es ${es(kb('mfe'))} kB de JS por ruta frente a ${es(kb('control'))} kB, y un LCP en frío de ${es(lcp('mfe'))} ms frente a ${es(lcp('control'))} ms.`,
    en: `The same KataJam app as micro-frontends (a shell and five remotes with Module Federation 2) and as a modular SPA, under the same tests: remotes deploy alone, with canary and integrity checks, and the measured price is ${en(kb('mfe'))} KB of JS per route against ${en(kb('control'))} KB, and a cold LCP of ${en(lcp('mfe'))} ms against ${en(lcp('control'))} ms.`,
  },
};
mkdirSync(join('evidence', today), { recursive: true });
writeFileSync(
  join('evidence', today, 'project-release.json'),
  `${JSON.stringify(release, null, 2)}\n`,
);
console.log(`release: project-release.v1 for v${version} → evidence/${today}/project-release.json`);
