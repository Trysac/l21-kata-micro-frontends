# ADR-0007 — Toolchain versions newer than the sheet

- Status: accepted · Date: 2026-11-21

## Context

The sheet names TypeScript 5 and Rsbuild 1.x "to be checked"; wave 2 rule 8 says use the latest
stable and record it.

## Decision

Node 24.22.3 (pnpm `devEngines`), pnpm 10.34.9, TypeScript 6.0.3, Rsbuild 2.3.3,
`@module-federation/enhanced` and `@module-federation/rsbuild-plugin` 2.9.3, React 19.3.1,
Svelte 5.59.1, openapi-typescript 7.13.0, openapi-fetch 0.17.0, Vitest 5.1.1 (happy-dom), Playwright
1.65.1, axe-core 4.14, web-vitals 6.2.3. All pinned in `package.json` and `pnpm-lock.yaml`.
React Query (sheet §4) is replaced by a 30-line `useAsync` in `ds`: the screens need load,
reload and stale-result protection only.

## Consequences

Upgrades are explicit commits; `pnpm audit` runs in `pnpm ci`.
