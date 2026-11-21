/**
 * @katajam/frame — the application frame shared by the shell and the control SPA, so both offer
 * the same header, sign-in and account pages and the comparison measures only the composition:
 * the core service worker start-up, the layout and the session pages.
 */
import { useState, type SubmitEvent, type ReactNode } from 'react';
import { createApi, problemMessage, ProblemError } from '@katajam/api-client';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Loading,
  PageTitle,
  SelectField,
  TextField,
  useAsync,
} from '@katajam/ds';
import { routePath, saveSession, type Role, type Session } from '@katajam/platform';

export const API_BASE = '/api/v1';

/**
 * Starts the in-browser KataJam core (L13's service worker) and waits until it controls the
 * page, so the first /api/v1 request is answered by it.
 */
const RELOADED = 'katajam-core-reloaded';

export async function startCore(): Promise<void> {
  if (!('serviceWorker' in navigator))
    throw new Error('This browser has no service workers: the demo backend cannot run.');
  await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    // A fresh install claims the page (controllerchange). After a hard reload (Shift+Reload) the
    // worker is already active and never claims it: reload once, normally (code review CR-1).
    const claimed = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        resolve(false);
      }, 4000);
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => {
          clearTimeout(timer);
          resolve(true);
        },
        { once: true },
      );
    });
    if (!claimed) {
      if (sessionStorage.getItem(RELOADED) === '1')
        throw new Error('The demo backend could not take control of this page. Reload it.');
      sessionStorage.setItem(RELOADED, '1');
      location.reload();
      await new Promise(() => undefined);
    }
  }
  sessionStorage.removeItem(RELOADED);
  // Warm the core: its first request loads the demo seed; start that before any screen asks.
  void fetch(`${API_BASE}/jams?limit=1`).catch(() => undefined);
}

export interface NavLink {
  href: string;
  label: string;
  current?: boolean;
}

