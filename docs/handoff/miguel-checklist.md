# Miguel checklist (L21 · KataJam micro-frontends)

Everything below needs Miguel's accounts or decisions. The factory left exact commands.

1. **Decide on the cold-visit LCP** ([ADR-0012](../adr/0012-accept-cold-lcp-cost.md)): the MFE's
   first visit misses LCP < 2.0 s by ~0.4 s (control passes). Recommendation: accept it as the
   kata's measured result. Alternative: fund Early Hints / preload headers from the publish step.
2. **Cloudflare**: token + domain, then
   `PORTFOLIO_DOMAIN=… CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/deploy.ts`
   (docs/deploy.md). Subdomain proposed: `mfe`. Then set `links.demo` in `portfolio.yaml`.
3. **Repository visibility**: private by your rule; wave 2 rule 3 would make it public at §9.
   `portfolio.yaml` has `visibility: private` and `draft: true` until you decide.
4. **Tag of L13**: the core is pinned to L13 commit `00e684a` because L13 has no release tag yet;
   when it gets one, follow "Update the L13 core" in docs/runbook.md.
5. **Firefox and WebKit runs**: `E2E_ENGINES=all pnpm e2e` on a machine where Playwright's
   Firefox and WebKit start (only Chromium was run on this laptop).
6. **English review** of the UI texts and the README.
7. **Resonar** `project-release.v1`: `node scripts/release.ts 1.0.0` wrote
   `evidence/2026-11-21/project-release.json`; confirm the texts and the URL once deployed.
8. **README GIF** (sheet §10): a 20 s capture of the version selector and the canary, to replace
   the static screenshots.
