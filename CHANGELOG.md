# Changelog

## 1.0.3 — 2026-11-22

- The page CSP (`tools/rsbuild-remote.ts`, written to every meta and to `dist/_headers`) allows Cloudflare Web Analytics, the
  cookieless beacon that Cloudflare Pages injects into every page: `script-src` adds `https://static.cloudflareinsights.com`
  and `connect-src` adds `https://cloudflareinsights.com`. Nothing else is loosened; `scripts/check-dist.ts` pins both hosts.

## 1.0.2 — 2026-11-22

- Public demo on Cloudflare Pages: https://mfe.josemiguelgomez.dev (`pnpm build` output: shell, remotes, registry and the
  L13 core in a service worker; no server). `portfolio.yaml` `links.demo` points to it.

## 1.0.1 — 2026-11-21

UI/UX audit ([report](docs/reviews/ux-audit-2026-11-21.md)) and L13 core on its release tag.

- The L13 core is pinned to L13 `v1.0.0` (62d6838) instead of the untagged commit `00e684a`:
  `l13-sw.js` rebuilt from the tag, `PROVENANCE.json` updated; the demo seed is unchanged.
- Jam page: readable dates and AI policy, section links as buttons (the list bullets overlapped
  them); jams page lead text.
- Judging 2.x: five-star control with the value beside each criterion.
- No layout shift when a remote mounts; 44 px targets in the frame; one-row navigation on phones;
  fields fit their cards.
- README captures and Hub cover and gallery in `portfolio.yaml`.

## 1.0.0 — 2026-11-21

- Shell (React 19) and five remotes (jams, teams, submissions, judging, Svelte leaderboard)
  composed at run time with Module Federation 2.9; control SPA with the same screens.
- Registry `remotes.json` with SHA-384 per manifest, canary by session bucket, N-1 versions,
  version selector; accessible fallback per remote.
- Backend: L13 core (commit 00e684a) in a service worker.
- Change scenarios CS1, CS2, CS4, CS5 (tags `csN-before` / `csN-after`).
- Gates: `pnpm run ci` (17 steps), 24 flows on both apps, platform, visual and mobile e2e, web
  vitals eval, kata-metrics.v1 for both apps.
