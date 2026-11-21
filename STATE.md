# KataJam micro-frontends — state

Last update: 2026-11-21 (E5: change scenarios done, docs written; reviews and v1.0.0 next)
Phase: E5 — docs, reviews, release

## Waiting on Miguel
- Accept or fund the cold-visit LCP miss, ADR-0012 (since 2026-11-21; ref odd/tasks/e2-e4-composition.md T6)
- Cloudflare token + domain to deploy (since 2026-11-21; ref odd/tasks/e5-release.md T9)
- Repository visibility (stays private by rule) (since 2026-11-21; ref docs/handoff/miguel-checklist.md)

## Blocked
none

## Next step
- Three independent reviews, apply fixes, tag v1.0.0.

## Blocks
| Block | Content | Status | Verify |
|---|---|---|---|
| E1 | Packages, control SPA, common e2e | done | `pnpm e2e` |
| E2 | Shell, registry, MF2 runtime, fallbacks | done | `pnpm run ci` |
| E3 | Five remotes, Svelte custom element, contracts | done | `pnpm run ci` |
| E4 | Publication per remote, canary, integrity, budgets, eval | done (LCP cold: needs-miguel) | `pnpm eval` |
| E5 | Change scenarios, metrics, docs, reviews, release | in progress | `pnpm metrics` |
