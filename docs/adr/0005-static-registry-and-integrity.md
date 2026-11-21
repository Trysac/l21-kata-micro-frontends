# ADR-0005 — Static JSON registry with SHA-384 integrity and canary buckets

- Status: accepted · Date: 2026-11-21

## Context

Pages-style static hosting has no server to decide versions. The sheet (§3, §8) asks for
`remotes.json` with canary by percentage and a SHA-384 per manifest.

## Decision

`dist/registry/remotes.json` (schema `remotes.v1`, validated by `parseRegistry`) lists per remote a
stable version, an optional canary `{version, percent}` and previous versions. The shell picks one
version per remote: override (`?mfe=name@version` or the Platform page) → canary when
`fnv1a(sessionId:remote) % 100 < percent` → stable. A runtime plugin (`fetch` hook) verifies the
SHA-384 of each `mf-manifest.json` on the runtime's own, on-demand fetch; a mismatch shows the
accessible fallback and the Platform page reports `integrity-mismatch`. Entries must be relative
(same origin). `tools/publish-remote.ts` writes the registry; `registry/remotes.config.json` is its
desired state.

## Consequences

Only the manifest is integrity-checked; the remote entry and the chunks it names load without a
hash check (their content-hashed names are names, not verification). Since `remotes.json` lives on
the same host, the check catches a wrong or stale manifest, not a compromised host. The hook fails
closed: a manifest URL that is not in the registry is refused (security review SR-4). Manifests are
served `no-cache`, chunks `immutable`. Subresource Integrity on chunks (rspack's SRI plugin) is the
next step, not done in v1.
