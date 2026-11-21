<svelte:options customElement={{ tag: 'katajam-leaderboard', shadow: 'none' }} />

<script lang="ts">
  // mfe-leaderboard in Svelte 5, exposed as a custom element without shadow DOM: it reuses the
  // page's design-system classes and needs no inline <style> (the CSP allows style-src 'self').
  import { onMount } from 'svelte';
  import type { Leaderboard } from '@katajam/api-client';
  import { caption, rows } from './model.ts';

  let { slug = '', apibase = '', token = '' } = $props();
  let board: Leaderboard | null = $state(null);
  let error = $state('');
  let loading = $state(true);

  export async function reload() {
    loading = true;
    error = '';
    try {
      const res = await fetch(`${apibase}/jams/${encodeURIComponent(slug)}/leaderboard`, {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({ title: `HTTP ${res.status}` }))).title ?? `HTTP ${res.status}`);
      board = (await res.json()) as Leaderboard;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void reload();
  });
</script>

<div class="kj-stack">
  <h1 class="kj-title" tabindex="-1">Leaderboard</h1>
  {#if loading && !board}
    <p class="kj-loading" role="status">Loading…</p>
  {/if}
  {#if error}
    <div class="kj-alert kj-alert--error" role="alert">{error}</div>
  {/if}
  {#if board}
    <section class="kj-card">
      <table class="kj-table">
        <caption>{caption(board)}</caption>
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Team</th>
            <th scope="col" class="num">Score</th>
            <th scope="col" class="num">Ratings</th>
          </tr>
        </thead>
        <tbody>
          {#each rows(board) as row (row.key)}
            <tr>
              <td>{row.rank}</td>
              <td>{row.team}</td>
              <td class="num">{row.score}</td>
              <td class="num">{row.ratings}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/if}
</div>
