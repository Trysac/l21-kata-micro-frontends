# ADR-0004 — Typed event bus and the URL instead of global state

- Status: accepted · Date: 2026-11-21

## Context

Remotes must not import each other (sheet §3) and there is no shared store.

## Decision

The URL (hash routing, ADR-0010) is the source of truth for navigation. Cross-remote news travels on
a typed bus over `CustomEvent` on `window` (`packages/bus`): `katajam:rating-cast`,
`katajam:submission-saved`, `katajam:team-changed`. Every event is validated on emit and on
receipt against `packages/bus/bus-events.schema.json`; invalid ones are dropped and reported
(`e2e/platform.spec.ts`). Contract: `docs/bus-events.md`.

## Consequences

Each remote refetches what it shows; a little duplicated fetching buys independence. A unit test
keeps the TypeScript validators and the JSON Schema equal.
