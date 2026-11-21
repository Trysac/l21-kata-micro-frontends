/**
 * mfe-jams: jam list, jam page (phases, theme, schedule, criteria) and the organizer's controls
 * (create a jam, advance its phase). Talks only to the API and the URL; knows no other remote.
 */
import { useState, type SubmitEvent } from 'react';
import { createApi, nextPhase, problemMessage, type Jam, ProblemError } from '@katajam/api-client';
import {
  Alert,
  Badge,
  Button,
  Card,
  Loading,
  PageTitle,
  Checkbox,
  SelectField,
  TextField,
  useAsync,
} from '@katajam/ds';
import { routePath, type MountContext } from '@katajam/platform';

const PHASE_LABEL: Record<Jam['phase'], string> = {
  draft: 'Draft',
  registration: 'Registration',
  running: 'Running',
  submissions_closed: 'Submissions closed',
  judging: 'Judging',
  results: 'Results',
  archived: 'Archived',
};

export function phaseLabel(p: Jam['phase']): string {
  return PHASE_LABEL[p];
}

const AI_POLICY_LABEL: Record<Jam['aiPolicy'], string> = {
  allowed: 'Allowed',
  disclosed: 'Allowed if disclosed',
  forbidden: 'Forbidden',
};

const WHEN = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

