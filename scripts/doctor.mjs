// `make doctor` / `node scripts/doctor.mjs`: explains what is missing, never fails silently.
// Plain JavaScript on purpose: it must run even with an old global Node.
import { existsSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

const checks = [];
function report(good, name, okDetail, fixDetail) {
  checks.push([good ? 'ok' : '!!', name, good ? okDetail : fixDetail]);
}
function sh(cmd) {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

const node = process.versions.node;
const [maj, min] = node.split('.').map(Number);
report(
  maj > 22 || (maj === 22 && min >= 23),
  'node',
  `v${node}`,
  `v${node}: Astro 7 needs >= 22.23; run everything through "corepack pnpm …" (pnpm downloads Node 24 for this project)`,
);
const corepack = sh('corepack --version');
report(
  Boolean(corepack),
  'corepack',
  corepack,
  'missing: install Node from nodejs.org (it ships Corepack)',
);
report(
  existsSync('node_modules'),
  'dependencies',
  'node_modules present',
  'run: corepack pnpm install',
);
report(
  sh('git config core.hooksPath') === '.githooks',
  'pre-push hook',
  'installed',
  'run: corepack pnpm setup:hooks',
);
const gitleaks = sh('gitleaks version');
report(
  Boolean(gitleaks),
  'gitleaks',
  gitleaks,
  'missing: the ci "secrets" step will fail (winget install Gitleaks.Gitleaks)',
);
const venv = existsSync('.tools/venv/Scripts/python.exe') || existsSync('.tools/venv/bin/python');
report(
  venv,
  'python tools (.tools/venv)',
  'usd-core, pyyaml, jsonschema',
  'run: python -m venv .tools/venv && .tools/venv/Scripts/python -m pip install -r requirements-tools.txt',
);
const pw = join(process.env.LOCALAPPDATA ?? join(homedir(), '.cache'), 'ms-playwright');
report(
  existsSync(pw),
  'playwright browsers',
  pw,
  'run: corepack pnpm exec playwright install chromium firefox webkit',
);

const env = existsSync('.env') ? readFileSync('.env', 'utf8') : '';
const envKeys = new Set(
  env
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=.+/.test(l))
    .map((l) => l.slice(0, l.indexOf('='))),
);
for (const k of ['PORTFOLIO_DOMAIN', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) {
  report(
    envKeys.has(k) || Boolean(process.env[k]),
    `deploy: ${k}`,
    'set',
    'not set (only needed for make deploy; see docs/handoff/miguel-checklist.md)',
  );
}
for (const [s, n, d] of checks) console.log(`${s}  ${n.padEnd(34)} ${d}`);
const missing = checks.filter(
  ([s, n]) => s === '!!' && !n.startsWith('deploy:') && n !== 'node',
).length;
console.log(
  missing ? `\n${missing} item(s) to fix for local development.` : '\nLocal development ready.',
);
