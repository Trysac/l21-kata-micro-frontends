/**
 * mfe-teams: create a team (the caller becomes captain), join one with its invite code, see the
 * members, leave. The API has no "my teams" read, so this browser remembers the team id per jam.
 */
import { useState, type SubmitEvent } from 'react';
import { createApi, problemMessage, ProblemError } from '@katajam/api-client';
import { Alert, Button, Card, Loading, PageTitle, TextField, useAsync } from '@katajam/ds';
import { myTeam, routePath, setMyTeam, type MountContext } from '@katajam/platform';

export default function TeamsApp({ ctx }: { ctx: MountContext }) {
  const slug = ctx.params.slug ?? '';
  const [teamId, setTeamId] = useState<string | null>(() => myTeam(slug, ctx.session?.user.id));
  const change = (id: string | null) => {
    setMyTeam(slug, ctx.session?.user.id, id);
    setTeamId(id);
    ctx.bus.emit('katajam:team-changed', { jamSlug: slug, teamId: id });
  };

  if (ctx.session?.user.role !== 'participant')
    return (
      <div className="kj-stack">
        <PageTitle>Team</PageTitle>
        <Alert>Sign in as a participant to form or join a team.</Alert>
      </div>
    );
  return (
    <div className="kj-stack">
      <PageTitle>Team</PageTitle>
      {teamId ? (
        <MyTeam ctx={ctx} teamId={teamId} onLeft={() => change(null)} />
      ) : (
        <NoTeam ctx={ctx} slug={slug} onJoined={change} />
      )}
      <p>
        <a href={routePath('jam', { slug })}>Back to the jam</a>
      </p>
    </div>
  );
}

function NoTeam({
  ctx,
  slug,
  onJoined,
}: {
  ctx: MountContext;
  slug: string;
  onJoined: (id: string) => void;
}) {
  const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);

  async function create(ev: SubmitEvent) {
    ev.preventDefault();
    setBusy('create');
    setError(null);
    const { data, error: err } = await api.POST('/api/v1/jams/{slug}/teams', {
      params: { path: { slug } },
      body: { name },
    });
    setBusy(null);
    if (err) setError(problemMessage(err));
    else onJoined(data.id);
  }

  async function join(ev: SubmitEvent) {
    ev.preventDefault();
    const me = ctx.session?.user.id;
    if (!me) return;
    setBusy('join');
    setError(null);
    const teamId = code.trim();
    const { error: err } = await api.POST('/api/v1/teams/{teamId}/members', {
      params: { path: { teamId } },
      body: { participantId: me },
    });
    setBusy(null);
    if (err) setError(problemMessage(err));
    else onJoined(teamId);
  }

  return (
    <>
      <Card title="Form a team">
        <form className="kj-stack" onSubmit={(e) => void create(e)}>
          <TextField
            label="Team name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div className="kj-actions">
            <Button type="submit" variant="primary" busy={busy === 'create'}>
              Create team
            </Button>
          </div>
        </form>
      </Card>
      <Card title="Join a team">
        <form className="kj-stack" onSubmit={(e) => void join(e)}>
          <TextField
            label="Invite code"
            hint="Ask your captain for the team's invite code."
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <div className="kj-actions">
            <Button type="submit" busy={busy === 'join'}>
              Join team
            </Button>
          </div>
        </form>
      </Card>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </>
  );
}

function MyTeam({
  ctx,
  teamId,
  onLeft,
}: {
  ctx: MountContext;
  teamId: string;
  onLeft: () => void;
}) {
  const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
  const team = useAsync(async () => {
    const { data, error } = await api.GET('/api/v1/teams/{teamId}', {
      params: { path: { teamId } },
    });
    if (error) throw new ProblemError(error);
    return data;
  }, [teamId]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function leave() {
    const me = ctx.session?.user.id;
    if (!me) return;
    setBusy(true);
    const { error: err } = await api.DELETE('/api/v1/teams/{teamId}/members/{participantId}', {
      params: { path: { teamId, participantId: me } },
    });
    setBusy(false);
    if (err) setError(problemMessage(err));
    else onLeft();
  }

  if (team.loading && !team.data) return <Loading />;
  if (team.error || !team.data)
    return <Alert tone="error">{problemMessage(team.error, 'Team not found.')}</Alert>;
  const t = team.data;
  return (
    <Card
      title={t.name}
      actions={
        <Button variant="danger" busy={busy} onClick={() => void leave()}>
          Leave team
        </Button>
      }
    >
      <p>
        Invite code: <code>{t.id}</code>
      </p>
      <h3>Members</h3>
      <ul aria-label="Members">
        {t.members.map((m) => (
          <li key={m.participantId}>
            {m.handle}
            {m.participantId === t.captainId ? ' (captain)' : ''}
          </li>
        ))}
      </ul>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </Card>
  );
}
