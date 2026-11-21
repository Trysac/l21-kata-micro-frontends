# ADR-0009 — The L13 core, pinned, as the backend in a service worker

- Status: accepted · Date: 2026-11-21

## Context

The sheet (§3) wants a working demo without a server: the L13 `browser-core` release, or MSW
handlers as plan B.

## Decision

`vendor/l13-browser-core/l13-sw.js` is L13's service-worker build at tag `v1.0.0` (commit `62d6838`; until
v1.0.1 of this repo it was the untagged commit `00e684a`), copied with its demo seed; `PROVENANCE.json` records the SHA-256 of both files and the
build command, and `scripts/build-all.ts` refuses to build if they differ. `/sw.js` loads the
Temporal polyfill only where `Temporal` is missing, then the core; it answers `/api/v1/*` only.
The shell registers it from its first script, before the app chunks arrive (devlog E013).

## Consequences

The demo runs the real domain rules (phases, invariants, CS1–CS5) in the browser. Updating the core
is a deliberate copy with new hashes, documented in `docs/runbook.md`.
