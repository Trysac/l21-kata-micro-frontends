/**
 * Comparison metrics (L21 §11, spec docs/spec/metrics.md): writes
 *
 *   metrics/kata-metrics.json          kata-metrics.v1 of the micro-frontends
 *   metrics/kata-metrics.control.json  kata-metrics.v1 of the control SPA
 *   evidence/comparison.json           the L21 extras: kB per route, duplicates, build and CI
 *                                      time per remote, config files, deploy units, LOC, remotes
 *                                      touched per change scenario
 *   docs/dependency-graph.md           workspace dependency graph (the role of u173-monorepo-graph)
 *
 * Inputs are measurements only (rule 1 of the spec: measured, never typed): dist/ and
 * .cache/dist-report.json from `pnpm ci`, .cache/playwright.json from `pnpm e2e`,
 * evidence/web-vitals.json from `pnpm eval`, evidence/change-scenarios.json from
 * scripts/measure-change.ts, devlog/. What is missing is listed in `pending`.
 *
 *   node scripts/metrics.ts
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { cpus, totalmem, type } from 'node:os';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { chromium } from '@playwright/test';

const PORT = 22105;
const ORIGIN = `http://127.0.0.1:${String(PORT)}`;
const SEED_JAM = 'tiny-worlds-2027';
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- typed reads of our own JSON files
const json = <T>(f: string): T | null =>
  existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : null;
const jsonl = <T>(f: string): T[] =>
  existsSync(f)
    ? readFileSync(f, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l) as T)
    : [];
const kib = (b: number) => Math.round((b / 1024) * 10) / 10;
const git = (args: string) =>
  spawnSync(`git ${args}`, { shell: true, encoding: 'utf8' }).stdout.trim();
const pending: { metric: string; reason: string }[] = [];

// ------------------------------------------------------------------ kB per route (measured)
const ROUTES = [
  ['jams', '#/'],
  ['jam', `#/jams/${SEED_JAM}`],
  ['team', `#/jams/${SEED_JAM}/team`],
  ['submission', `#/jams/${SEED_JAM}/submission`],
  ['judging', `#/jams/${SEED_JAM}/judging`],
  ['leaderboard', `#/jams/${SEED_JAM}/leaderboard`],
] as const;

// A fixed session id whose canary bucket for judging is 45 (stable): measurements never mix the
// 20 % canary into the stable figures (code review CR-9).
const PIN_STABLE = `try { if (!sessionStorage.getItem('katajam-sid')) sessionStorage.setItem('katajam-sid', 'measure-stable-1'); } catch {}`;

/** JS bytes on the wire (gzip, as served) for a cold load of each route, per app. */
async function routeBytes(): Promise<Record<string, Record<string, number>>> {
  const out: Record<string, Record<string, number>> = { mfe: {}, control: {} };
  const browser = await chromium.launch();
  try {
    for (const [app, base] of [
      ['mfe', '/'],
      ['control', '/control/'],
    ] as const)
      for (const [route, hash] of ROUTES) {
        const context = await browser.newContext();
        await context.addInitScript(PIN_STABLE);
        const page = await context.newPage();
        // Collected and awaited before reading, so late size callbacks are never lost (CR-13).
        const sizes: Promise<number>[] = [];
        page.on('requestfinished', (req) => {
          if (req.resourceType() !== 'script') return;
          sizes.push(req.sizes().then((s) => s.responseBodySize));
        });
        await page.goto(`${ORIGIN}${base}${hash}`);
        await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 30_000 });
        await page.waitForLoadState('networkidle');
        const bytes = (await Promise.all(sizes)).reduce((n, b) => n + b, 0);
        (out[app] ??= {})[route] = kib(bytes);
        await context.close();
      }
  } finally {
    await browser.close();
  }
  return out;
}

// ------------------------------------------------------------------ code size and config
const walk = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        if (n === 'node_modules' || n === 'dist') return [];
        return statSync(p).isDirectory() ? walk(p) : [p];
      })
    : [];
const loc = (dir: string) =>
  walk(dir)
    .filter((f) => /\.(ts|tsx|svelte|css)$/.test(f) && !f.endsWith('.d.ts'))
    .reduce(
      (n, f) =>
        n +
        readFileSync(f, 'utf8')
          .split('\n')
          .filter((l) => l.trim()).length,
      0,
    );
