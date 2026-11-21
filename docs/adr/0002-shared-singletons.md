# ADR-0002 — React, ReactDOM and the design system as shared singletons

- Status: accepted · Date: 2026-11-21

## Context

Two copies of React in one page break hooks and waste bytes. The sheet (§3) asks for `react`,
`react-dom` and `ds` as singletons with semver ranges; the Svelte remote shares nothing.

## Decision

`tools/rsbuild-remote.ts` and the shell share, as `singleton: true` with `^19.0.0` / `^1.0.0`:
`react`, `react-dom`, **`react-dom/client`**, **`react/jsx-runtime`** and `@katajam/ds`. The
subpaths are separate shared modules: with only the bare `react-dom` shared, every remote bundled
its own `react-dom/client` (about 60 KB gzip each, devlog E012). `scripts/check-dist.ts` reads
each `mf-manifest.json` and fails if anything a remote actually loads contains React DOM.

## Consequences

Every remote also emits fallback chunks for hosts that provide no React; they are never fetched
under the shell. Upgrading React means one coordinated release of the shell and the remotes that
need the new major; within a major, remotes deploy alone.
