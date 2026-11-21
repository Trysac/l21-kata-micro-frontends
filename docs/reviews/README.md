# Reviews

Three independent, read-only reviews ran on 2026-11-21 against commit `684cb28`, each by a separate
agent that received the code and the sheet, not the author's conclusions. Fixes landed in
`26db2d8`; every figure in the README was regenerated afterwards.

UI/UX audit, 2026-11-21 (v1.0.1): [ux-audit-2026-11-21.md](ux-audit-2026-11-21.md): 0 high, 6 medium, 4
low; 8 fixed, 2 low left with reasons.

| Review                                       | Findings              | Fixed | Accepted / documented |
| -------------------------------------------- | --------------------- | ----- | --------------------- |
| [Code](code.md)                              | 13 + 2 notes          | 12    | 3                     |
| [Security](security.md)                      | 10                    | 7     | 3                     |
| [Architecture and evidence](architecture.md) | 12 + claim mismatches | 9     | 3                     |

Several findings overlapped (versions rebuilt in place, the registry's scheme check, integrity
covering only the manifest); they are listed in each review with the same resolution.
