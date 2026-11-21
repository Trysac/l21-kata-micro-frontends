# KataJam micro-frontends

The same app built twice: as a **shell and five remotes composed at run time with Module
Federation 2**, and as a **modular React SPA** (the control). Same screens, same 24 end-to-end
flows, same visual baselines, so the price of micro-frontends shows up as numbers.

[Español](README.es.md) · Licence MIT · Status: v1.0.1, private repository · Local gates:
`pnpm run ci` / `pnpm e2e` / `pnpm eval` (no GitHub Actions)

![Judging with the 2.x canary pinned: five-star ratings per criterion](docs/img/preview.png)

<img src="docs/img/jam-dark.png" alt="Jam page, dark theme" width="49%"> <img src="docs/img/platform-dark.png" alt="Platform page: version per remote, canary bucket, integrity" width="49%">

<img src="docs/img/jam-mobile-light.png" alt="Jam page on a phone, light theme" width="24%"> <img src="docs/img/judging-mobile-dark.png" alt="Judging on a phone, dark theme" width="24%">

## What it does

The participant and judge app of KataJam, the R2 architecture-kata domain (`r2-katajam-spec`
v1.0.0): browse jams, form a team, submit a game with an AI declaration, rate submissions, read
the leaderboard, delete your account. The backend is the
[L13 hexagonal kata](https://github.com/Trysac/l13-kata-hexagonal-ddd)'s core running **in a
service worker**, so the demo works on static hosting with no server and no cost.

| Part                                          | What it owns                                                       |
| --------------------------------------------- | ------------------------------------------------------------------ |
| `apps/shell` (React 19)                       | layout, session, hash routing, registry, fallbacks, Platform page  |
| `remotes/jams`                                | jam list and page, phases, organizer controls, deadline extensions |
| `remotes/teams`                               | teams and invite codes                                             |
| `remotes/submissions`                         | submission form with AI declaration and versions                   |
| `remotes/judging`                             | rating by criterion; v1.x select UI, v2.x star UI (canary 20 %)    |
| `remotes/leaderboard` (**Svelte 5**)          | ranking, as a custom element                                       |
| `packages/{ds,bus,api-client,platform,frame}` | design system, typed event bus, OpenAPI client, contracts, frame   |
| `apps/control-spa`                            | the same screens as one SPA with lazy routes                       |

Each remote exposes one module, `./mount`: `mount(el, ctx) → unmount`, with
`ctx = { apiBase, session, params, navigate, bus, lang }`. Remotes never import each other
(checked: 0 violations, [dependency graph](docs/dependency-graph.md)).

## What it shows

- **Runtime composition** from a versioned registry (`remotes.json`): the shell registers remotes
  with the MF2 runtime and loads them on demand.
- **Independent deploys**: `node tools/publish-remote.ts judging` republishes one remote and the
  registry without touching the shell.
- **Canary by session bucket** (FNV-1a of the session id), **N-1 compatibility**
  (`?mfe=judging@1.0.0`) and a **version selector** on the Platform page. Caveat: in this repo the
  older versions are rebuilt from today's source with their version label and UI flag
  ([ADR-0011](docs/adr/0011-versions-as-build-variants.md)), so N-1 proves the shell mounts every
  listed version, not that an old build still matches today's contract.
- **Fault isolation**: a broken or tampered remote shows an accessible fallback with a retry; the
  rest of the app keeps working, also when the registry itself is missing. Every manifest's
  **SHA-384** is checked before the runtime reads it; the chunks it names are not hashed yet
  (ADR-0005).
- **Shared singletons** (React, ReactDOM, design system) by configuration, with a gate that reads
  what each remote loads and fails on a second React DOM. It caught every remote bundling its own
  `react-dom/client` (ADR-0002).

![Judging, canary v2 with stars](docs/img/judging.png)

## Micro-frontends vs the modular SPA

All figures are measured by scripts (`evidence/comparison.json`, `evidence/web-vitals.json`,
`evidence/change-scenarios.json`, `metrics/kata-metrics*.json`). They hold for this app, this
seed and this laptop (Windows 11, Ryzen 5 7520U, 8 vCPU, 16 GB of which 14 usable, shared): read them as orders of magnitude.

| Measure                                            | Micro-frontends                                | Control SPA       |
| -------------------------------------------------- | ---------------------------------------------- | ----------------- |
| JS per route, cold (gzip, on the wire)             | 133–135 KB; leaderboard 153 KB                 | 77–79 KB          |
| Shell initial JS / voting route (budget 120 / 250) | 113 KB / 133 KB                                | 84 KB whole app   |
| LCP, first visit, 4× CPU + Fast 3G (budget 2.0 s)  | **2.40 s** ✗                                   | 1.99 s ✓          |
| LCP, repeat visit                                  | 1.35 s ✓                                       | 0.92 s ✓          |
| LCP, returning judge on the voting page            | **2.25 s** ✗                                   | 1.74 s ✓          |
| INP (budget 200 ms)                                | 56–64 ms ✓                                     | 40–88 ms ✓        |
| Production build                                   | 9.5 s (shell 1.1 s + 8 remote versions × ~1 s) | 1.0 s             |
| Build after a change to one remote                 | ~1 s per new version of that remote            | 1.0 s, everything |
| Units published separately / build config files    | 6 / 15                                         | 1 / 2             |
| Lines of code (non-blank)                          | 3,247                                          | 2,627             |
| Code only the MFE needs (shell, tools, adapters)   | 762 lines                                      | —                 |
| Cost of the Svelte remote                          | +18.4 KB on its route                          | —                 |

The first-visit LCP misses the budget by about 0.4 s on the micro-frontends only. It was 4.0 s
before tuning (early service worker, registry and chunk preloads, integrity in a runtime hook);
the rest is the shell entry with the federation runtime (34 KB gzip), each remote's entry and
exposed chunk (~20 KB), and two round trips per remote. [ADR-0012](docs/adr/0012-accept-cold-lcp-cost.md)
recommends accepting it as the measured cost; the decision is Miguel's.

### Change scenarios (UI)

Each change was a branch merged with `--no-ff`; its ends are the tags `csN-before` / `csN-after`
([docs/change-scenarios.md](docs/change-scenarios.md)).

| Change                     | MFE files (+/−) | Control files (+/−) | Tests broken MFE / control | Deploys (MFE)         |
| -------------------------- | --------------- | ------------------- | -------------------------- | --------------------- |
| CS1 AI usage criterion     | 7 (+138/−14)    | 3 (+96/−2)          | 1 / 0                      | mfe-jams, mfe-judging |
| CS2 judge type and weights | 5 (+103/−5)     | 3 (+100/−2)         | 1 / 1                      | mfe-jams + shell      |
| CS4 deadline extension     | 4 (+109/−3)     | 2 (+106/−0)         | 0 / 0                      | mfe-jams              |
| CS5 account deletion       | 3 (+96/−2)      | 3 (+98/−2)          | 0 / 0                      | shell only            |

The business code is the same in both apps (the control imports the remotes' App components). The
MFE pays in versions, registry entries and platform tests, and gains in deploy scope: CS4 ships one
remote of about 21 KB. CS2 and CS5 still needed the shell because the sign-in and account pages
live in the shared frame.

## When NOT to use micro-frontends

- **One team.** The composition machinery (registry, versions, integrity, canary, fallbacks)
  solves coordination between teams; one team pays the price and gets nothing back.
- **A small product.** Here every route carries ~56 KB more JS and the first visit is ~0.4 s
  slower on a phone than the same screens as one SPA.
- **No need to deploy parts independently.** If everything ships together anyway, a modular SPA
  with lazy routes (the control) gives the same code boundaries for less.
- **Mixed frameworks "because we can".** The Svelte remote works and looks identical, and costs
  18.4 KB on its route for nothing the user sees.

Use them when several teams must ship parts of one page on their own schedule, and that
independence is worth a measured tax in bytes, latency and platform work.

## Run it

Needs Node 24 (pnpm downloads it for this project, `devEngines`) and pnpm 10.

```sh
corepack pnpm install
corepack pnpm build          # shell, every remote version, control → dist/ (~10 s)
corepack pnpm serve          # http://127.0.0.1:22102/ (MFE) and /control/ (control)
```

`#/platform` shows the version of each remote, the canary bucket of the tab and the integrity
check; `?mfe=judging@1.0.0` pins a version. Sign in with any handle and role (demo tokens).

| Command                               | What it does                                                                                                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run ci`                         | format, lint, types, svelte-check, unit, API types, build, dist checks, platform e2e, manifest, dead code, secrets, audit (~1 min; also the pre-push hook) |
| `pnpm e2e`                            | the 24 flows on both apps, platform, visual and mobile tests (~2.5 min)                                                                                    |
| `pnpm eval`                           | LCP and INP, 5 cold runs per journey and app → `evidence/web-vitals.json`                                                                                  |
| `pnpm metrics`                        | change scenarios, kB per route, kata-metrics → `metrics/`, `evidence/`                                                                                     |
| `node tools/publish-remote.ts <name>` | rebuild and republish one remote and the registry                                                                                                          |

## Documentation

[Architecture](docs/architecture.md) · [Change scenarios](docs/change-scenarios.md) ·
[Bus events](docs/bus-events.md) · [Runbook](docs/runbook.md) · [Deploy](docs/deploy.md) ·
[ADRs](docs/adr/README.md) · [Threat model](docs/security/threat-model.md) ·
[Reviews](docs/reviews/README.md) · [Development report](docs/development-report.md) ·
[Handoff](docs/handoff/miguel-checklist.md)
