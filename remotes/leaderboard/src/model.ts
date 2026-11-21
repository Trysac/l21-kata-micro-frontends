/**
 * Leaderboard presentation rules, framework-free: used by the Svelte remote and by the control
 * SPA's React view, so both show exactly the same rows.
 */
import type { Leaderboard } from '@katajam/api-client';

export interface Row {
  key: string;
  rank: string;
  team: string;
  score: string;
  ratings: number;
}

export function rows(board: Leaderboard): Row[] {
  if (board.status === 'final') {
    return board.entries.map((e) => ({
      key: e.submissionId,
      rank: e.ranked && e.rank !== null ? String(e.rank) : '—',
      team: e.teamName,
      score: e.score === null ? 'Unranked' : e.score.toFixed(2),
      ratings: e.ratingsCount,
    }));
  }
  return [...board.entries]
    .sort((a, b) => b.ratingsCount - a.ratingsCount || a.teamName.localeCompare(b.teamName))
    .map((e) => ({
      key: e.submissionId,
      rank: '—',
      team: e.teamName,
      score: 'Hidden until results',
      ratings: e.ratingsCount,
    }));
}

export function caption(board: Leaderboard): string {
  return board.status === 'final'
    ? `Final ranking, published ${board.publishedAt}.`
    : 'Provisional: only the number of ratings is shown until results are published.';
}
