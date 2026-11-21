# Contributing

- Node 24 through `corepack pnpm` (pnpm downloads it for this project), Python tools in
  `.tools/venv` (pyyaml, jsonschema) for the manifest check. Ports 22100–22199 on 127.0.0.1 only.
- Conventional Commits in English; `main` only. A change scenario or a larger change goes on a
  branch, is merged with `--no-ff` after `pnpm run ci` is green (pre-push hook), and the branch is
  deleted (tags keep its ends).
- Remotes never import another remote; shared code goes in `packages/`.
- Figures in docs come from `evidence/` and `metrics/`; never type them.
- Every session, error and validation run goes to `devlog/` (schema `devlog.v1`).
