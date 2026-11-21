# Changelog

## 1.0.0 — 2026-11-21

- Shell (React 19) and five remotes (jams, teams, submissions, judging, Svelte leaderboard)
  composed at run time with Module Federation 2.9; control SPA with the same screens.
- Registry `remotes.json` with SHA-384 per manifest, canary by session bucket, N-1 versions,
  version selector; accessible fallback per remote.
- Backend: L13 core (commit 00e684a) in a service worker.
- Change scenarios CS1, CS2, CS4, CS5 (tags `csN-before` / `csN-after`).
- Gates: `pnpm run ci` (17 steps), 24 flows on both apps, platform, visual and mobile e2e, web
  vitals eval, kata-metrics.v1 for both apps.
