# Threat model

Scope: the static site (shell, remotes, control, registry, service-worker core). No server, no real
accounts: sign-in is a demo token issued by the core in the visitor's own browser, and all data
lives in that browser.

| Asset / boundary    | Threat                                                    | Control                                                                                                                                                                                                                                                       | Tested by                                       |
| ------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Remote code         | A tampered or wrong `mf-manifest.json` loads foreign code | SHA-384 of each manifest checked in the runtime's fetch hook, which also refuses unlisted manifests. Gap: the remote entry and chunks are not hashed (anyone able to rewrite them on the host can rewrite `remotes.json` too); SRI on chunks is the next step | `e2e/platform.spec.ts` (integrity mismatch)     |
| Registry            | Entry pointing to another origin                          | `parseRegistry` and `schemas/remotes.v1.schema.json` accept only `../remotes/<name>/<semver>/mf-manifest.json` (scheme-relative and backslash forms rejected); CSP `script-src 'self'`                                                                        | unit tests                                      |
| Page                | XSS through injected markup or inline script              | React/Svelte escaping, no `dangerouslySetInnerHTML`/`{@html}`, CSP without `unsafe-inline` or `eval`                                                                                                                                                          | `scripts/check-dist.ts`, eslint-plugin-security |
| Bus                 | A remote (or any script) dispatches malformed events      | Schema validation on emit and on receipt; invalid events dropped                                                                                                                                                                                              | `e2e/platform.spec.ts`, unit tests              |
| Shared dependencies | A remote ships its own React (version skew, size)         | Singletons with semver ranges; gate on what each remote loads                                                                                                                                                                                                 | `scripts/check-dist.ts`                         |
| Framing             | Clickjacking                                              | `frame-ancestors 'none'`                                                                                                                                                                                                                                      | configuration (`_headers`), not tested          |
| Session             | Token theft                                               | Demo token only, in `sessionStorage` (per tab); no real credentials exist                                                                                                                                                                                     | —                                               |
| Supply chain        | Vulnerable or malicious packages                          | Exact pins and lockfile, `pnpm audit --audit-level high` and gitleaks in every `pnpm run ci` / pre-push                                                                                                                                                       | `pnpm run ci`                                   |
| Backend core        | Drift from the reviewed L13 build                         | SHA-256 of the vendored files checked at build time                                                                                                                                                                                                           | `scripts/build-all.ts`                          |

| Version pinning | A shared link (`?mfe=`) keeps someone on an older version | A banner shows every pinned version on every page, with a link to the Platform page | manual |

Remotes are fully trusted code: they share one page, `sessionStorage` and the bus, and every
remote receives the session token in `ctx`. The bus checks the shape of an event, not who sent it.

Out of scope for v1: Subresource Integrity on individual chunks (ADR-0005), Trusted Types, a CSP
`report-uri`.
Report issues as described in [SECURITY.md](../../SECURITY.md).
