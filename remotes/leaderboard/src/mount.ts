/**
 * `./mount` of mfe-leaderboard: defines <katajam-leaderboard> (Svelte 5 custom element) and puts
 * one in the slot. It shares nothing with the shell at run time (no React, no ds JavaScript),
 * which is what this remote measures (L21 §3). It listens to `katajam:rating-cast` to refresh.
 */
import type { Mount } from '@katajam/platform';
import './Leaderboard.svelte';

interface LeaderboardElement extends HTMLElement {
  slug: string;
  apibase: string;
  token: string;
  reload?: () => Promise<void>;
}

export const mount: Mount = (el, ctx) => {
  const board = document.createElement('katajam-leaderboard') as LeaderboardElement;
  board.slug = ctx.params.slug ?? '';
  board.apibase = ctx.apiBase;
  board.token = ctx.session?.token ?? '';
  el.append(board);
  const off = ctx.bus.on('katajam:rating-cast', (d) => {
    if (d.jamSlug === board.slug) void board.reload?.();
  });
  return () => {
    off();
    board.remove();
  };
};

export default mount;
