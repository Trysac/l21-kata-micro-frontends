# E2–E4 Shell, remotes, publication, canary, integrity

Objective: shell with registry and fallbacks, five remotes, per-remote publication, canary and
SHA-384 integrity (sheet §14 E2–E4).
Branch: `main`
Delivery: direct merge to main after local validation
Runner: `pnpm run ci`

## Specs
- S1 Sheet §3: composition, contracts, bus, singletons, fallbacks
- S2 Sheet §8, §9: security, budgets, web vitals

## Tasks
| ID | Task | Specs | Route | Status | Commit |
|---|---|---|---|---|---|
| T1 | Shell, registry, five remotes, Svelte custom element | S1 | inline | done | 0b60ece |
| T2 | Platform e2e: isolation, integrity, N-1, canary, bus | S1 | inline | done | 6a19e7b |
| T3 | Unit tests and contract parity | S1 | inline | done | d578dd6 |
| T4 | ci gates, check-dist, eval, cold-start tuning | S2 | inline | done | a312dd7 |
| T5 | Visual regression shared by both apps, metrics | S2 | inline | done | 257d185 |
| T6 | Accept or fix the cold-visit LCP miss | S2 | needs-miguel | blocked | |
