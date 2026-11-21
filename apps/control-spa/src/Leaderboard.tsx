/** The control SPA's leaderboard in React, from the same presentation rules as the Svelte remote. */
import { useEffect } from 'react';
import { createApi, problemMessage, ProblemError } from '@katajam/api-client';
import { Alert, Loading, PageTitle, useAsync } from '@katajam/ds';
import type { MountContext } from '@katajam/platform';
import { caption, rows } from '../../../remotes/leaderboard/src/model';

export default function Leaderboard({ ctx }: { ctx: MountContext }) {
  const slug = ctx.params.slug ?? '';
  const board = useAsync(async () => {
    const api = createApi({ apiBase: ctx.apiBase, token: ctx.session?.token });
    const { data, error } = await api.GET('/api/v1/jams/{slug}/leaderboard', {
      params: { path: { slug } },
    });
    if (error) throw new ProblemError(error);
    return data;
  }, [slug]);
  const { reload } = board;
  useEffect(
    () =>
      ctx.bus.on('katajam:rating-cast', (d) => {
        if (d.jamSlug === slug) reload();
      }),
    [ctx.bus, slug, reload],
  );
  return (
    <div className="kj-stack">
      <PageTitle>Leaderboard</PageTitle>
      {board.loading && !board.data ? <Loading /> : null}
      {board.error ? <Alert tone="error">{problemMessage(board.error)}</Alert> : null}
      {board.data ? (
        <section className="kj-card">
          <table className="kj-table">
            <caption>{caption(board.data)}</caption>
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Team</th>
                <th scope="col" className="num">
                  Score
                </th>
                <th scope="col" className="num">
                  Ratings
                </th>
              </tr>
            </thead>
            <tbody>
              {rows(board.data).map((r) => (
                <tr key={r.key}>
                  <td>{r.rank}</td>
                  <td>{r.team}</td>
                  <td className="num">{r.score}</td>
                  <td className="num">{r.ratings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
}
