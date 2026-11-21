/**
 * Local validation runner (portfolio protocol §3.4; reused from L54). `pnpm <target>` and the
 * pre-push hook both end here, so the devlog line is written the same way on every machine.
 *
 *   node scripts/task.ts ci     format, lint, tokens, types (tsc + svelte-check), unit tests +
 *                               coverage, API types up to date, build, dist checks (CSP, HTML,
 *                               integrity, singletons, budgets), links, platform e2e (isolation,
 *                               integrity, N-1, canary), manifest, dead code, secrets, audit
 *   node scripts/task.ts e2e    every Playwright flow on the MFE and on the control SPA + axe
 *   node scripts/task.ts eval   LCP/INP with 4x CPU and Fast 3G, MFE vs control → evidence/
 *
 * Each run appends one line to devlog/ci.jsonl and stops at the first failing step.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

type Target = 'ci' | 'e2e' | 'eval';
interface Step {
  name: string;
  cmd: string;
  optional?: boolean;
}

const target = process.argv[2] as Target | undefined;
const skipNetwork = process.env.CI_SKIP_NETWORK === '1';
// Project-local Python tools (usd-core, pyyaml, jsonschema); native separators for cmd.exe.
const py = existsSync(join('.tools', 'venv', 'Scripts', 'python.exe'))
  ? join('.tools', 'venv', 'Scripts', 'python.exe')
  : join('.tools', 'venv', 'bin', 'python');

const steps: Record<Target, Step[]> = {
  ci: [
    { name: 'format', cmd: 'prettier --check .' },
    { name: 'lint', cmd: 'eslint . --max-warnings 0' },
    { name: 'tokens', cmd: 'node packages/tokens/build.ts --check' },
    { name: 'types', cmd: 'tsc -p tsconfig.json' },
    { name: 'svelte', cmd: 'svelte-check --workspace remotes/leaderboard --fail-on-warnings' },
    {
      name: 'unit',
      cmd: 'vitest run --coverage --reporter=default --reporter=json --outputFile.json=.cache/vitest.json',
    },
    { name: 'api-types', cmd: 'node scripts/check-api-types.ts' },
    { name: 'build', cmd: 'node scripts/build-all.ts' },
    { name: 'dist', cmd: 'node scripts/check-dist.ts' },
    { name: 'links', cmd: 'node scripts/check-links.ts' },
    // The composition guarantees (broken remote isolated, integrity, N-1, canary) run on every ci
    // and pre-push; the 19 user flows on both apps stay in `pnpm e2e`.
    {
      name: 'platform',
      cmd: 'playwright test e2e/platform.spec.ts --project=mfe --workers=1 --reporter=line',
    },
    { name: 'manifest', cmd: `${py} -I scripts/validate-manifest.py` },
    { name: 'deadcode', cmd: 'knip --no-progress' },
    { name: 'secrets', cmd: 'gitleaks git --no-banner --redact .' },
    ...(skipNetwork ? [] : [{ name: 'audit', cmd: 'pnpm audit --audit-level high' }]),
  ],
  e2e: [
    { name: 'build', cmd: 'node scripts/build-all.ts --if-missing' },
    { name: 'e2e', cmd: 'playwright test --workers=1 --reporter=list,json' },
  ],
  eval: [
    { name: 'build', cmd: 'node scripts/build-all.ts --if-missing' },
    { name: 'eval', cmd: 'node scripts/eval.ts' },
  ],
};

if (!target || !(target in steps)) {
  console.error(`usage: node scripts/task.ts <${Object.keys(steps).join('|')}>`);
  process.exit(2);
}

function git(args: string): string {
  const r = spawnSync(`git ${args}`, { shell: true, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : 'unknown';
}

function isoLima(d: Date): string {
  const shifted = new Date(d.getTime() - 5 * 3600_000);
  return shifted.toISOString().replace(/\.\d{3}Z$/, '-05:00');
}

function testCounts(): { total: number | null; failed: number | null } {
  const files: Record<Target, string | null> = {
    ci: '.cache/vitest.json',
    e2e: '.cache/playwright.json',
    eval: '.cache/eval.json',
  };
  const file = files[target as Target];
  if (!file || !existsSync(file)) return { total: null, failed: null };
  try {
    const j = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    if (typeof j.numTotalTests === 'number')
      return { total: j.numTotalTests, failed: Number(j.numFailedTests ?? 0) };
    const stats = j.stats as { expected?: number; unexpected?: number; flaky?: number } | undefined;
    if (stats) {
      const failed = stats.unexpected ?? 0;
      return { total: (stats.expected ?? 0) + failed + (stats.flaky ?? 0), failed };
    }
    if (typeof j.total === 'number') return { total: j.total, failed: Number(j.failed ?? 0) };
  } catch {
    /* unreadable report: counts stay null */
  }
  return { total: null, failed: null };
}

mkdirSync('.cache', { recursive: true });
const started = Date.now();
let failedStep: string | null = null;
for (const step of steps[target]) {
  const t0 = Date.now();
  console.log(`\n▶ ${target}:${step.name}  ${step.cmd}`);
  const env = { ...process.env };
  if (step.name === 'e2e') {
    env.PLAYWRIGHT_JSON_OUTPUT_NAME = '.cache/playwright.json';
  }
  const r = spawnSync(step.cmd, { shell: true, stdio: 'inherit', env });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (r.status !== 0) {
    console.error(`✗ ${target}:${step.name} failed after ${secs}s`);
    if (!step.optional) {
      failedStep = step.name;
      break;
    }
  } else {
    console.log(`✓ ${target}:${step.name} ${secs}s`);
  }
}

const minutes = Math.round(((Date.now() - started) / 60000) * 100) / 100;
const counts = testCounts();
const line = {
  schema: 'devlog.v1',
  type: 'ci',
  at: isoLima(new Date()),
  branch: git('rev-parse --abbrev-ref HEAD'),
  sha: git('rev-parse --short HEAD'),
  target,
  conclusion: failedStep ? 'failure' : 'success',
  minutes,
  failed_step: failedStep,
  tests_total: counts.total,
  tests_failed: counts.failed,
};
if (process.env.DEVLOG_SKIP !== '1') appendFileSync('devlog/ci.jsonl', JSON.stringify(line) + '\n');
console.log(`\n${failedStep ? '✗' : '✓'} ${target} ${line.conclusion} in ${String(minutes)} min`);
process.exit(failedStep ? 1 : 0);
