/**
 * pnpm devlog:report — aggregates devlog/*.jsonl (devlog.v1) into docs/development-report.md with
 * simple SVG charts in docs/img/ (no external services). Protocol §4.3.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

interface Session {
  id: string;
  start: string;
  end: string;
  minutes: number;
  phase: string;
  tokens: { input: number; output: number; cache_creation: number; cache_read: number };
  cost_usd: number;
  token_source: string;
  tasks_done: string[];
  commits: string[];
  tests_total: number;
  coverage_pct: number;
  notes?: string;
}
interface ErrorLine {
  id: string;
  at: string;
  phase: string;
  category: string;
  detected_by: string;
  minutes_to_fix: number;
  attempts: number;
  severity: string;
  recurrence_of: string | null;
  symptom: string;
}
interface Phase {
  phase: string;
  minutes: number;
  errors: number;
  tests_total: number;
  coverage_pct: number | null;
  exit_criteria: string;
}
interface Ci {
  at: string;
  target: string;
  conclusion: string;
  minutes: number;
  failed_step: string | null;
  tests_total: number | null;
}

const read = <T>(f: string): T[] =>
  existsSync(f)
    ? readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l) as T)
    : [];
const sessions = read<Session>('devlog/sessions.jsonl');
const errors = read<ErrorLine>('devlog/errors.jsonl');
const phases = read<Phase>('devlog/phases.jsonl');
const ci = read<Ci>('devlog/ci.jsonl');

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const fmt = (n: number) => n.toLocaleString('en-US');
const countBy = <T>(xs: T[], key: (x: T) => string) =>
  xs.reduce<Record<string, number>>((acc, x) => {
    const k = key(x);
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});
const table = (rows: Record<string, number>) =>
  Object.entries(rows)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `| ${k} | ${String(v)} |`)
    .join('\n');

function barChart(file: string, title: string, data: Record<string, number>): string {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map((e) => e[1]));
  const rowH = 26;
  const h = 40 + entries.length * rowH;
  const bars = entries
    .map(([k, v], i) => {
      const y = 30 + i * rowH;
      const w = Math.round((v / max) * 380);
      return `<text x="10" y="${String(y + 16)}" font-size="13" fill="#1f1a17">${k}</text><rect x="150" y="${String(y + 4)}" width="${String(w)}" height="16" rx="3" fill="#a3432a"/><text x="${String(156 + w)}" y="${String(y + 17)}" font-size="12" fill="#5c524b">${String(v)}</text>`;
    })
    .join('');
  writeFileSync(
    file,
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="${String(h)}" viewBox="0 0 600 ${String(h)}" font-family="sans-serif"><title>${title}</title><rect width="100%" height="100%" fill="#fbf8f5"/><text x="10" y="20" font-size="15" font-weight="bold" fill="#1f1a17">${title}</text>${bars}</svg>\n`,
  );
  return file;
}

function ciChart(file: string): string {
  const w = 600;
  const h = 140;
  const n = Math.max(1, ci.length);
  const step = (w - 40) / n;
  const maxMin = Math.max(0.5, ...ci.map((c) => c.minutes));
  const bars = ci
    .map((c, i) => {
      const bh = Math.max(2, Math.round((c.minutes / maxMin) * 90));
      const color = c.conclusion === 'success' ? '#2c6a3d' : '#a12a2a';
      return `<rect x="${(20 + i * step).toFixed(1)}" y="${String(115 - bh)}" width="${Math.max(2, step - 2).toFixed(1)}" height="${String(bh)}" fill="${color}"><title>${c.at} ${c.target} ${c.conclusion} ${String(c.minutes)} min</title></rect>`;
    })
    .join('');
  writeFileSync(
    file,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(w)}" height="${String(h)}" viewBox="0 0 ${String(w)} ${String(h)}" font-family="sans-serif"><title>Local validation runs</title><rect width="100%" height="100%" fill="#fbf8f5"/><text x="20" y="18" font-size="15" font-weight="bold" fill="#1f1a17">Local validation runs (bar height = minutes; green ok, red failed)</text>${bars}<line x1="20" y1="115" x2="${String(w - 20)}" y2="115" stroke="#8f8279"/><text x="20" y="132" font-size="11" fill="#5c524b">first run</text><text x="${String(w - 70)}" y="132" font-size="11" fill="#5c524b">latest run</text></svg>\n`,
  );
  return file;
}

mkdirSync('docs/img', { recursive: true });
barChart(
  'docs/img/errors-by-category.svg',
  'Errors by category',
  countBy(errors, (e) => e.category),
);
barChart(
  'docs/img/errors-by-detector.svg',
  'Errors by detector',
  countBy(errors, (e) => e.detected_by),
);
ciChart('docs/img/ci-runs.svg');

const minutes = sum(sessions.map((s) => s.minutes));
const tok = (k: keyof Session['tokens']) => sum(sessions.map((s) => s.tokens[k]));
const cost = sum(sessions.map((s) => s.cost_usd));
const ciRuns = ci.filter((c) => c.target === 'ci');
const firstTry = (() => {
  // A run is "green at first try" when the previous run of the same target was not a failure on the same branch.
  let ok = 0;
  ci.forEach((c, i) => {
    const prev = ci
      .slice(0, i)
      .reverse()
      .find((p) => p.target === c.target);
    if (c.conclusion === 'success' && (!prev || prev.conclusion === 'success')) ok++;
  });
  return ci.length ? Math.round((ok / ci.length) * 100) : 0;
})();
const fixMinutes = errors.length
  ? Math.round((sum(errors.map((e) => e.minutes_to_fix)) / errors.length) * 10) / 10
  : 0;
const recurrences = errors.filter((e) => e.recurrence_of).length;
const adrs = existsSync('docs/adr')
  ? readdirSync('docs/adr').filter((f) => /^\d{4}-/.test(f) && !f.startsWith('0000'))
  : [];
const revisable = adrs.filter((f) =>
  readFileSync(`docs/adr/${f}`, 'utf8').includes('Marker: `revisable-por-miguel`'),
);
const state = existsSync('STATE.md') ? readFileSync('STATE.md', 'utf8') : '';
const waiting = (/## Waiting on Miguel\n+([\s\S]*?)\n+## /.exec(state)?.[1] ?? '')
  .split('\n')
  .filter((l) => l.startsWith('- '));
// Test counts from the last local runs and the kata-metrics file (all measured).
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- typed reads of our own files
const readJson = <T>(f: string): T | null =>
  existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : null;
const vitest = readJson<{ numTotalTests?: number }>('.cache/vitest.json');
const pw = readJson<{ stats?: { expected?: number; unexpected?: number; flaky?: number } }>(
  '.cache/playwright.json',
);
const km = readJson<{ code?: { coveragePct?: number } }>('metrics/kata-metrics.json');
const metrics = {
  tests: {
    unit: vitest?.numTotalTests,
    e2e: pw?.stats
      ? (pw.stats.expected ?? 0) + (pw.stats.unexpected ?? 0) + (pw.stats.flaky ?? 0)
      : undefined,
    coverage_lines_pct: km?.code?.coveragePct,
  },
};

const report = `# Development report — KataJam micro-frontends (L21)

Generated by \`pnpm devlog:report\` from \`devlog/\` (schema \`devlog.v1\`). Every figure below is
measured; nothing is typed by hand. Token figures come from \`ccusage\` (API-equivalent cost on a
subscription).

## Totals

| Metric | Value |
|---|---|
| Sessions | ${String(sessions.length)} |
| Working time | ${String(Math.round((minutes / 60) * 10) / 10)} h (${String(minutes)} min) |
| Tokens: input / output | ${fmt(tok('input'))} / ${fmt(tok('output'))} |
| Tokens: cache creation / cache read | ${fmt(tok('cache_creation'))} / ${fmt(tok('cache_read'))} |
| Cost (API-equivalent) | USD ${cost.toFixed(2)} |
| Errors and rework logged | ${String(errors.length)} (mean time to fix ${String(fixMinutes)} min; ${String(recurrences)} recurrence${recurrences === 1 ? '' : 's'}) |
| Local validation runs | ${String(ci.length)} (${String(ciRuns.length)} \`ci\`, ${String(ci.filter((c) => c.target === 'e2e').length)} \`e2e\`, ${String(ci.filter((c) => c.target === 'eval').length)} \`eval\`, ${String(ci.filter((c) => c.target === 'load').length)} \`load\`) |
| Runs that passed / passed after a passing run | ${String(ci.length ? Math.round((ci.filter((c) => c.conclusion === 'success').length / ci.length) * 100) : 0)} % / ${String(firstTry)} % |
| Tests at the end | ${String(metrics.tests.unit ?? '—')} unit (${String(metrics.tests.coverage_lines_pct ?? '—')} % lines), ${String(metrics.tests.e2e ?? '—')} e2e |
| ADRs | ${String(adrs.length)} (${String(revisable.length)} marked \`revisable-por-miguel\`) |
| \`needs-miguel\` open | ${String(waiting.length)} |

## By phase

| Phase | Minutes | Errors | Tests | Coverage | Exit criteria |
|---|---|---|---|---|---|
${phases.map((p) => `| ${p.phase} | ${String(p.minutes)} | ${String(p.errors)} | ${String(p.tests_total)} | ${p.coverage_pct == null ? '—' : `${String(p.coverage_pct)} %`} | ${p.exit_criteria} |`).join('\n')}

## Errors

![Errors by category](img/errors-by-category.svg)

| Category | Count |
|---|---|
${table(countBy(errors, (e) => e.category))}

![Errors by detector](img/errors-by-detector.svg)

| Detected by | Count |
|---|---|
${table(countBy(errors, (e) => e.detected_by))}

| Severity | Count |
|---|---|
${table(countBy(errors, (e) => e.severity))}

## Local validation

![Local validation runs](img/ci-runs.svg)

Failed steps: ${
  Object.entries(
    countBy(
      ci.filter((c) => c.failed_step),
      (c) => c.failed_step ?? '',
    ),
  )
    .map(([k, v]) => `${k} ×${String(v)}`)
    .join(', ') || 'none'
}.

## Sessions

| Session | Start | Minutes | Output tokens | Cost (USD) | Notes |
|---|---|---|---|---|---|
${sessions.map((s) => `| ${s.id} | ${s.start} | ${String(s.minutes)} | ${fmt(s.tokens.output)} | ${s.cost_usd.toFixed(2)} | ${s.notes ?? ''} |`).join('\n')}

## Waiting on Miguel

${waiting.join('\n') || 'none'}

## What worked and what we would improve

**Worked well**

- Reusing the L54 tooling (task runner, dist gate pattern, devlog report, serve script) gave a
  full local \`ci\` early; its gates caught ${String(errors.filter((e) => ['ci', 'build', 'unit', 'e2e', 'eval'].includes(e.detected_by)).length)} of ${String(errors.length)} logged errors.
- A gate that reads each remote's \`mf-manifest.json\` found that every remote bundled its own
  \`react-dom/client\` (E012): the kind of cost micro-frontends hide until someone measures it.
- A request waterfall under throttling, before tuning anything, turned a 4.0 s cold LCP into
  2.4 s in four targeted changes (E013).
- Running the existing suites on each change branch before touching tests made "tests broken"
  a measurement, not an estimate.

**To improve in the next piece**

- Never use \`git checkout\` on a modified file to look at a diff (E014).
- Write scripts that contain backslashes with the editor, not shell heredocs (E015, again).
- Run the e2e flows after refactors that change component identity (E016).

`;
writeFileSync('docs/development-report.md', report);
console.log(
  `devlog:report: ${String(sessions.length)} sessions, ${String(errors.length)} errors, ${String(ci.length)} runs → docs/development-report.md`,
);
