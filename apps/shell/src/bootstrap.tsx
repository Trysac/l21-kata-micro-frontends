import { createRoot } from 'react-dom/client';
import { sessionId } from '@katajam/platform';
import { startCore } from '@katajam/frame';
import '@katajam/frame/frame.css';
import { loadRegistry } from './registry';
import { Shell } from './Shell';

const root = createRoot(document.getElementById('root') as HTMLElement);

async function start() {
  const sid = sessionId();
  const [registry] = await Promise.all([loadRegistry(sid), startCore()]);
  root.render(<Shell registry={registry} sessionId={sid} />);
}

start().catch((err: unknown) => {
  const p = document.createElement('p');
  p.setAttribute('role', 'alert');
  p.textContent = `The app could not start: ${err instanceof Error ? err.message : String(err)}`;
  document.getElementById('root')?.replaceChildren(p);
});
