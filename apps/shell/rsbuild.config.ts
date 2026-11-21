/**
 * The shell: React 19 host of the Module Federation 2 runtime. Remotes are registered at run time
 * from remotes.json (no remote is known at build time). It provides the federation runtime and the
 * singletons to every remote. Output: dist/ root (the remotes go to dist/remotes/).
 */
import { join } from 'node:path';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';
import { CSP, ROOT, SHARED_REACT } from '../../tools/rsbuild-remote.ts';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [
    pluginReact(),
    pluginModuleFederation({
      name: 'shell',
      remotes: {},
      shared: SHARED_REACT,
      dts: false,
      experiments: { provideExternalRuntime: true },
    }),
  ],
  source: { entry: { index: './src/index.ts' } },
  html: {
    title: 'KataJam · micro-frontends',
    meta: {
      description:
        'KataJam participant and judge app: a shell and five remotes composed at run time with Module Federation 2.',
    },
    tags: [
      // Fetched in parallel with the entry script instead of after the bootstrap chunks.
      {
        tag: 'link',
        attrs: {
          rel: 'preload',
          href: '/registry/remotes.json',
          as: 'fetch',
          crossorigin: 'anonymous',
        },
        head: true,
      },
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        head: true,
        append: false,
      },
    ],
    template: join(import.meta.dirname, 'index.html'),
  },
  // The async boundary costs a round trip: preload its chunks with the entry (devlog E013).
  performance: { preload: { type: 'async-chunks' } },
  output: {
    distPath: { root: join(ROOT, 'dist') },
    assetPrefix: '/',
    cleanDistPath: false,
    filenameHash: true,
    sourceMap: false,
  },
  server: { host: '127.0.0.1', port: 22100 },
});
