# Code review

Scope: shell, remotes, packages, build and measurement scripts. Resolution commit `26db2d8`.

| ID    | Severity | Finding                                                                                                                           | Resolution                                                                                       |
| ----- | -------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| CR-1  | high     | After a hard reload the worker is active but never claims the page; `startCore` waited forever on `controllerchange` (blank page) | Fixed: 4 s wait, then one normal reload; a second failure shows an error (`packages/frame`)      |
| CR-2  | high     | Every publish rebuilt every listed version in place behind `immutable` caching: returning visitors would fail integrity           | Fixed: `publish-remote` never rebuilds a version present in `dist/`; manifests served `no-cache` |
| CR-3  | medium   | "Previous" versions are today's code relabelled                                                                                   | Documented (ADR-0011, README caveat); building from git tags left for a next version             |
| CR-4  | medium   | Remembered team stored per tab, not per user                                                                                      | Fixed: keyed by user id (`myTeam(slug, userId)`), unit test for another account                  |
| CR-5  | medium   | `decodeURIComponent` on a malformed hash crashed the shell                                                                        | Fixed: not-found route, unit test                                                                |
| CR-6  | medium   | Saving before the existing rating loaded overwrote other criteria with 3                                                          | Fixed: save disabled while loading                                                               |
| CR-7  | medium   | AI usage criterion could be sent for a jam that forbids AI                                                                        | Fixed: only when the policy allows AI                                                            |
| CR-8  | medium   | Registry accepted `//host/…` entries                                                                                              | Fixed (see security SR-3)                                                                        |
| CR-9  | medium   | Measurements mixed the 20 % canary into the stable figures                                                                        | Fixed: eval and metrics pin a session outside the canary bucket                                  |
| CR-10 | medium   | A missing `remotes.json` replaced the whole app with an error                                                                     | Fixed: the shell renders, every remote slot shows its fallback                                   |
| CR-11 | low      | A rejected fetch left forms busy forever                                                                                          | Fixed: the API client turns it into a 503 problem+json                                           |
| CR-12 | low      | `measure-change` counted the shared leaderboard model as MFE-only; missing trailers read as 0                                     | Model fixed; CI minutes per side stay one shared run (documented in docs/change-scenarios.md)    |
| CR-13 | low      | Route bytes read before late size callbacks resolved                                                                              | Fixed: sizes collected and awaited                                                               |
| note  | —        | Integrity covers only the manifest                                                                                                | Documented (ADR-0005, threat model)                                                              |
| note  | —        | Bus slug stricter than the contract's: valid slugs could make `emit` throw                                                        | Fixed: bus uses the contract's Slug pattern                                                      |

Done well, per the reviewer: cancellation guards in `RemoteSlot` and `useAsync`; failed loads are
not cached so "Try again" really refetches; `scripts/serve.ts` path containment.
