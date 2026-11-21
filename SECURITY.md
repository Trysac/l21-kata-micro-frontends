# Security policy

- Static site with no server, no real accounts and no third-party requests: the backend is the L13
  core in a service worker, sign-in is a demo token issued in the visitor's own browser.
- CSP in a `<meta>` on every page: `default-src 'self'`, `script-src 'self'`, no `'unsafe-inline'`,
  no `'unsafe-eval'`, `object-src 'none'`. `dist/_headers` adds `frame-ancestors 'none'`, HSTS,
  `nosniff` and a Permissions-Policy. `scripts/check-dist.ts` verifies every page in `pnpm run ci`.
- Remotes come from a same-origin registry whose entries must match
  `../remotes/<name>/<semver>/mf-manifest.json`; the SHA-384 of each `mf-manifest.json` is checked
  before the federation runtime uses it, and unlisted manifests are refused (ADR-0005). Chunks are
  not hashed yet. Bus events are validated against a schema. Remotes are trusted code.
- Dependencies are pinned in `pnpm-lock.yaml`; `pnpm audit --audit-level high` (skipped when
  `CI_SKIP_NETWORK=1`) and gitleaks run in `pnpm run ci` and the pre-push hook. No GitHub
  automation (protocol §3.4). The vendored L13 core is pinned by SHA-256.

Report vulnerabilities privately to the repository owner. Threat model:
[docs/security/threat-model.md](docs/security/threat-model.md). Review:
[docs/reviews/security.md](docs/reviews/security.md).
