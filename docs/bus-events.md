# Bus events

Remotes talk to each other only through `CustomEvent`s on `window`, created with
`createBus(window)` from `packages/bus` and handed to every remote in `ctx.bus` (ADR-0004). The
URL stays the source of truth for navigation; events only say "something changed, refetch if you
care".

Schema: [`packages/bus/bus-events.schema.json`](../packages/bus/bus-events.schema.json) (JSON
Schema 2020-12). The TypeScript validators in `packages/bus/src/index.ts` implement the same rules;
`tests/unit/contracts.test.ts` checks both agree on valid and invalid samples.

| Event                      | `detail`                                            | Emitted by                        | Listened by                                    |
| -------------------------- | --------------------------------------------------- | --------------------------------- | ---------------------------------------------- |
| `katajam:rating-cast`      | `{ jamSlug, submissionId }`                         | mfe-judging, after a saved rating | mfe-leaderboard (refetch), control leaderboard |
| `katajam:submission-saved` | `{ jamSlug, submissionId, version ≥ 1 }`            | mfe-submissions, after each save  | nobody in v1 (published for other remotes)     |
| `katajam:team-changed`     | `{ jamSlug, teamId \| null }` (null: left the team) | mfe-teams, on create, join, leave | nobody in v1 (published for other remotes)     |

`jamSlug` follows the API slug pattern, ids are 1–64 characters of `[A-Za-z0-9_-]`, no other
properties are allowed.

## Rules

- `emit` validates before dispatching: an invalid detail throws in the emitter, so the bug surfaces
  in the remote that has it.
- `on` validates again on receipt (a remote built against an older schema, or code outside the
  bus, could dispatch the same event name): invalid events are dropped and reported through
  `onInvalid` (the shell logs a warning "dropped an invalid …"). `e2e/platform.spec.ts` dispatches
  a malformed event and checks it is never delivered.
- Adding an event or an optional field is backward compatible; renaming or removing one needs a
  release plan (old remotes keep emitting the old shape until they are republished).
