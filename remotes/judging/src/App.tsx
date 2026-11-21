/**
 * mfe-judging: the jam's submissions and the caller's rating per criterion (1–5), withdraw a
 * rating, declare a conflict of interest. Two published UIs share this code: 1.x scores with a
 * select per criterion, 2.x with radio "stars" (the canary of the demo registry). The core
 * enforces I6 (no self-rating, conflicts, one rating per pair); the UI shows its answers.
 */
import { useState } from 'react';
import {
  allPages,
  createApi,
  problemMessage,
  type Jam,
  type Submission,
  ProblemError,
} from '@katajam/api-client';
import { Alert, Badge, Button, Card, Loading, PageTitle, SelectField, useAsync } from '@katajam/ds';
import { routePath, type MountContext } from '@katajam/platform';

declare const __JUDGING_UI__: 'select' | 'stars';
declare const __REMOTE_VERSION__: string;

/** Build-time variant (rsbuild `source.define`); the control SPA always uses the current UI. */
export const JUDGING_UI: 'select' | 'stars' =
  typeof __JUDGING_UI__ === 'string' ? __JUDGING_UI__ : 'stars';
export const JUDGING_VERSION: string =
  typeof __REMOTE_VERSION__ === 'string' ? __REMOTE_VERSION__ : 'dev';

export default function JudgingApp({ ctx }: { ctx: MountContext }) {
  const slug = ctx.params.slug ?? '';
  const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
  const state = useAsync(async () => {
    const jam = await api.GET('/api/v1/jams/{slug}', { params: { path: { slug } } });
    if (jam.error) throw new ProblemError(jam.error);
    const submissions = await allPages(async (cursor) => {
      const r = await api.GET('/api/v1/jams/{slug}/submissions', {
        params: { path: { slug }, query: { limit: 100, ...(cursor ? { cursor } : {}) } },
      });
      if (r.error) throw new ProblemError(r.error);
      return r.data;
    });
    return { jam: jam.data, submissions };
  }, [slug, ctx.session?.token]);
  const [selected, setSelected] = useState<string | null>(null);

  const loaded = state.data;
  const canRate =
    ctx.session && (ctx.session.user.role === 'judge' || ctx.session.user.role === 'participant');
  return (
    <div className="kj-stack" data-judging-ui={JUDGING_UI} data-remote-version={JUDGING_VERSION}>
      <PageTitle>Judging</PageTitle>
      {!canRate ? <Alert>Sign in as a judge or a participant to rate entries.</Alert> : null}
      {state.loading && !state.data ? <Loading /> : null}
      {state.error ? <Alert tone="error">{problemMessage(state.error)}</Alert> : null}
      {loaded ? (
        <>
          {loaded.jam.phase !== 'judging' ? (
            <Alert>Ratings open when the jam reaches the judging phase.</Alert>
          ) : null}
          <ul className="kj-grid" aria-label="Submissions">
            {loaded.submissions.map((s) => (
              <li key={s.id}>
                <Card title={s.title}>
                  <p>
                    {s.teamName} {s.aiDeclaration.used ? <Badge>AI used</Badge> : null}{' '}
                    {s.late ? <Badge tone="warning">Late</Badge> : null}
                  </p>
                  {canRate ? (
                    <Button onClick={() => setSelected(s.id)} aria-expanded={selected === s.id}>
                      Rate {s.title}
                    </Button>
                  ) : null}
                  {selected === s.id ? (
                    <RatingForm ctx={ctx} jam={loaded.jam} submission={s} />
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p>
        <a href={routePath('jam', { slug })}>Back to the jam</a>
      </p>
    </div>
  );
}

function RatingForm({
  ctx,
  jam,
  submission,
}: {
  ctx: MountContext;
  jam: Jam;
  submission: Submission;
}) {
  const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
  // CS1: the reserved ai-usage criterion applies only when the submission declares AI use.
  const criteria = jam.criteria.filter(
    (c) => c.key !== 'ai-usage' || submission.aiDeclaration.used,
  );
  const existing = useAsync(async () => {
    const { data, error, response } = await api.GET(
      '/api/v1/submissions/{submissionId}/ratings/me',
      {
        params: { path: { submissionId: submission.id } },
      },
    );
    if (response.status === 404) return null;
    if (error) throw new ProblemError(error);
    return data;
  }, [submission.id]);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const value = (key: string) => scores[key] ?? existing.data?.scores[key] ?? 3;

  async function save() {
    setBusy(true);
    const body = { scores: Object.fromEntries(criteria.map((c) => [c.key, value(c.key)])) };
    const { error } = await api.PUT('/api/v1/submissions/{submissionId}/ratings/me', {
      params: { path: { submissionId: submission.id } },
      body,
    });
    setBusy(false);
    if (error) {
      setMsg({ tone: 'error', text: problemMessage(error) });
      return;
    }
    setMsg({ tone: 'success', text: `Rating saved for ${submission.title}.` });
    ctx.bus.emit('katajam:rating-cast', { jamSlug: jam.slug, submissionId: submission.id });
    existing.reload();
  }

  async function withdraw() {
    setBusy(true);
    const { error } = await api.DELETE('/api/v1/submissions/{submissionId}/ratings/me', {
      params: { path: { submissionId: submission.id } },
    });
    setBusy(false);
    setMsg(
      error
        ? { tone: 'error', text: problemMessage(error) }
        : { tone: 'success', text: 'Rating withdrawn.' },
    );
    if (!error) existing.reload();
  }

  async function conflict() {
    setBusy(true);
    const { error } = await api.POST('/api/v1/conflicts', {
      body: { submissionId: submission.id, reason: 'Declared in the judging UI' },
    });
    setBusy(false);
    setMsg(
      error
        ? { tone: 'error', text: problemMessage(error) }
        : { tone: 'success', text: 'Conflict of interest declared.' },
    );
  }

  return (
    <div className="kj-stack">
      <div className="kj-scores">
        {criteria.map((c) =>
          JUDGING_UI === 'stars' ? (
            <fieldset key={c.key} className="kj-stars">
              <legend>
                {c.name} (×{c.weight})
                <span className="kj-stars__value" aria-hidden="true">
                  {value(c.key)} / 5
                </span>
              </legend>
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className={n <= value(c.key) ? 'is-on' : undefined}>
                  <input
                    type="radio"
                    className="visually-hidden"
                    name={`${submission.id}-${c.key}`}
                    value={n}
                    checked={value(c.key) === n}
                    onChange={() => setScores((s) => ({ ...s, [c.key]: n }))}
                  />
                  <span aria-hidden="true">★</span>
                  <span className="visually-hidden">
                    {n} of 5 for {c.name}
                  </span>
                </label>
              ))}
            </fieldset>
          ) : (
            <SelectField
              key={c.key}
              label={`${c.name} (×${String(c.weight)})`}
              value={String(value(c.key))}
              onChange={(e) => setScores((s) => ({ ...s, [c.key]: Number(e.target.value) }))}
              options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }))}
            />
          ),
        )}
      </div>
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      <div className="kj-actions">
        <Button variant="primary" busy={busy || existing.loading} onClick={() => void save()}>
          Save rating
        </Button>
        {existing.data ? (
          <Button busy={busy} onClick={() => void withdraw()}>
            Withdraw rating
          </Button>
        ) : null}
        <Button busy={busy} onClick={() => void conflict()}>
          Declare conflict
        </Button>
      </div>
    </div>
  );
}
