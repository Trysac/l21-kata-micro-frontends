# Security review

Scope: integrity model, CSP, XSS sinks, registry and override parsing, bus, service worker, local
server, secrets, supply chain, threat model. No high-severity findings; no XSS sinks; built pages
carry the CSP; no secrets in the tree or history. Resolution commit `26db2d8`.

| ID    | Severity | Finding                                                                                                                 | Resolution                                                                                                              |
| ----- | -------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| SR-1  | medium   | SHA-384 covers the manifest only; entry and chunks load unverified                                                      | Documented precisely (ADR-0005, threat model, SECURITY.md); SRI on chunks is the next step                              |
| SR-2  | medium   | Manifests cached `immutable` while versions were rebuilt in place                                                       | Fixed: manifests `no-cache`, chunks `immutable`, no rebuild of published versions                                       |
| SR-3  | low      | `parseRegistry` accepted `//host/…` and `/\host/…`                                                                      | Fixed: entries must match `../remotes/<name>/<semver>/mf-manifest.json`; JSON Schema + parity tests                     |
| SR-4  | low      | Integrity hook failed open for unlisted URLs                                                                            | Fixed: unlisted manifest URLs are rejected                                                                              |
| SR-5  | low      | `?mfe=` links silently pin older versions; old versions are today's code                                                | Fixed: banner on every page while a version is pinned; rebuild caveat documented                                        |
| SR-6  | low      | CSP meta only; no Trusted Types or report endpoint                                                                      | CSP now also sent as a header; Trusted Types and reporting left out of v1 (threat model)                                |
| SR-7  | low      | `/core/*` cacheable and `importScripts` may use the HTTP cache                                                          | Fixed: `/core/*` `no-cache`, worker registered with `updateViaCache: 'none'`; the polyfill stays pinned by the lockfile |
| SR-8  | info     | Remotes are not isolated from each other                                                                                | Documented: remotes are trusted code                                                                                    |
| SR-9  | info     | `serve.ts` comment outdated, duplicate CSP header keys                                                                  | Fixed                                                                                                                   |
| SR-10 | info     | `.gitleaks.toml` titled for another project, e2e test name inaccurate, missing review link, `_headers` listed as a test | Fixed                                                                                                                   |
