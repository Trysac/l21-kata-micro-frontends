/**
 * Cost of each UI change scenario (spec change-scenarios/README.md), from git: the diff of every
 * `change/csN` branch (tags csN-before and csN-after), split by which app the file belongs to.
 *
 *   - both apps: remote App code, shared packages, the e2e flows (the control imports the remote
 *     App components, so a business change edits the same files in both);
 *   - MFE only: shell, `mount` adapters, Svelte leaderboard, remote package versions, registry,
 *     MFE-only tests (platform);
 *   - control only: apps/control-spa and the React leaderboard.
 *
 * Tests broken, remotes touched and shell rebuilds come from the commit trailers written when the
 * existing suites were run on the change before fixing them; CI minutes from devlog/ci.jsonl.
 * Writes evidence/change-scenarios.json (read by scripts/metrics.ts).
 *
 *   node scripts/measure-change.ts
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SCENARIOS = ['CS1', 'CS2', 'CS4', 'CS5'] as const;
const CONTEXT: Record<string, string> = {
  jams: 'jams',
  teams: 'teams',
  submissions: 'submissions',
  judging: 'evaluation',
  leaderboard: 'results',
};
const IGNORED = /^(devlog|evidence|metrics|docs|coverage)\/|\.png$/;

const git = (args: string) => {
  const r = spawnSync('git', args.split(' '), { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args}: ${r.stderr}`);
  return r.stdout.trim();
};

type Side = 'both' | 'mfe' | 'control';
function side(file: string): Side {
  if (file.startsWith('apps/control-spa/')) return 'control';
  // The control renders the leaderboard from the same model (code review CR-12).
  if (file === 'remotes/leaderboard/src/model.ts') return 'both';
  if (
    file.startsWith('apps/shell/') ||
    /^remotes\/[^/]+\/src\/mount\.tsx?$/.test(file) ||
    file.startsWith('remotes/leaderboard/') ||
    /^remotes\/[^/]+\/(package\.json|rsbuild\.config\.ts)$/.test(file) ||
    file.startsWith('registry/') ||
    file.startsWith('tools/') ||
    file === 'e2e/platform.spec.ts'
  )
    return 'mfe';
  return 'both';
}

interface Change {
  filesTouched: number;
  linesAdded: number;
  linesDeleted: number;
  testsBroken: number;
  contextsTouched: string[];
  ciMinutes?: number;
}

const ci = existsSync('devlog/ci.jsonl')
  ? readFileSync('devlog/ci.jsonl', 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(
        (l) =>
          JSON.parse(l) as { branch: string; target: string; conclusion: string; minutes: number },
      )
  : [];

const out = SCENARIOS.map((cs) => {
  // The branch was merged with --no-ff and deleted; its ends are kept as annotated tags.
  const branch = `change/${cs.toLowerCase()}`;
  const base = git(`rev-list -n 1 ${cs.toLowerCase()}-before`);
  const tip = git(`rev-list -n 1 ${cs.toLowerCase()}-after`);
  const rows = git(`diff --numstat ${base} ${tip}`)
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [a, d, f] = l.split('\t');
      return { file: f ?? '', added: Number(a), deleted: Number(d) };
    })
    .filter((r) => !IGNORED.test(r.file));
  const body = git(`log -1 --format=%B ${tip}`);
  const trailer = (k: string) =>
    body
      .split('\n')
      .find((l) => l.startsWith(`${k}: `))
      ?.slice(k.length + 2)
      .trim() ?? '';
  const remotes = trailer('Remotes-Touched')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s !== 'none');
  const shellRebuilt = trailer('Shell-Rebuilt') === 'yes';
  const ciRun = ci
    .filter((c) => c.branch === branch && c.target === 'ci' && c.conclusion === 'success')
    .at(-1);
  const sideOf = (s: Side): Change => {
    const mine = rows.filter((r) => side(r.file) === 'both' || side(r.file) === s);
    const contexts = new Set<string>();
    for (const r of mine) {
      const m = /^remotes\/([^/]+)\//.exec(r.file);
      const ctx = m?.[1] ? CONTEXT[m[1]] : undefined;
      if (ctx) contexts.add(ctx);
    }
    return {
      filesTouched: mine.length,
      linesAdded: mine.reduce((n, r) => n + r.added, 0),
      linesDeleted: mine.reduce((n, r) => n + r.deleted, 0),
      testsBroken: Number(trailer(s === 'mfe' ? 'Tests-Broken-MFE' : 'Tests-Broken-Control')),
      contextsTouched: [...contexts],
      ...(ciRun ? { ciMinutes: ciRun.minutes } : {}),
    };
  };
  return {
    scenario: cs,
    branch,
    before: base.slice(0, 7),
    after: tip.slice(0, 7),
    mfe: sideOf('mfe'),
    control: sideOf('control'),
    remotesTouched: remotes,
    shellRebuilt,
    // What a deploy ships: the MFE republishes only the touched remotes (plus the shell when the
    // frame changed); the control redeploys the whole SPA.
    deploy: {
      mfe: [...remotes.map((r) => `mfe-${r}`), ...(shellRebuilt ? ['shell'] : [])],
      control: ['control-spa'],
    },
    files: rows.map((r) => ({ ...r, side: side(r.file) })),
  };
});

mkdirSync('evidence', { recursive: true });
writeFileSync('evidence/change-scenarios.json', JSON.stringify(out, null, 2) + '\n');
for (const c of out)
  console.log(
    `${c.scenario}: MFE ${String(c.mfe.filesTouched)} files +${String(c.mfe.linesAdded)}/-${String(c.mfe.linesDeleted)}, control ${String(c.control.filesTouched)} files +${String(c.control.linesAdded)}/-${String(c.control.linesDeleted)}; remotes ${c.remotesTouched.join(', ') || 'none'}${c.shellRebuilt ? ' + shell' : ''}`,
  );