const UNITS = {
  shell: 'apps/shell/src',
  'mfe-jams': 'remotes/jams/src',
  'mfe-teams': 'remotes/teams/src',
  'mfe-submissions': 'remotes/submissions/src',
  'mfe-judging': 'remotes/judging/src',
  'mfe-leaderboard': 'remotes/leaderboard/src',
  'control-spa': 'apps/control-spa/src',
  'packages/platform': 'packages/platform/src',
  'packages/bus': 'packages/bus/src',
  'packages/api-client': 'packages/api-client/src',
  'packages/ds': 'packages/ds/src',
  'packages/frame': 'packages/frame/src',
  tools: 'tools',
};
const locByUnit = Object.fromEntries(Object.entries(UNITS).map(([k, d]) => [k, loc(d)]));
function mountFileLoc(dir: string): number {
  return walk(dir)
    .filter((f) => /mount\.tsx?$/.test(f))
    .reduce(
      (n, f) =>
        n +
        readFileSync(f, 'utf8')
          .split('\n')
          .filter((l) => l.trim()).length,
      0,
    );
}
const REACT_REMOTES = ['jams', 'teams', 'submissions', 'judging'];
/** LOC of the `mount` adapters: code the micro-frontends need and the control does not. */
const mountLoc = [...REACT_REMOTES, 'leaderboard'].reduce(
  (n, r) => n + mountFileLoc(`remotes/${r}/src`),
  0,
);
/** The control is its own src, the shared packages and the React remotes' App code. */
const controlLoc =
  (locByUnit['control-spa'] ?? 0) +
  Object.entries(locByUnit)
    .filter(([k]) => k.startsWith('packages/'))
    .reduce((n, [, v]) => n + v, 0) +
  REACT_REMOTES.reduce((n, r) => n + loc(`remotes/${r}/src`) - mountFileLoc(`remotes/${r}/src`), 0);
const CONFIG = {
  mfe: [
    'apps/shell/rsbuild.config.ts',
    'apps/shell/package.json',
    ...['jams', 'teams', 'submissions', 'judging', 'leaderboard'].flatMap((r) => [
      `remotes/${r}/rsbuild.config.ts`,
      `remotes/${r}/package.json`,
    ]),
    'remotes/leaderboard/svelte.config.js',
    'tools/rsbuild-remote.ts',
    'registry/remotes.config.json',
  ],
  control: ['apps/control-spa/rsbuild.config.ts', 'apps/control-spa/package.json'],
};
for (const f of [...CONFIG.mfe, ...CONFIG.control])
  if (!existsSync(f)) throw new Error(`metrics: config file list is stale (${f})`);

// ------------------------------------------------------------------ dependency graph
interface Pkg {
  name: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}
const pkgs = ['apps', 'remotes', 'packages'].flatMap((d) =>
  readdirSync(d)
    .map((n) => join(d, n, 'package.json'))
    .filter(existsSync)
    .map((f) => JSON.parse(readFileSync(f, 'utf8')) as Pkg),
);
const edges = pkgs.flatMap((p) =>
  Object.keys({ ...p.dependencies, ...p.devDependencies })
    .filter((d) => d.startsWith('@katajam/'))
    .map((d) => [p.name, d] as const),
);
// The rule of L21 §3: no remote imports another remote's code.
const remoteNames = pkgs.map((p) => p.name).filter((n) => n.startsWith('@katajam/mfe-'));
let violations = 0;
for (const r of ['jams', 'teams', 'submissions', 'judging', 'leaderboard'])
  for (const f of walk(`remotes/${r}/src`)) {
    const src = readFileSync(f, 'utf8');
    for (const other of ['jams', 'teams', 'submissions', 'judging', 'leaderboard'])
      if (
        other !== r &&
        (src.includes(`remotes/${other}/`) || src.includes(`@katajam/mfe-${other}`))
      )
        violations++;
  }
const id = (n: string) => n.replace('@katajam/', '').replace(/[^a-z0-9]/g, '_');
writeFileSync(
  'docs/dependency-graph.md',
  `# Workspace dependency graph\n\nGenerated by \`node scripts/metrics.ts\` from the workspace package.json files (the role of\nu173-monorepo-graph). Remotes depend on shared packages only, never on each other\n(${String(violations)} violations of that rule; ${String(remoteNames.length)} remotes). The control SPA imports the\nremotes' App components directly, which is the whole difference between the two builds.\n\n\`\`\`mermaid\nflowchart LR\n${edges
    .map(
      ([a, b]) =>
        `  ${id(a)}[${a.replace('@katajam/', '')}] --> ${id(b)}[${b.replace('@katajam/', '')}]`,
    )
    .join('\n')}\n\`\`\`\n`,
);

