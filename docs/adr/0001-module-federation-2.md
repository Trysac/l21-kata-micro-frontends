# ADR-0001 — Module Federation 2 over import maps and single-spa

- Status: accepted · Date: 2026-11-21

## Context

The sheet (§1, §3) asks for a shell and five remotes composed at run time, deployable one by one,
with shared React and a typed `mount` contract. Candidates: Module Federation 2
(`@module-federation/enhanced` runtime + Rsbuild plugin), native import maps with ES modules, and
single-spa.

## Decision

Module Federation 2.9.3 with Rsbuild 2.3.3. The shell registers remotes at run time from
`remotes.json` (`registerRemotes`) and loads `./mount` on demand (`loadRemote`).

- Import maps would need every shared dependency published as a standalone ES module and do not
  negotiate versions; MF2 gives semver-ranged singletons (ADR-0002) and a manifest per remote.
- single-spa solves lifecycle and routing but still needs a module loader underneath; our contract
  is one function (`mount(el, ctx) → unmount`), so its lifecycle layer adds nothing.
- MF2's runtime plugins let the shell check each manifest's SHA-384 on the runtime's own fetch
  (ADR-0005).

## Consequences

About 34 KB gzip of federation runtime in the shell (ADR-0008) and one manifest round trip per
remote on a cold start; both are measured in `evidence/` and in the README table.
