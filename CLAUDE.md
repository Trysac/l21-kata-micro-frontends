# KataJam micro-frontends (l21-kata-micro-frontends)

Shell + five remotes with Module Federation 2, measured against a modular SPA with the same
screens. Backend: the L13 core in a service worker. This file is context for coding agents, not a
security boundary.

Tracking: follow seguimiento-v2 (Trysac/00c-mirador/standard/seguimiento-v2.md). Keep
mirador.yaml, STATE.md and odd/tasks/*.md in that shape and update them with the state. Anything
that needs Miguel is `needs-miguel`.

## Hard rules

- A remote never imports another remote; it receives `ctx` and talks through the bus.
- React, ReactDOM (with `react-dom/client`, `react/jsx-runtime`) and `@katajam/ds` stay singletons;
  `scripts/check-dist.ts` fails otherwise.
- CSP stays strict: no inline script or style, no eval.
- Numbers in docs come from `evidence/` or `metrics/`; never typed.
- Never rebuild a published version with new bytes in production; bump (ADR-0011).
- Edit files with the editor, not shell heredocs (escapes get rewritten: E015).
- No Docker. Validation is local: `pnpm run ci`, `pnpm e2e`, `pnpm eval`.
- Every session, error and validation goes to `devlog/` (schema `devlog.v1`).
- Code, docs and commits in English, Conventional Commits, no co-author trailers.

## Commands

`pnpm build` · `pnpm serve` (22102) · `pnpm run ci` · `pnpm e2e` · `pnpm eval` · `pnpm metrics` ·
`node tools/publish-remote.ts <name>` · `pnpm devlog:report`.
