/**
 * `./mount` of mfe-submissions: the only module this remote exposes (L21 §3). It renders into its own
 * React root; a crash inside is reported to the shell with a `katajam:remote-crashed` event on
 * the slot, so the shell shows its accessible fallback and the rest of the page keeps working.
 */
import { createRoot } from 'react-dom/client';
import type { Mount } from '@katajam/platform';
import App from './App';

export const mount: Mount = (el, ctx) => {
  const root = createRoot(el, {
    onUncaughtError: (error) => {
      el.dispatchEvent(
        new CustomEvent('katajam:remote-crashed', {
          bubbles: true,
          detail: { remote: 'submissions', message: String(error) },
        }),
      );
    },
  });
  root.render(<App ctx={ctx} />);
  return () => {
    root.unmount();
  };
};
