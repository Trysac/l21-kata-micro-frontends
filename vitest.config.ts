import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}', 'packages/**/*.test.ts'],
    environment: 'node',
    maxWorkers: 2,
    coverage: {
      provider: 'v8',
      // Pure logic and contracts (common sheet §6: ≥ 90 %). Composition (shell, MF runtime,
      // service worker) is covered by the e2e suites.
      include: [
        'packages/platform/src/**/*.ts',
        'packages/bus/src/**/*.ts',
        'packages/api-client/src/index.ts',
        'packages/tokens/src/contrast.ts',
        'remotes/leaderboard/src/model.ts',
      ],
      exclude: ['**/*.test.ts'],
      reporter: ['text', 'text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
