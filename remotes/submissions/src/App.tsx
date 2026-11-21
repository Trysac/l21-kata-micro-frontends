/**
 * mfe-submissions: the team's entry (title, links, AI declaration), its version and late flag.
 * One submission per team (I4); the AI declaration follows the jam's policy (I5, enforced by the
 * core: the form only explains it).
 */
import { useState, type SubmitEvent } from 'react';
import {
  allPages,
  createApi,
  problemMessage,
  type Jam,
  type Submission,
  ProblemError,
} from '@katajam/api-client';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Loading,
  PageTitle,
  TextArea,
  TextField,
  useAsync,
} from '@katajam/ds';
import { myTeam, routePath, type MountContext } from '@katajam/platform';

interface Loaded {
  jam: Jam;
  mine: Submission | null;
}

export default function SubmissionsApp({ ctx }: { ctx: MountContext }) {
  const slug = ctx.params.slug ?? '';
  const teamId = myTeam(slug, ctx.session?.user.id);
  const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
  const state = useAsync<Loaded>(async () => {
    const jam = await api.GET('/api/v1/jams/{slug}', { params: { path: { slug } } });
    if (jam.error) throw new ProblemError(jam.error);
    const submissions = await allPages(async (cursor) => {
      const r = await api.GET('/api/v1/jams/{slug}/submissions', {
        params: { path: { slug }, query: { limit: 100, ...(cursor ? { cursor } : {}) } },
      });
      if (r.error) throw new ProblemError(r.error);
      return r.data;
    });
    return { jam: jam.data, mine: submissions.find((s) => s.teamId === teamId) ?? null };
  }, [slug, teamId]);

  return (
    <div className="kj-stack">
      <PageTitle>Submission</PageTitle>
      {!teamId || ctx.session?.user.role !== 'participant' ? (
        <Alert>
          Join a team first: <a href={routePath('team', { slug })}>go to the team page</a>.
        </Alert>
      ) : state.loading && !state.data ? (
        <Loading />
      ) : state.error || !state.data ? (
        <Alert tone="error">{problemMessage(state.error)}</Alert>
      ) : (
        <SubmissionForm
          ctx={ctx}
          slug={slug}
          teamId={teamId}
          jam={state.data.jam}
          mine={state.data.mine}
          onSaved={state.reload}
        />
      )}
      <p>
        <a href={routePath('jam', { slug })}>Back to the jam</a>
      </p>
    </div>
  );
}

function SubmissionForm({
  ctx,
  slug,
  teamId,
  jam,
  mine,
  onSaved,
}: {
  ctx: MountContext;
  slug: string;
  teamId: string;
  jam: Jam;
  mine: Submission | null;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(mine?.title ?? '');
  const [description, setDescription] = useState(mine?.description ?? '');
  const [buildUrl, setBuildUrl] = useState(mine?.buildUrl ?? '');
  const [sourceUrl, setSourceUrl] = useState(mine?.sourceUrl ?? '');
  const [aiUsed, setAiUsed] = useState(mine?.aiDeclaration.used ?? false);
  const [tools, setTools] = useState((mine?.aiDeclaration.tools ?? []).join(', '));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  async function save(ev: SubmitEvent) {
    ev.preventDefault();
    setBusy(true);
    setMsg(null);
    const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
    const toolList = tools
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const { data, error } = await api.PUT('/api/v1/jams/{slug}/teams/{teamId}/submission', {
      params: { path: { slug, teamId } },
      body: {
        title,
        description,
        buildUrl,
        sourceUrl,
        aiDeclaration: { used: aiUsed, tools: aiUsed ? toolList : [] },
      },
    });
    setBusy(false);
    if (error) {
      setMsg({ tone: 'error', text: problemMessage(error) });
      return;
    }
    setMsg({
      tone: 'success',
      text: `Saved version ${String(data.version)}${data.late ? ' (late)' : ''}.`,
    });
    ctx.bus.emit('katajam:submission-saved', {
      jamSlug: slug,
      submissionId: data.id,
      version: data.version,
    });
    onSaved();
  }

  return (
    <Card title={mine ? `Version ${String(mine.version)}` : 'New submission'}>
      {mine?.late ? <Badge tone="warning">Late</Badge> : null}
      {mine?.status === 'locked' ? <Alert>The submission is locked.</Alert> : null}
      <form className="kj-stack" onSubmit={(e) => void save(e)}>
        <TextField
          label="Game title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <TextArea
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
        />
        <TextField
          label="Build URL"
          type="url"
          value={buildUrl}
          onChange={(e) => setBuildUrl(e.target.value)}
          required
        />
        <TextField
          label="Source URL"
          type="url"
          value={sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
          required
        />
        <fieldset className="kj-stack">
          <legend>AI declaration</legend>
          <p className="kj-hint">
            This jam's AI policy: <strong>{jam.aiPolicy}</strong>.
            {jam.aiPolicy === 'forbidden' ? ' Declaring AI tools will be rejected.' : ''}
          </p>
          <Checkbox
            label="We used AI tools"
            checked={aiUsed}
            onChange={(e) => setAiUsed(e.target.checked)}
          />
          {aiUsed ? (
            <TextField
              label="Tools (comma separated)"
              value={tools}
              onChange={(e) => setTools(e.target.value)}
            />
          ) : null}
        </fieldset>
        {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
        <div className="kj-actions">
          <Button type="submit" variant="primary" busy={busy}>
            Save submission
          </Button>
        </div>
      </form>
    </Card>
  );
}
