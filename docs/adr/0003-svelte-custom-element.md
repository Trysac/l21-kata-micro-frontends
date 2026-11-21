# ADR-0003 — The Svelte leaderboard as a custom element

- Status: accepted · Date: 2026-11-21

## Context

The sheet (§2) wants one remote in Svelte 5 to measure the cost of mixing frameworks.

## Decision

`mfe-leaderboard` compiles `Leaderboard.svelte` as the custom element `katajam-leaderboard`
(`customElement: true`, `shadow: 'none'` so the design-system CSS applies) and exposes the same
`./mount` contract; it shares nothing through federation. The control renders the same table in
React (`apps/control-spa/src/Leaderboard.tsx`) from the same model (`remotes/leaderboard/src/model.ts`).

## Consequences

Measured: the leaderboard route costs 18.5 KB more JS than the jam list in the MFE (Svelte runtime
and the element), against no extra cost in the control. The visual test proves both render the
same pixels (`e2e/visual.spec.ts`).
