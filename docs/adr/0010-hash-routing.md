# ADR-0010 — Hash routing

- Status: accepted · Date: 2026-11-21

## Context

Static hosting without rewrites, a service worker scoped at `/`, and remotes that only read
`ctx.params`.

## Decision

Routes live in the hash (`#/jams/<slug>/judging`); `parseRoute` / `routePath` in
`packages/platform` are the only routing code, and `ROUTE_REMOTE` maps a route to its remote.

## Consequences

No 404 fallback or rewrite rules are needed; deep links work on any static host. URLs are less
pretty than path routing.