export function Frame({
  title,
  session,
  links,
  onSignOut,
  children,
  footer,
}: {
  title: string;
  session: Session | null;
  links: NavLink[];
  onSignOut: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <>
      <a className="kj-skip" href="#main">
        Skip to content
      </a>
      <header className="kj-header">
        <div className="kj-container kj-bar">
          <a className="kj-brand" href="#/">
            {title}
          </a>
          <nav aria-label="Main">
            <ul className="kj-nav">
              {links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} aria-current={l.current ? 'page' : undefined}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="kj-user">
            {session ? (
              <>
                <span>
                  {session.user.handle} ({session.user.role})
                </span>
                <Button onClick={onSignOut}>Sign out</Button>
              </>
            ) : (
              <a href={routePath('login')}>Sign in</a>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="kj-container kj-main" tabIndex={-1}>
        {children}
      </main>
      {footer ? <footer className="kj-container kj-footer">{footer}</footer> : null}
    </>
  );
}

/** Demo sign-in: a role and a handle give a demo token (POST /auth/demo-token). */
export function SignIn({ onSignedIn }: { onSignedIn: (s: Session) => void }) {
  const [role, setRole] = useState<Role>('participant');
  // CS2: guest judges weigh more than staff judges.
  const [judgeType, setJudgeType] = useState<'staff' | 'guest'>('staff');
  const [handle, setHandle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(ev: SubmitEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    const api = createApi({ apiBase: API_BASE });
    const { data, error: err } = await api.POST('/api/v1/auth/demo-token', {
      body: role === 'judge' ? { role, handle, judgeType } : { role, handle },
    });
    setBusy(false);
    if (err) {
      setError(problemMessage(err));
      return;
    }
    const s: Session = {
      token: data.accessToken,
      user: {
        id: data.user.id,
        handle: data.user.handle,
        role: data.user.role,
        judgeType: data.user.judgeType ?? null,
      },
    };
    saveSession(s);
    onSignedIn(s);
  }

  return (
    <div className="kj-stack">
      <PageTitle>Sign in</PageTitle>
      <Card title="Demo account">
        <form className="kj-stack" onSubmit={(e) => void submit(e)}>
          <SelectField
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            options={[
              { value: 'participant', label: 'Participant' },
              { value: 'judge', label: 'Judge' },
              { value: 'organizer', label: 'Organizer' },
            ]}
          />
          {role === 'judge' ? (
            <SelectField
              label="Judge type"
              hint="Guest judges weigh more than staff judges in the results."
              value={judgeType}
              onChange={(e) => setJudgeType(e.target.value as 'staff' | 'guest')}
              options={[
                { value: 'staff', label: 'Staff' },
                { value: 'guest', label: 'Guest' },
              ]}
            />
          ) : null}
          <TextField
            label="Handle"
            hint="3–32 characters: lowercase letters, digits or hyphens. The same handle and role give back the same account."
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            pattern="[a-z0-9][a-z0-9-]{2,31}"
            required
          />
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="kj-actions">
            <Button type="submit" variant="primary" busy={busy}>
              Sign in
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

/** CS5 (I9): deleting your own account; ratings stay, under a pseudonym. */
function DeleteAccount({ session, onDeleted }: { session: Session; onDeleted: () => void }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const api = createApi({ apiBase: API_BASE, token: session.token });
    const { error: err } = await api.DELETE('/api/v1/participants/{participantId}', {
      params: { path: { participantId: session.user.id } },
    });
    setBusy(false);
    if (err) {
      setError(problemMessage(err));
      return;
    }
    onDeleted();
  }

  return (
    <Card title="Delete my account">
      <p>
        Your handle is freed and your profile shows a pseudonym. Ratings you cast keep counting;
        this cannot be undone.
      </p>
      <Checkbox
        label="I understand that this cannot be undone"
        checked={sure}
        onChange={(e) => setSure(e.target.checked)}
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div className="kj-actions">
        <Button busy={busy} disabled={!sure} onClick={() => void remove()}>
          Delete my account
        </Button>
      </div>
    </Card>
  );
}

/** The signed-in profile (GET /participants/{id}). */
export function Account({
  session,
  onDeleted,
}: {
  session: Session | null;
  onDeleted: () => void;
}) {
  const profile = useAsync(async () => {
    if (!session) return null;
    const api = createApi({ apiBase: API_BASE, token: session.token });
    const { data, error } = await api.GET('/api/v1/participants/{participantId}', {
      params: { path: { participantId: session.user.id } },
    });
    if (error) throw new ProblemError(error);
    return data;
  }, [session?.user.id]);
  if (!session)
    return (
      <div className="kj-stack">
        <PageTitle>Account</PageTitle>
        <Alert>
          <a href={routePath('login')}>Sign in</a> to see your account.
        </Alert>
      </div>
    );
  return (
    <div className="kj-stack">
      <PageTitle>Account</PageTitle>
      {profile.loading ? <Loading /> : null}
      {profile.error ? <Alert tone="error">{problemMessage(profile.error)}</Alert> : null}
      {profile.data ? (
        <Card title={profile.data.handle}>
          <dl className="kj-dl">
            <dt>Role</dt>
            <dd>{profile.data.role}</dd>
            {session.user.judgeType ? (
              <>
                <dt>Judge type</dt>
                <dd>{session.user.judgeType}</dd>
              </>
            ) : null}
            <dt>Account id</dt>
            <dd>
              <code>{profile.data.id}</code>
            </dd>
          </dl>
        </Card>
      ) : null}
      {profile.data && session.user.role !== 'organizer' ? (
        <DeleteAccount session={session} onDeleted={onDeleted} />
      ) : null}
    </div>
  );
}

export function NotFound() {
  return (
    <div className="kj-stack">
      <PageTitle>Page not found</PageTitle>
      <p>
        <a href={routePath('jams')}>Back to the jams</a>
      </p>
    </div>
  );
}
