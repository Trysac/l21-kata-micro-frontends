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

Older versions in this repo carry today's fixes: jams 1.6.0 and 1.7.0 are byte-identical, and
judging 1.0.0 and 1.1.0 differ only in their label. N-1 tests therefore prove that the shell mounts
every listed version, not that an old build still fits today's contract; building old versions
from their git tags would (reviews AR-2, CR-3). `tools/publish-remote.ts` never rebuilds a version
that is already in `dist/` (`--rebuild` only for a throwaway dist), so a deploy cannot change the
bytes behind a published URL (reviews AR-1, CR-2).
