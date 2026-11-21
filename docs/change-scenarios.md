# Change scenarios

The spec's five business changes (`vendor/katajam-spec/change-scenarios/`) measure what a change
costs in each architecture. A frontend kata implements the four that touch the UI (sheet §2); CS3
(signed webhooks) has no UI and lives in the backend katas.

Every scenario was its own branch `change/csN`, merged into `main` with `--no-ff` after the existing
suites were run on it **before** any test was fixed (that run gives "tests broken"). The branches
were then deleted; their ends are annotated tags:

| Tag          | Points at                                |
| ------------ | ---------------------------------------- |
| `csN-before` | `main` just before the change was merged |
| `csN-after`  | the last commit of the change branch     |

`node scripts/measure-change.ts` diffs each pair and classifies every file (rules in the script's
header): **both** (remote App code, shared packages, the e2e flows), **MFE only** (shell, `mount`
adapters, the Svelte leaderboard, remote versions, registry, platform tests) and **control only**.
Commit trailers record tests broken, remotes touched and shell rebuilds. Output:
`evidence/change-scenarios.json`, folded into `metrics/kata-metrics*.json` (group `r2.change`).

## Results

| Change                     | MFE files (+/−) | Control files (+/−) | Tests broken MFE / control | Remotes republished | Shell |
| -------------------------- | --------------- | ------------------- | -------------------------- | ------------------- | ----- |
| CS1 AI usage criterion     | 7 (+138/−14)    | 3 (+96/−2)          | 1 / 0                      | jams, judging       | no    |
| CS2 judge type and weights | 5 (+103/−5)     | 3 (+100/−2)         | 1 / 1                      | jams                | yes   |
| CS4 deadline extension     | 4 (+109/−3)     | 2 (+106/−0)         | 0 / 0                      | jams                | no    |
| CS5 account deletion       | 3 (+96/−2)      | 3 (+98/−2)          | 0 / 0                      | none                | yes   |

What each did:

- **CS1** — mfe-jams 1.5.0: "Add an AI usage criterion" and its weight in the create form;
  mfe-judging 1.1.0 / 2.1.0: the `ai-usage` criterion only for submissions that declare AI use.
  The broken test was the platform test that pinned judging 2.0.0 (now it reads the canary from
  the registry).
- **CS2** — the sign-in form asks judges for their type (guest or staff) and the account page shows
  it (shared frame → shell); mfe-jams 1.6.0 sets and shows the judge weights. The jam page grew a
  row, so the shared visual baseline changed (one test per app).
- **CS4** — mfe-jams 1.7.0: the owner extends the submission deadline by hours or days with a reason;
  extensions are listed.
- **CS5** — the account page deletes the account after a confirmation (shared frame → shell, no
  remote).

## Reading the numbers

- The business code is identical in both apps, because the control imports the remotes' App
  components. The MFE's extra files are platform work: package versions, `remotes.config.json`, and
  tests of the platform itself.
- The MFE wins on deploy scope when a change stays inside one remote (CS4: one remote of ~21 KB,
  no shell). It loses that advantage when the change lands in shared UI (CS2, CS5 rebuilt the
  shell), which here is the frame with sign-in and account pages.
- jams was touched by three of the four changes: in a real organization that remote's team would be
  the bottleneck, whatever the architecture.
- CI minutes per branch are the same for both apps because one `pnpm run ci` covers both; the
  build of one remote takes ~1 s, the same as the whole control at this size.
