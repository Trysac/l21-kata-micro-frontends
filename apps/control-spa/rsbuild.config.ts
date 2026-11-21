/**
 * Control SPA: one React build with lazy routes (code splitting by route), served from
 * dist/control/. No Module Federation: shared packages are ordinary imports.
 */
import { join } from 'node:path';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { CSP, ROOT } from '../../tools/rsbuild-remote.ts';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [pluginReact()],
  source: { entry: { index: './src/main.tsx' } },
  html: {
    title: 'KataJam · control SPA',
    meta: {
      description:
        'KataJam participant and judge app built as one modular React SPA (control of the micro-frontends kata).',
    },
    tags: [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        head: true,
        append: false,
      },
    ],
    template: join(import.meta.dirname, '..', 'shell', 'index.html'),
  },
  output: {
    distPath: { root: join(ROOT, 'dist', 'control') },
    assetPrefix: '/control/',
    cleanDistPath: true,
    filenameHash: true,
    sourceMap: false,
  },
  server: { host: '127.0.0.1', port: 22101 },
});
