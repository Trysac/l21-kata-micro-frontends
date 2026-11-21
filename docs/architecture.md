# Architecture

## Composition

```mermaid
flowchart TB
  B[Browser] --> SH[shell · React 19]
  SH -->|preloaded fetch| REG[registry/remotes.json]
  SH -->|MF2 runtime · SHA-384 hook| J[mfe-jams 1.7]
  SH --> T[mfe-teams 1.0]
  SH --> S[mfe-submissions 1.1]
  SH --> V[mfe-judging 1.1 · canary 2.1 at 20 %]
  SH --> L[mfe-leaderboard 1.0 · Svelte custom element]
  J & T & S & V & L -->|fetch /api/v1| SW[service worker · L13 core 00e684a]
  DS[[ds · bus · api-client · platform]] -.build time.-> SH & J & T & S & V
  C[control SPA · /control/] -.imports the remotes' App components.-> J & T & S & V
  C --> SW
```

## Start-up of the shell (cold visit)

1. `index.html` preloads `/registry/remotes.json` and the shell's async chunks (ADR-0012 context).
2. `src/index.ts` registers `/sw.js` at once, then imports `bootstrap` (the async boundary MF needs
   to negotiate shared modules).
3. `bootstrap.tsx` reads the registry, picks one version per remote (override → canary bucket →
   stable) and registers them with `registerRemotes`; it starts loading the remote of the current
   route while the core finishes installing, then renders.
4. `RemoteSlot` calls `loadMount`: the runtime fetches the remote's `mf-manifest.json` through the
   `katajam-integrity` plugin (SHA-384 against the registry), then the remote entry and the
   `./mount` chunk in parallel. It mounts into a `div`; a failed load or a crash renders the
   fallback ("This part of the app is unavailable", Try again, Go to the jams).

## Contracts

| Contract         | Where                                                                 | Checked by                               |
| ---------------- | --------------------------------------------------------------------- | ---------------------------------------- |
| `mount(el, ctx)` | `packages/platform/src/index.ts` (`Mount`, `MountContext`)            | tsc, `tests/unit/remotes.test.tsx`       |
| Bus events       | `packages/bus`, `docs/bus-events.md`, JSON Schema                     | unit parity test, `e2e/platform.spec.ts` |
| `remotes.json`   | `parseRegistry`, `registry/remotes.config.json`                       | unit tests, `scripts/check-dist.ts`      |
| HTTP API         | `vendor/katajam-spec/openapi` → `packages/api-client/src/schema.d.ts` | `scripts/check-api-types.ts`             |

No contract is shared at run time except `ctx` and the bus; the MF2 DTS plugin is off because the
contract types live in `packages/platform`, which every remote compiles in.

## Routing and state

Hash routes (ADR-0010) map to remotes in `ROUTE_REMOTE`. The session (demo token) lives in
`sessionStorage`; each remote fetches its own data with `useAsync` and listens to the bus for news
from the others (ADR-0004).

## Security

Strict CSP, as a meta tag and a header (`default-src 'self'`, no inline script or style, no
`unsafe-eval`; the federation runtime's Node-only branch contains `eval("require")`, never reached
in a browser and blocked by the CSP), registry entries that must match
`../remotes/<name>/<semver>/mf-manifest.json`, SHA-384 of every manifest checked by a fail-closed
runtime hook (chunks are not hashed yet), bus events validated against a schema, security headers
in `_headers`. See [the threat model](security/threat-model.md).

## The control

`apps/control-spa` renders the same frame and imports each React remote's `App` component with
`lazy()`; the leaderboard is the same table in React. It shares the core, the packages and the e2e
flows, so the differences measured are composition only.
