/**
 * The shell (L21 §2): navigation, demo session, layout, remote registry and error boundaries.
 * Each route is rendered by one remote through its `mount(el, ctx)`; when a remote fails to load
 * or crashes, the slot shows an accessible fallback with a retry and the rest keeps working.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createBus } from '@katajam/bus';
import { Alert, Badge, Button, Card, Loading, PageTitle, SelectField } from '@katajam/ds';
import { Account, API_BASE, Frame, NotFound, SignIn } from '@katajam/frame';
import {
  canaryBucket,
  loadSession,
  parseOverrides,
  parseRoute,
  ROUTE_REMOTE,
  routePath,
  saveSession,
  type MountContext,
  type RemoteName,
  type Route,
  type Session,
} from '@katajam/platform';
import { loadMount, storeOverrides, storedOverrides, type Picked } from './registry';

const bus = createBus(window, (type) => {
  console.warn(`bus: dropped an invalid ${type} event`);
});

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

export function Shell({
  registry,
  sessionId,
}: {
  registry: Map<RemoteName, Picked>;
  sessionId: string;
}) {
  const route = useRoute();
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const navigate = useCallback((path: string) => {
    location.hash = path.replace(/^#/, '');
  }, []);
  const slug = route.params.slug;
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
    { href: routePath('platform'), label: 'Platform', current: route.name === 'platform' },
  ];
  const remote = ROUTE_REMOTE[route.name];
  // Versions pinned by ?mfe= or the Platform page are always visible (security review SR-5: a
  // shared link must not silently keep someone on an older version).
  const pinned = Object.entries({ ...storedOverrides(), ...parseOverrides(location.search) }).map(
    ([name, version]) => `mfe-${name}@${version}`,
  );
  return (
    <Frame
      title="KataJam · micro-frontends"
      session={session}
      links={links}
      onSignOut={() => {
        saveSession(null);
        setSession(null);
        navigate(routePath('jams'));
      }}
      footer={
        <p>
          Shell + five remotes composed at run time with Module Federation 2. The backend is the L13
          core running in a service worker.
        </p>
      }
    >
      {pinned.length ? (
        <Alert>
          This tab runs pinned versions: {pinned.join(', ')}.{' '}
          <a href={routePath('platform')}>Change them on the Platform page</a>.
        </Alert>
      ) : null}
      {remote ? (
        <RemoteSlot
          key={`${remote}:${slug ?? ''}:${session?.token ?? ''}`}
          picked={registry.get(remote)}
          ctx={{ apiBase: API_BASE, session, params: route.params, navigate, bus, lang: 'en' }}
        />
      ) : route.name === 'login' ? (
        <SignIn
          onSignedIn={(s) => {
            setSession(s);
            navigate(routePath('jams'));
          }}
        />
      ) : route.name === 'account' ? (
        <Account
          session={session}
          onDeleted={() => {
            saveSession(null);
            setSession(null);
            navigate(routePath('jams'));
          }}
        />
      ) : route.name === 'platform' ? (
        <Platform registry={registry} sessionId={sessionId} />
      ) : (
        <NotFound />
      )}
    </Frame>
  );
}

/** Mounts one remote into a div; load errors and crashes show a fallback with a retry. */
function RemoteSlot({ picked, ctx }: { picked: Picked | undefined; ctx: MountContext }) {
  const el = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const ctxRef = useRef(ctx);
  useLayoutEffect(() => {
    ctxRef.current = ctx;
  });
  useEffect(() => {
    let unmount: (() => void) | null = null;
    let alive = true;
    const host = el.current;
    if (!host) return;
    setState('loading');
    const onCrash = () => {
      setState('failed');
    };
    host.addEventListener('katajam:remote-crashed', onCrash);
    loadMount(picked)
      .then((mount) => {
        if (!alive) return;
        try {
          unmount = mount(host, ctxRef.current);
          setState('ready');
        } catch {
          setState('failed');
        }
      })
      .catch(() => {
        if (alive) setState('failed');
      });
    return () => {
      alive = false;
      host.removeEventListener('katajam:remote-crashed', onCrash);
      try {
        unmount?.();
      } catch {
        /* a broken remote must not break navigation */
      }
      host.replaceChildren();
    };
  }, [picked, attempt]);
  return (
    <div
      className="kj-slot"
      data-remote={picked?.name ?? 'unknown'}
      data-remote-version={picked?.chosen.version ?? ''}
      data-state={state}
    >
      {state === 'loading' ? <Loading label="Loading this part of the app…" /> : null}
      {state === 'failed' ? (
        <div className="kj-stack">
          <PageTitle>This part of the app is unavailable</PageTitle>
          <Alert tone="error">
            The {picked?.name ?? 'requested'} module could not be loaded. The rest of the app still
            works.
          </Alert>
          <div className="kj-actions">
            <Button variant="primary" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
            <a className="kj-btn kj-btn--secondary" href={routePath('jams')}>
              Go to the jams
            </a>
          </div>
        </div>
      ) : null}
      <div ref={el} hidden={state === 'failed'} />
    </div>
  );
}

/** Demo page: which version of each remote this tab runs, its canary bucket and integrity. */
function Platform({
  registry,
  sessionId,
}: {
  registry: Map<RemoteName, Picked>;
  sessionId: string;
}) {
  const rows = useMemo(() => [...registry.values()], [registry]);
  const [overrides, setOverrides] = useState(storedOverrides);
  return (
    <div className="kj-stack">
      <PageTitle>Platform</PageTitle>
      <p>
        Session bucket id: <code>{sessionId}</code>. Changes apply after a reload.
      </p>
      <div className="kj-grid">
        {rows.map((p) => {
          const versions = [
            p.entry,
            ...(p.entry.canary ? [p.entry.canary] : []),
            ...(p.entry.previous ?? []),
          ].map((v) => v.version);
          return (
            <Card key={p.name} title={`mfe-${p.name}`}>
              <p>
                Running <Badge tone="accent">{p.chosen.version}</Badge>{' '}
                {p.status === 'ok' ? (
                  <Badge>integrity ok</Badge>
                ) : p.status === 'pending' ? (
                  <Badge>not loaded yet</Badge>
                ) : (
                  <Badge tone="warning">{p.status}</Badge>
                )}
              </p>
              {p.entry.canary ? (
                <p>
                  Canary {p.entry.canary.version} for {p.entry.canary.percent} % of sessions; this
                  tab's bucket is {canaryBucket(sessionId, p.name)}.
                </p>
              ) : null}
              <SelectField
                label={`Version of mfe-${p.name}`}
                value={overrides[p.name] ?? ''}
                onChange={(e) => {
                  const next = { ...overrides, [p.name]: e.target.value || undefined };
                  setOverrides(next);
                  storeOverrides(next);
                }}
                options={[
                  { value: '', label: 'Automatic (stable or canary)' },
                  ...versions.map((v) => ({ value: v, label: v })),
                ]}
              />
            </Card>
          );
        })}
      </div>
      <div className="kj-actions">
        <Button variant="primary" onClick={() => location.reload()}>
          Reload with these versions
        </Button>
      </div>
    </div>
  );
}
