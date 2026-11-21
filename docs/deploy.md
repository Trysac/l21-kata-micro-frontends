# Deploy

Target: **Cloudflare Pages** on `mfe.<PORTFOLIO_DOMAIN>` (wave 2 rule 4: where the sheet says
GitHub Pages, read Cloudflare Pages; protocol §7). Nothing is deployed yet: it needs Miguel's
Cloudflare token and domain (docs/handoff/miguel-checklist.md).

Why a (sub)domain and not a sub-path: the app uses root-relative URLs (`/sw.js` with scope `/`,
`/registry/remotes.json`, `/remotes/…`, `/core/…`). A project page under `user.github.io/repo/`
would need every one of them rewritten and the service-worker scope narrowed.

## Full deploy

```sh
PORTFOLIO_DOMAIN=… CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/deploy.ts
```

Builds everything (`scripts/build-all.ts`), re-runs `scripts/check-dist.ts`, then
`wrangler pages deploy dist --project-name katajam-mfe` with the pinned wrangler 4.166.0.

## One remote

```sh
… node scripts/deploy.ts --remote judging
```

Rebuilds that remote's versions and the registry into the existing `dist/` and uploads. Cloudflare
Pages uploads only changed files, so the shell's files are not touched.

## Headers

`dist/_headers` (written by the build): `nosniff`, `Referrer-Policy`, HSTS,
`frame-ancestors 'none'`, `Permissions-Policy`; `no-cache` for `/sw.js` and `/registry/*`;
`immutable` for `/remotes/*`, `/static/*` and `/control/static/*`. The CSP itself is a meta tag in
each HTML page, so it also holds on hosts that ignore `_headers`. `scripts/serve.ts` applies the
same file locally, so e2e and eval see production caching.

## Cost

Static hosting on the free tier: fixed cost 0.
