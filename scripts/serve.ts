/**
 * Minimal static server for dist/ (e2e, eval, metrics). Loopback only, port 22102 by default.
 * Mirrors Cloudflare Pages: directory index.html, 404.html, gzip for text types, and the rules of
 * dist/_headers (`*` splats and `:name` placeholders), so local runs cache like production.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? process.env.PORT ?? 22102);
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.yml': 'text/yaml',
  '.ndjson': 'application/x-ndjson',
  '.glb': 'model/gltf-binary',
  '.usdz': 'model/vnd.usdz+zip',
};

/** The deploy's _headers file (Cloudflare/Netlify syntax), so local runs cache like production. */
const rules: { pattern: string; headers: Record<string, string> }[] = [];
const headersFile = join(root, '_headers');
if (existsSync(headersFile))
  for (const line of readFileSync(headersFile, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) rules.push({ pattern: line.trim(), headers: {} });
    else {
      const [k, ...v] = line.trim().split(':');
      const rule = rules.at(-1);
      if (rule && k) rule.headers[k.toLowerCase()] = v.join(':').trim();
    }
  }
const matches = (pattern: string, path: string) => {
  const p = pattern.split('/');
  const q = path.split('/');
  for (let i = 0; i < p.length; i++) {
    if (p[i] === '*') return true;
    if (q[i] === undefined) return false;
    if (!p[i]?.startsWith(':') && p[i] !== q[i]) return false;
  }
  return p.length === q.length;
};
const headersFor = (path: string) =>
  Object.assign(
    {},
    ...rules.filter((r) => matches(r.pattern, path)).map((r) => r.headers),
  ) as Record<string, string>;

createServer((req, res) => {
  let path: string;
  try {
    path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  } catch {
    res.writeHead(400).end('bad request');
    return;
  }
  let file = normalize(join(root, path));
  if (file !== root && !file.startsWith(root + sep)) {
    res.writeHead(403).end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  const headers: Record<string, string> = {
    'x-content-type-options': 'nosniff',
    'content-security-policy': "frame-ancestors 'none'",
    ...headersFor(path),
  };
  if (!existsSync(file)) {
    const nf = join(root, '404.html');
    res
      .writeHead(404, { ...headers, 'content-type': types['.html'] ?? 'text/html' })
      .end(existsSync(nf) ? readFileSync(nf) : 'not found');
    return;
  }
  const type = types[extname(file)] ?? 'application/octet-stream';
  const body = readFileSync(file);
  const compressible = /^(text\/|application\/(json|xml|manifest\+json)|image\/svg)/.test(type);
  if (compressible && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
    res
      .writeHead(200, {
        ...headers,
        'content-type': type,
        'content-encoding': 'gzip',
        vary: 'Accept-Encoding',
      })
      .end(gzipSync(body));
    return;
  }
  res.writeHead(200, { ...headers, 'content-type': type }).end(body);
}).listen(port, '127.0.0.1', () => {
  console.log(`serving ${root} on http://127.0.0.1:${String(port)}`);
});
