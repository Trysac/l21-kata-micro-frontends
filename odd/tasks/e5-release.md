# E5 Change scenarios, metrics, docs, release

Objective: UI change scenarios, comparison metrics, documentation, reviews, v1.0.0 (sheet §14 E5).
Branch: `main` (change scenarios on `change/csN`, merged with --no-ff, then deleted; tags keep them)
Delivery: direct merge to main after local validation
Runner: `pnpm run ci`

## Specs
- S1 Spec change-scenarios CS1, CS2, CS4, CS5
- S2 Sheet §10, §11: docs and metrics
- S3 Protocol §9: reviews, release

## Tasks
| ID | Task | Specs | Route | Status | Commit |
|---|---|---|---|---|---|
| T1 | CS1 AI usage criterion | S1 | inline | done | 274f091 |
| T2 | CS2 judge types and weights | S1 | inline | done | 2541ce4 |
| T3 | CS4 deadline extension | S1 | inline | done | 160756f |
| T4 | CS5 account deletion | S1 | inline | done | 7c6afd1 |
| T5 | measure-change, kata-metrics, comparison | S2 | inline | done | 965e17f |
| T6 | README EN/ES, ADRs, architecture, runbook, deploy, threat model | S2 | inline | done | 684cb28 |
| T7 | Three independent reviews and fixes | S3 | subagents | done | 26db2d8 |
| T8 | v1.0.0 tag and release evidence | S3 | inline | done | v1.0.0 |
| T9 | Deploy to Cloudflare Pages | S2 | needs-miguel | blocked | |
