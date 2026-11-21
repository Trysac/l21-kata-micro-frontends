import { createRoot } from 'react-dom/client';
import { parseRoute, ROUTE_REMOTE, sessionId, type RemoteName } from '@katajam/platform';
import { startCore } from '@katajam/frame';
import '@katajam/frame/frame.css';
import { loadMount, loadRegistry, type Picked } from './registry';
import { Shell } from './Shell';

const root = createRoot(document.getElementById('root') as HTMLElement);

async function start() {
  const sid = sessionId();
  const core = startCore();
  // A missing or invalid remotes.json must not take sign-in, account and platform down with it
  // (code review CR-10): the shell renders and every remote slot shows its fallback.
  const registry = await loadRegistry(sid).catch((err: unknown) => {
    console.error(err);
    return new Map<RemoteName, Picked>();
  });
  // Fetch the remote of the first route while the core finishes installing; the runtime caches
  // the module, so RemoteSlot gets it without a second request. Errors surface there.
  const first = ROUTE_REMOTE[parseRoute(location.hash).name];
  if (first) loadMount(registry.get(first)).catch(() => undefined);
  await core;
  root.render(<Shell registry={registry} sessionId={sid} />);
}

start().catch((err: unknown) => {
  const p = document.createElement('p');
  p.setAttribute('role', 'alert');
  p.textContent = `The app could not start: ${err instanceof Error ? err.message : String(err)}`;
  document.getElementById('root')?.replaceChildren(p);
});