/** "9 Mar 2027, 00:00 UTC": the API's instants, readable and unambiguous. */
export function formatInstant(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${WHEN.format(d)} UTC`;
}

export default function JamsApp({ ctx }: { ctx: MountContext }) {
  return ctx.params.slug ? <JamPage ctx={ctx} slug={ctx.params.slug} /> : <JamList ctx={ctx} />;
}

function JamList({ ctx }: { ctx: MountContext }) {
  const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
  const jams = useAsync(async () => {
    const { data, error } = await api.GET('/api/v1/jams', { params: { query: { limit: 50 } } });
    if (error) throw new ProblemError(error);
    return data.data;
  }, [ctx.session?.token]);
  return (
    <div className="kj-stack">
      <PageTitle>Jams</PageTitle>
      <p className="kj-lead">
        Open a jam to see its schedule, teams, submissions and leaderboard. To take part, pick a
        participant, judge or organizer on <a href={routePath('login')}>the sign-in page</a>: demo
        accounts, no password.
      </p>
      {jams.loading ? <Loading /> : null}
      {jams.error ? <Alert tone="error">{problemMessage(jams.error)}</Alert> : null}
      {jams.data ? (
        <ul className="kj-grid" aria-label="Jams">
          {jams.data.map((j) => (
            <li key={j.id}>
              <Card title={j.title}>
                <p>
                  <Badge tone="accent">{phaseLabel(j.phase)}</Badge>
                </p>
                <a href={routePath('jam', { slug: j.slug })}>Open {j.title}</a>
              </Card>
            </li>
          ))}
        </ul>
      ) : null}
      {ctx.session?.user.role === 'organizer' ? (
        <CreateJam ctx={ctx} onCreated={jams.reload} />
      ) : null}
    </div>
  );
}

/** Demo clock of the in-browser core is 2027-03-20; these defaults keep a new jam's windows open. */
export const DEFAULT_SCHEDULE = {
  startsAt: '2027-04-01T09:00:00Z',
  submissionDeadline: '2027-04-03T21:00:00Z',
  judgingEndsAt: '2027-04-10T21:00:00Z',
};

function CreateJam({ ctx, onCreated }: { ctx: MountContext; onCreated: () => void }) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [theme, setTheme] = useState('');
  const [maxTeamSize, setMaxTeamSize] = useState('4');
  const [aiPolicy, setAiPolicy] = useState<Jam['aiPolicy']>('disclosed');
  // CS1: an extra criterion rated only on submissions that declare AI use.
  const [aiUsage, setAiUsage] = useState(false);
  // CS2: weight of each judge type in the results.
  const [staffWeight, setStaffWeight] = useState('2');
  const [guestWeight, setGuestWeight] = useState('3');
  const [aiUsageWeight, setAiUsageWeight] = useState('3');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(ev: SubmitEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
    const { data, error: err } = await api.POST('/api/v1/jams', {
      body: {
        slug,
        title,
        theme,
        timeZone: 'America/Lima',
        maxTeamSize: Number(maxTeamSize),
        aiPolicy,
        graceMinutes: 30,
        minRatings: 1,
        judgeWeight: Number(staffWeight),
        judgeWeights: { staff: Number(staffWeight), guest: Number(guestWeight) },
        criteria: [
          { key: 'fun', name: 'Fun', weight: 2 },
          { key: 'theme', name: 'Theme', weight: 1 },
        ],
        schedule: DEFAULT_SCHEDULE,
        ...(aiUsage && aiPolicy !== 'forbidden'
          ? { aiUsageCriterion: { enabled: true, weight: Number(aiUsageWeight) } }
          : {}),
      },
    });
    setBusy(false);
    if (err) {
      setError(problemMessage(err));
      return;
    }
    setDone(`Jam “${data.title}” created.`);
    onCreated();
    ctx.navigate(routePath('jam', { slug: data.slug }));
  }

  return (
    <Card title="Create a jam">
      <form className="kj-stack" onSubmit={(e) => void submit(e)}>
        <TextField
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <TextField
          label="Slug"
          hint="Lowercase letters, digits and hyphens; it becomes the address of the jam."
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          pattern="[a-z0-9][a-z0-9-]{1,62}[a-z0-9]"
          required
        />
        <TextField
          label="Theme (hidden until the jam runs)"
          value={theme}
          onChange={(e) => setTheme(e.target.value)}
          required
        />
        <TextField
          label="Maximum team size"
          type="number"
          min={1}
          max={10}
          value={maxTeamSize}
          onChange={(e) => setMaxTeamSize(e.target.value)}
        />
        <SelectField
          label="AI policy"
          value={aiPolicy}
          onChange={(e) => setAiPolicy(e.target.value as Jam['aiPolicy'])}
          options={[
            { value: 'allowed', label: 'Allowed' },
            { value: 'disclosed', label: 'Allowed if disclosed' },
            { value: 'forbidden', label: 'Forbidden' },
          ]}
        />
        <TextField
          label="Weight of staff judges"
          type="number"
          min={1}
          max={10}
          value={staffWeight}
          onChange={(e) => setStaffWeight(e.target.value)}
        />
        <TextField
          label="Weight of guest judges"
          type="number"
          min={1}
          max={10}
          value={guestWeight}
          onChange={(e) => setGuestWeight(e.target.value)}
        />
        <Checkbox
          label="Add an AI usage criterion (rated only on submissions that declare AI use)"
          checked={aiUsage}
          disabled={aiPolicy === 'forbidden'}
          onChange={(e) => setAiUsage(e.target.checked)}
        />
        {aiUsage && aiPolicy !== 'forbidden' ? (
          <TextField
            label="Weight of the AI usage criterion"
            type="number"
            min={1}
            max={10}
            value={aiUsageWeight}
            onChange={(e) => setAiUsageWeight(e.target.value)}
          />
        ) : null}
        {error ? <Alert tone="error">{error}</Alert> : null}
        {done ? <Alert tone="success">{done}</Alert> : null}
        <div className="kj-actions">
          <Button type="submit" variant="primary" busy={busy}>
            Create jam
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** CS4: the owner extends the submission deadline; later phases shift with it. */
function ExtendDeadline({
  ctx,
  slug,
  onExtended,
}: {
  ctx: MountContext;
  slug: string;
  onExtended: () => void;
}) {
  const [amount, setAmount] = useState('2');
  const [unit, setUnit] = useState<'hours' | 'days'>('hours');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  async function submit(ev: SubmitEvent) {
    ev.preventDefault();
    setBusy(true);
    const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
    const n = Number(amount);
    const { error } = await api.POST('/api/v1/jams/{slug}/deadline-extensions', {
      params: { path: { slug } },
      body: { extendBy: unit === 'hours' ? { hours: n } : { days: n }, reason },
    });
    setBusy(false);
    if (error) {
      setMsg({ tone: 'error', text: problemMessage(error) });
      return;
    }
    setMsg({ tone: 'success', text: `Deadline extended by ${amount} ${unit}.` });
    onExtended();
  }

  return (
    <form className="kj-stack" onSubmit={(e) => void submit(e)}>
      <TextField
        label="Extend the deadline by"
        type="number"
        min={1}
        max={14}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        required
      />
      <SelectField
        label="Unit"
        hint="Days keep the wall-clock time in the jam's time zone, across daylight saving changes."
        value={unit}
        onChange={(e) => setUnit(e.target.value as 'hours' | 'days')}
        options={[
          { value: 'hours', label: 'Hours' },
          { value: 'days', label: 'Days' },
        ]}
      />
      <TextField
        label="Reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        required
      />
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      <div className="kj-actions">
        <Button type="submit" busy={busy}>
          Extend deadline
        </Button>
      </div>
    </form>
  );
}

function JamPage({ ctx, slug }: { ctx: MountContext; slug: string }) {
  const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
  const jam = useAsync(async () => {
    const { data, error } = await api.GET('/api/v1/jams/{slug}', { params: { path: { slug } } });
    if (error) throw new ProblemError(error);
    return data;
  }, [slug, ctx.session?.token]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  if (jam.loading && !jam.data) return <Loading />;
  if (jam.error || !jam.data)
    return <Alert tone="error">{problemMessage(jam.error, 'Jam not found.')}</Alert>;
  const j = jam.data;
  const next = nextPhase(j.phase);
  const isOwner = ctx.session?.user.role === 'organizer' && ctx.session.user.id === j.ownerId;

  async function advance() {
    if (!next) return;
    setBusy(true);
    const { error } = await api.POST('/api/v1/jams/{slug}/phase-transitions', {
      params: { path: { slug } },
      body: { to: next },
    });
    setBusy(false);
    if (error) setMsg({ tone: 'error', text: problemMessage(error) });
    else {
      setMsg({ tone: 'success', text: `Phase advanced to ${phaseLabel(next)}.` });
      jam.reload();
    }
  }

  return (
    <div className="kj-stack">
      <PageTitle>{j.title}</PageTitle>
      <p>
        <Badge tone="accent">{phaseLabel(j.phase)}</Badge>
      </p>
      <Card title="About this jam">
        <dl className="kj-dl">
          <dt>Theme</dt>
          <dd>{j.theme ?? 'Hidden until the jam is running'}</dd>
          <dt>Team size</dt>
          <dd>Up to {j.maxTeamSize}</dd>
          <dt>AI policy</dt>
          <dd>{AI_POLICY_LABEL[j.aiPolicy]}</dd>
          <dt>Starts</dt>
          <dd>{formatInstant(j.schedule.startsAt)}</dd>
          <dt>Submission deadline</dt>
          <dd>
            {formatInstant(j.schedule.submissionDeadline)} (+{j.graceMinutes} min grace)
          </dd>
          <dt>Judging ends</dt>
          <dd>{formatInstant(j.schedule.judgingEndsAt)}</dd>
          {j.extensions?.length ? (
            <>
              <dt>Extensions</dt>
              <dd>
                {j.extensions
                  .map((x) => {
                    const by = Object.entries(x.extendBy)
                      .map(([k, v]) => `${String(v)} ${k}`)
                      .join(' ');
                    return `+${by}: ${x.reason}`;
                  })
                  .join('; ')}
              </dd>
            </>
          ) : null}
          <dt>Judge weights</dt>
          <dd>
            {j.judgeWeights
              ? `Staff ×${String(j.judgeWeights.staff)}, guest ×${String(j.judgeWeights.guest)}`
              : `×${String(j.judgeWeight)}`}
          </dd>
          <dt>Criteria</dt>
          <dd>
            {j.criteria.map((c) => `${c.name} ×${String(c.weight)}`).join(', ')}
            {j.aiUsageCriterion?.enabled ? ' (AI usage only for submissions that used AI)' : ''}
          </dd>
        </dl>
      </Card>
      <nav aria-label="Jam sections" className="kj-sections">
        <ul>
          <li>
            <a href={routePath('team', { slug })}>Team</a>
          </li>
          <li>
            <a href={routePath('submission', { slug })}>Submission</a>
          </li>
          <li>
            <a href={routePath('judging', { slug })}>Judging</a>
          </li>
          <li>
            <a href={routePath('leaderboard', { slug })}>Leaderboard</a>
          </li>
        </ul>
      </nav>
      {isOwner && next ? (
        <Card title="Organizer">
          <Button variant="primary" busy={busy} onClick={() => void advance()}>
            Advance to {phaseLabel(next)}
          </Button>
          {j.phase === 'registration' || j.phase === 'running' ? (
            <ExtendDeadline ctx={ctx} slug={slug} onExtended={jam.reload} />
          ) : null}
        </Card>
      ) : null}
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
    </div>
  );
}
