# Runbook

Ports: 22100 (shell dev server), 22101 (control dev server), 22102 (`pnpm serve` and e2e),
22103–22106 (eval, waterfall, metrics, screenshots). Block 22100–22199 (wave 2 rule 6).

## Publish a new version of one remote

1. Change the code under `remotes/<name>/src` and bump `version` in `remotes/<name>/package.json`.
2. In `registry/remotes.config.json` set the new `stable` (or `canary`), and keep the previous
   version under `previous` for N-1.
3. `node tools/publish-remote.ts <name>` builds every listed version of that remote into
   `dist/remotes/<name>/<version>/` and rewrites `dist/registry/remotes.json` with the SHA-384 of
   each `mf-manifest.json`. The shell is not rebuilt.
4. `node scripts/check-dist.ts`, then `pnpm e2e` (or at least `e2e/platform.spec.ts`).
5. Deploy: `node scripts/deploy.ts --remote <name>` (docs/deploy.md).

In production a version directory is immutable (`Cache-Control: immutable`): never republish an
existing version number with different bytes; bump instead (ADR-0011).

## Canary

`"canary": { "version": "2.1.0", "percent": 20 }` sends sessions whose bucket
(`fnv1a(sessionId:remote) % 100`) is below 20 to the canary. To widen it, raise `percent` and
republish the registry (`node tools/publish-remote.ts --registry-only`). To promote, make it
`stable`. To roll back, remove `canary` and republish the registry: `remotes.json` is served with
`Cache-Control: no-cache`, so the next page load sees it.

Check a tab: `#/platform` shows the version, the bucket and the integrity state;
`?mfe=judging@1.0.0` pins a version for that tab.

## A remote is broken in production

The shell shows the fallback for that route only. Point `stable` back to the previous version and
republish the registry; no rebuild is needed. A manifest whose SHA-384 does not match the registry
is never registered (Platform page: `integrity-mismatch`): republish the registry from the files
actually deployed.

## Update the L13 core

1. In L13: build the service worker (command in `vendor/l13-browser-core/PROVENANCE.json`).
2. Copy `l13-sw.js` and `demo-seed.ndjson` into `vendor/l13-browser-core/`, update the commit and
   both SHA-256 in `PROVENANCE.json`.
3. `pnpm run ci` and `pnpm e2e`: the 24 flows exercise the core through both apps.

## Update the API contract

Copy the spec release into `vendor/katajam-spec/`, run `pnpm api:types`, fix the type errors, run
`pnpm run ci` (step `api-types` fails while `schema.d.ts` is stale).

## Measurements

`pnpm eval` (LCP/INP, ~8 min), `pnpm metrics` (change scenarios, kB per route, kata-metrics),
`node scripts/screenshots.ts` (README images), `node scripts/release.ts <version>`.
