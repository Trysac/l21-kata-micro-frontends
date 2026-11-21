# ADR-0011 — Remote versions as build variants of one source

- Status: accepted · Date: 2026-11-21

## Context

N-1 compatibility, canary and the version selector need several published versions of a remote.
A real platform publishes each version once and never rebuilds it.

## Decision

`registry/remotes.config.json` lists the versions to publish; `tools/publish-remote.ts` builds each
from the current source into `dist/remotes/<name>/<version>/`, with `REMOTE_VERSION` and a per
version `env` (for example `JUDGING_UI=select|stars`, the visible difference between judging 1.x and
2.x). Each version's `mf-manifest.json` gets its SHA-384 in the registry.

## Consequences

Older versions in this repo carry today's fixes; in production a version directory is immutable
(`Cache-Control: immutable` in `_headers`) and is never overwritten. The runbook says so.
