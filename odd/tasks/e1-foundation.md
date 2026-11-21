# E1 Foundation: packages, control SPA, common e2e

Objective: ds, bus, api-client and the control SPA with the common flows green (sheet §14 E1).
Branch: `main`
Delivery: direct merge to main after local validation
Runner: `pnpm run ci`

## Specs
- S1 Sheet §2, §5: packages and control
- S2 Sheet §7: common e2e on both apps

## Tasks
| ID | Task | Specs | Route | Status | Commit |
|---|---|---|---|---|---|
| T1 | Repo, identity, vendored spec and L13 core, workspace | S1 | inline | done | 0b60ece |
| T2 | ds, bus, api-client, platform, frame packages | S1 | inline | done | 0b60ece |
| T3 | Control SPA and 18 common flows + a11y | S2 | inline | done | 6a19e7b |
