# ADR-0008 — One federation runtime, provided by the shell

- Status: accepted · Date: 2026-11-21

## Context

By default every remote bundles its own Module Federation runtime (33 KB each, devlog E004).

## Decision

The shell uses `experiments.provideExternalRuntime`; remotes use `experiments.externalRuntime`.
The runtime ships once, in the shell entry.

## Consequences

Remotes only run under a host that provides the runtime (the shell). Remotes are 16–21 KB gzip each.