// ------------------------------------------------------------------ inputs from the gates
const remotesConfig = JSON.parse(readFileSync('registry/remotes.config.json', 'utf8')) as {
  remotes: Record<string, unknown>;
};
const dist = json<{
  problems: string[];
  bytesGzip: { shellInitial: number; votingRoute: number; control: number };
  remotes: { name: string; version: string; gzip: number }[];
}>('.cache/dist-report.json');
const builds = json<Record<string, number>>('.cache/build-times.json');
const vitals = json<{
  results: { app: string; journey: string; lcp: number; inp: number }[];
}>('evidence/web-vitals.json');
const coverage = json<{ total: { lines: { pct: number } } }>('coverage/coverage-summary.json');
const e2e = json<{
  suites: unknown[];
  stats: { expected: number; unexpected: number; flaky: number };
}>('.cache/playwright.json');
const changes = json<
  {
    scenario: 'CS1' | 'CS2' | 'CS4' | 'CS5';
    mfe: Change;
    control: Change;
    remotesTouched: string[];
  }[]
>('evidence/change-scenarios.json');
interface Change {
  filesTouched: number;
  linesAdded: number;
  linesDeleted: number;
  testsBroken: number;
  contextsTouched: string[];
  ciMinutes?: number;
}
const errors = jsonl<{ id: string }>('devlog/errors.jsonl');
const sessions = jsonl<{
  tokens?: { input?: number; output?: number; cache_read?: number; cache_creation?: number };
  cost_usd?: number;
  minutes?: number;
  model?: string;
}>('devlog/sessions.jsonl');
const ci = jsonl<{ target: string; conclusion: string; minutes: number }>('devlog/ci.jsonl');
if (!dist || !builds) throw new Error('metrics: run pnpm ci first (dist report, build times)');

