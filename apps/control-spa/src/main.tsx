/**
 * Control (L21 §2): the same screens as the micro-frontends, built as one modular React SPA with
 * lazy routes. It imports each remote's App component directly (no federation, no registry) and
 * renders the leaderboard with React instead of Svelte, so what differs is only the composition.
 */
import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBus } from '@katajam/bus';
import { Alert, Button, Loading, PageTitle } from '@katajam/ds';
import { Account, API_BASE, Frame, NotFound, SignIn, startCore } from '@katajam/frame';
import '@katajam/frame/frame.css';
import {
  loadSession,
  parseRoute,
  routePath,
  saveSession,
  type MountContext,
  type Route,
  type Session,
} from '@katajam/platform';

const Jams = lazy(() => import('../../../remotes/jams/src/App'));
const Teams = lazy(() => import('../../../remotes/teams/src/App'));
const Submissions = lazy(() => import('../../../remotes/submissions/src/App'));
const Judging = lazy(() => import('../../../remotes/judging/src/App'));
const Leaderboard = lazy(() => import('./Leaderboard'));

const bus = createBus(window);

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseRoute(location.hash));
    };
    window.addEventListener('hashchange', on);
    return () => {
      window.removeEventListener('hashchange', on);
    };
  }, []);
  return route;
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="kj-stack">
        <PageTitle>This part of the app is unavailable</PageTitle>
        <Alert tone="error">
          Something went wrong on this page. The rest of the app still works.
        </Alert>
        <div className="kj-actions">
          <Button variant="primary" onClick={() => this.setState({ failed: false })}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
}

function App() {
  const route = useRoute();
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const navigate = useCallback((path: string) => {
    location.hash = path.replace(/^#/, '');
  }, []);
  const slug = route.params.slug;
  const ctx: MountContext = {
    apiBase: API_BASE,
    session,
    params: route.params,
    navigate,
    bus,
    lang: 'en',
  };
  const links = [
    { href: routePath('jams'), label: 'Jams', current: route.name === 'jams' },
    ...(slug
      ? [
          { href: routePath('jam', { slug }), label: 'Jam', current: route.name === 'jam' },
          { href: routePath('team', { slug }), label: 'Team', current: route.name === 'team' },
          {
            href: routePath('submission', { slug }),
            label: 'Submission',
            current: route.name === 'submission',
          },
          {
            href: routePath('judging', { slug }),
            label: 'Judging',
            current: route.name === 'judging',
          },
          {
            href: routePath('leaderboard', { slug }),
            label: 'Leaderboard',
            current: route.name === 'leaderboard',
          },
        ]
      : []),
    { href: routePath('account'), label: 'Account', current: route.name === 'account' },
  ];
  const key = `${route.name}:${slug ?? ''}:${session?.token ?? ''}`;
  let page: ReactNode;
  switch (route.name) {
    case 'jams':
    case 'jam':
      page = <Jams ctx={ctx} />;
      break;
    case 'team':
      page = <Teams ctx={ctx} />;
      break;
    case 'submission':
      page = <Submissions ctx={ctx} />;
      break;
    case 'judging':
      page = <Judging ctx={ctx} />;
      break;
    case 'leaderboard':
      page = <Leaderboard ctx={ctx} />;
      break;
    case 'login':
      page = (
        <SignIn
          onSignedIn={(s) => {
            setSession(s);
            navigate(routePath('jams'));
          }}
        />
      );
      break;
    case 'account':
      page = (
        <Account
          session={session}
          onDeleted={() => {
            saveSession(null);
            setSession(null);
            navigate(routePath('jams'));
          }}
        />
      );
      break;
    default:
      page = <NotFound />;
  }
  return (
    <Frame
      title="KataJam · control SPA"
      session={session}
      links={links}
      onSignOut={() => {
        saveSession(null);
        setSession(null);
        navigate(routePath('jams'));
      }}
      footer={
        <p>
          Control: the same screens as one modular React SPA with lazy routes. The backend is the
          L13 core running in a service worker.
        </p>
      }
    >
      <Boundary key={key}>
        <Suspense fallback={<Loading label="Loading this part of the app…" />}>
          <div className="kj-slot">{page}</div>
        </Suspense>
      </Boundary>
    </Frame>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
startCore().then(
  () => {
    root.render(<App />);
  },
  (err: unknown) => {
    const p = document.createElement('p');
    p.setAttribute('role', 'alert');
    p.textContent = `The app could not start: ${err instanceof Error ? err.message : String(err)}`;
    document.getElementById('root')?.replaceChildren(p);
  },
);
