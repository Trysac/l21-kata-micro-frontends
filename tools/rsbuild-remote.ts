/**
 * Rsbuild + Module Federation 2 configuration of a remote (one per remotes/<name>/). Output goes
 * to dist/remotes/<name>/<version>/ with an mf-manifest.json; `publicPath: 'auto'` lets the same
 * build be served from any versioned folder. Shared singletons: react, react-dom and @katajam/ds
 * (L21 §3); the Svelte remote shares nothing.
 *
 * Environment: REMOTE_VERSION overrides the package version (publishing an older UI variant),
 * JUDGING_UI selects the judging UI of that version ('select' for 1.x, 'stars' for 2.x).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type RsbuildConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginSvelte } from '@rsbuild/plugin-svelte';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';

export const ROOT = join(import.meta.dirname, '..');

/**
 * Page CSP (L21 §8): scripts, styles and data only from this origin; no eval, no inline code.
 * The one exception is Cloudflare Web Analytics (cookieless): the beacon script that Cloudflare
 * Pages injects and the endpoint it reports to.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://cloudflareinsights.com",
  "worker-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export const SHARED_REACT = {
  react: { singleton: true, requiredVersion: '^19.0.0' },
  'react-dom': { singleton: true, requiredVersion: '^19.0.0' },
  // Subpaths are separate shared modules: without these each remote bundled its own
  // react-dom/client (about 60 KB gzip each), caught by check-dist (devlog E012).
  'react-dom/client': { singleton: true, requiredVersion: '^19.0.0' },
  'react/jsx-runtime': { singleton: true, requiredVersion: '^19.0.0' },
  '@katajam/ds': { singleton: true, requiredVersion: '^1.0.0' },
} as const;

export function remoteConfig(opts: { name: string; dir: string; svelte?: boolean }): RsbuildConfig {
  const pkg = JSON.parse(readFileSync(join(opts.dir, 'package.json'), 'utf8')) as {
    version: string;
  };
  const version = process.env.REMOTE_VERSION ?? pkg.version;
  const judgingUi = process.env.JUDGING_UI ?? (version.startsWith('1.') ? 'select' : 'stars');
  return defineConfig({
    root: opts.dir,
    plugins: [
      opts.svelte
        ? pluginSvelte({ svelteLoaderOptions: { compilerOptions: { customElement: true } } })
        : pluginReact(),
      pluginModuleFederation({
        name: `mfe_${opts.name}`,
        exposes: { './mount': opts.svelte ? './src/mount.ts' : './src/mount.tsx' },
        shared: opts.svelte ? {} : SHARED_REACT,
        manifest: true,
        dts: false,
        // The shell provides the federation runtime once (provideExternalRuntime); remotes do not
        // carry their own copy (ADR 0003).
        experiments: { externalRuntime: true },
      }),
    ],
    source: {
      entry: { index: opts.svelte ? './src/mount.ts' : './src/mount.tsx' },
      define: {
        __REMOTE_VERSION__: JSON.stringify(version),
        __JUDGING_UI__: JSON.stringify(judgingUi),
      },
    },
    output: {
      distPath: { root: join(ROOT, 'dist', 'remotes', opts.name, version) },
      assetPrefix: 'auto',
      cleanDistPath: true,
      filenameHash: true,
      sourceMap: false,
    },
    html: { template: undefined },
    tools: { htmlPlugin: false },
  });
}
