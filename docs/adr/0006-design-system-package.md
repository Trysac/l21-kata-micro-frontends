# ADR-0006 — The design system as a build-time package, not a remote

- Status: accepted · Date: 2026-11-21

## Context

A design system served as a remote would let it change under every remote at run time.

## Decision

`packages/ds` (tokens generated from `packages/tokens`, React components, one CSS file) is a
workspace package compiled into the shell and shared as a singleton (ADR-0002). Its CSS is loaded
once by the shell's frame.

## Consequences

A design-system change is a release of the shell (and of remotes that need new components). The
visual test compares the MFE and the control against one baseline per page.
