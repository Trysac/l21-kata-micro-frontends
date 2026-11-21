# Agents

Read [CLAUDE.md](CLAUDE.md): same rules for every coding agent. Start with `node scripts/doctor.mjs`,
then `pnpm run ci`. The shell lives in `apps/shell/`, the remotes in `remotes/`, the shared
contracts in `packages/platform/`, the control SPA in `apps/control-spa/`, the build and registry
tools in `tools/` and `scripts/`. Remotes are good units for parallel agents: each one only depends
on `packages/` and its `mount` contract.