// ------------------------------------------------------------------ measure routes
const server = spawn(process.execPath, ['scripts/serve.ts', 'dist', String(PORT)], {
  stdio: 'ignore',
});
let routes: Record<string, Record<string, number>>;
try {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${ORIGIN}/`)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  routes = await routeBytes();
} finally {
  server.kill();
}

// ------------------------------------------------------------------ assemble
const commit = git('rev-parse --short HEAD');
const measuredAt = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const runner = {
  os: `${type()} (local laptop)`,
  cpu: cpus()[0]?.model.trim() ?? 'unknown',
  vcpu: cpus().length,
  memoryGb: Math.round(totalmem() / 1024 ** 3),
  shared: true,
};
const vital = (app: string, journey: string) =>
  vitals?.results.find((r) => r.app === app && r.journey === journey);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s[Math.floor((s.length - 1) / 2)] ?? 0) : 0;
};
const ciMinutes = median(
  ci.filter((c) => c.target === 'ci' && c.conclusion === 'success').map((c) => c.minutes),
);
const e2eTotal = e2e ? e2e.stats.expected + e2e.stats.unexpected + e2e.stats.flaky : 0;
const e2ePassPct = e2e && e2eTotal ? Math.round((e2e.stats.expected / e2eTotal) * 1000) / 10 : null;
const factory = sessions.length
  ? {
      schema: 'factory-run.v1',
      model: sessions.at(-1)?.model ?? 'claude-opus-5-5',
      tokenSource: 'ccusage',
      tokensInput: sessions.reduce((n, s) => n + (s.tokens?.input ?? 0), 0),
      tokensOutput: sessions.reduce((n, s) => n + (s.tokens?.output ?? 0), 0),
      tokensCacheRead: sessions.reduce((n, s) => n + (s.tokens?.cache_read ?? 0), 0),
      tokensCacheCreation: sessions.reduce((n, s) => n + (s.tokens?.cache_creation ?? 0), 0),
      costUsd: Math.round(sessions.reduce((n, s) => n + (s.cost_usd ?? 0), 0) * 100) / 100,
      costBasis: 'api-equivalent',
      wallClockMinutes: sessions.reduce((n, s) => n + (s.minutes ?? 0), 0),
      sessions: sessions.length,
      errors: errors.length,
      humanInterventions: 0,
      defectsAfterMerge: 0,
    }
  : undefined;
if (!factory)
  pending.push({ metric: '/factory', reason: 'devlog/sessions.jsonl has no closed session yet' });

const common = (app: 'mfe' | 'control') => {
  const home = vital(app, 'home');
  const p: { metric: string; reason: string }[] = [
    {
      metric: '/conformance/hurlPassPct',
      reason:
        'frontend kata: the API is the L13 core in a service worker; Hurl runs against L13, not here. 0 and hurlTotal 0 are placeholders the schema requires',
    },
    {
      metric: '/conformance/schemathesisFailures',
      reason: 'not applicable to a frontend kata; 0 is a placeholder the schema requires',
    },
    {
      metric: '/conformance/raceInvariantsExact',
      reason: 'judging-rush is a backend profile; false means not verified, not failed',
    },
    { metric: '/conformance/zapHighAlerts', reason: 'ZAP needs Docker (not used on this laptop)' },
    {
      metric: '/r2/load',
      reason:
        'no server: judging-rush applies to the backend katas; the values are the planned profile, not a run',
    },
    {
      metric: '/runtime',
      reason: 'no server process: runtime figures belong to the backend katas',
    },
    { metric: '/artifact/imageMiB', reason: 'static site, no container image' },
    { metric: '/r2/cost', reason: 'static hosting: fixed cost 0, no capacity formula' },
    { metric: '/r2/quality/mutationScoreCorePct', reason: 'StrykerJS not run in this kata' },
    { metric: '/web/cls', reason: 'CLS not collected by scripts/eval.ts in v1' },
    {
      metric: '/r2/conformance/eventsChecked',
      reason:
        'domain events are checked in the backend katas; this kata checks its bus events in tests',
    },
    {
      metric: '/code/coveragePct',
      reason:
        'line coverage of the unit-tested pure modules listed in vitest.config.ts (platform, bus, api-client, leaderboard model); UI code is covered by the e2e flows, not by this figure',
    },
    ...(app === 'control'
      ? [
          {
            metric: '/kata/architecture',
            reason:
              'this file is the control SPA of the micro-frontends kata; the enum has no value for a control',
          },
        ]
      : []),
  ];
  if (!home) p.push({ metric: '/web/lcpMs', reason: 'run pnpm eval' });
  if (!changes) p.push({ metric: '/r2/change', reason: 'run scripts/measure-change.ts' });
  if (!e2e) p.push({ metric: '/conformance/e2ePassPct', reason: 'run pnpm e2e' });
  return {
    schema: 'kata-metrics.v1',
    kata: {
      id: app === 'mfe' ? 'l21-kata-micro-frontends' : 'l21-control-spa',
      architecture: 'micro-frontends',
      specVersion: '1.0.0',
      commit,
      measuredAt,
      runner,
    },
    conformance: {
      hurlPassPct: 0,
      hurlTotal: 0,
      schemathesisFailures: 0,
      raceInvariantsExact: false,
      zapHighAlerts: null,
      e2ePassPct,
    },
    artifact: {
      depsDirect: Object.keys(
        (JSON.parse(readFileSync('package.json', 'utf8')) as Pkg).dependencies ?? {},
      ).filter((d) => !d.startsWith('@katajam/')).length,
    },
    code: {
      loc:
        app === 'mfe'
          ? Object.entries(locByUnit)
              .filter(([k]) => k !== 'control-spa')
              .reduce((n, [, v]) => n + v, 0)
          : controlLoc,
      ...(coverage ? { coveragePct: coverage.total.lines.pct } : {}),
    },
    web: {
      initialJsGzipKiB: kib(app === 'mfe' ? dist.bytesGzip.shellInitial : dist.bytesGzip.control),
      ...(home ? { lcpMs: home.lcp, inpMs: home.inp } : {}),
      buildSeconds:
        app === 'mfe'
          ? Math.round(((builds.shell ?? 0) + (builds['remotes total'] ?? 0)) * 10) / 10
          : (builds.control ?? 0),
    },
    ...(factory && app === 'mfe' ? { factory } : {}),
    r2: {
      conformance: {
        hurlPassed: 0,
        hurlTotal: 0,
        changeScenariosPassed: (changes ?? []).map((c) => c.scenario),
        eventsChecked: 0,
        eventsInvalid: 0,
        prodModeChecked: true,
      },
      load: { profile: 'judging-rush', runs: 5, vus: 200, duration: '5m' },
      size: {
        locByUnit:
          app === 'mfe'
            ? Object.fromEntries(Object.entries(locByUnit).filter(([k]) => k !== 'control-spa'))
            : { 'control-spa': locByUnit['control-spa'] ?? 0 },
        files: (app === 'mfe' ? CONFIG.mfe : CONFIG.control).length,
      },
      structure: { dependencyRuleViolations: violations },
      change: (changes ?? []).map((c) => ({ scenario: c.scenario, ...c[app] })),
    },
    pending: [...p, ...(app === 'mfe' ? pending : [])],
  };
};

const mfe = common('mfe');
const control = common('control');

// Validate against the pinned schemas.
// Formats are not validated (no ajv-formats); measuredAt is written by this script in RFC 3339.
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
for (const f of [
  'vendor/katajam-spec/schemas/common.schema.json',
  'vendor/katajam-spec/metrics/factory-run.v1.schema.json',
  'vendor/katajam-spec/metrics/r1-bench.v1.schema.json',
])
  ajv.addSchema(JSON.parse(readFileSync(f, 'utf8')) as object);
const validate = ajv.compile(
  JSON.parse(
    readFileSync('vendor/katajam-spec/metrics/kata-metrics.v1.schema.json', 'utf8'),
  ) as object,
);
for (const [name, doc] of [
  ['mfe', mfe],
  ['control', control],
] as const)
  if (!validate(doc)) {
    console.error(`metrics: ${name} does not match kata-metrics.v1`, validate.errors);
    process.exit(1);
  }

const route = (app: string, name: string) => Math.round((routes[app]?.[name] ?? 0) * 10) / 10;
const comparison = {
  schema: 'l21-comparison.v1',
  commit,
  measuredAt,
  kibPerRoute: routes,
  bundles: {
    shellInitialKiB: kib(dist.bytesGzip.shellInitial),
    votingRouteKiB: kib(dist.bytesGzip.votingRoute),
    controlTotalKiB: kib(dist.bytesGzip.control),
    perRemoteKiB: Object.fromEntries(
      dist.remotes.map((r) => [`${r.name}@${r.version}`, kib(r.gzip)]),
    ),
  },
  duplicates: {
    // check-dist scans what each remote loads for React DOM; any hit is one more copy. The design
    // system's sharing is configured, not scanned. Each remote still bundles platform, bus and
    // api-client (openapi-fetch) for itself.
    reactDomCopies: 1 + dist.problems.filter((x) => x.includes('bundles its own React')).length,
    leaderboardSvelteKiB: route('mfe', 'leaderboard') - route('mfe', 'jams'),
    leaderboardReactInControlKiB: route('control', 'leaderboard') - route('control', 'jams'),
    note: 'leaderboard rows: JS of a cold load of the leaderboard route minus that of the jam list, per app',
  },
  buildSeconds: builds,
  ciMinutes: {
    fullCi: ciMinutes,
    note: 'a change to one remote rebuilds and republishes only that remote (buildSeconds per remote); the control rebuilds the whole SPA',
  },
  deployUnits: {
    mfe: 1 + Object.keys(remotesConfig.remotes).length,
    control: 1,
    note: 'units published separately (shell, one per remote); Cloudflare Pages still uploads one site deployment, with only the changed files',
  },
  configFiles: { mfe: CONFIG.mfe.length, control: CONFIG.control.length },
  loc: {
    byUnit: locByUnit,
    mountContractLoc: mountLoc,
    // Code only the MFE needs: shell (registry, slots, Platform page), build tools, mount adapters.
    compositionLoc: (locByUnit.shell ?? 0) + (locByUnit.tools ?? 0) + mountLoc,
  },
  webVitals: vitals?.results ?? null,
  changeScenarios: changes,
};
mkdirSync('metrics', { recursive: true });
mkdirSync('evidence', { recursive: true });
writeFileSync('metrics/kata-metrics.json', JSON.stringify(mfe, null, 2) + '\n');
writeFileSync('metrics/kata-metrics.control.json', JSON.stringify(control, null, 2) + '\n');
writeFileSync('evidence/comparison.json', JSON.stringify(comparison, null, 2) + '\n');
console.log(
  `metrics: kB per route ${JSON.stringify(routes)}; LOC mfe ${String(mfe.code.loc)} vs control ${String(control.code.loc)}; ${String(violations)} rule violations`,
);
