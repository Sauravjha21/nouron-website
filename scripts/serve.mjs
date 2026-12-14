/**
 * Minimal static server for local development and end-to-end tests.
 *
 * It serves `dist/` and applies the rules in `dist/_headers`, so the security
 * headers (including the Content Security Policy) are exercised locally the
 * same way Cloudflare Pages applies them in production.
 *
 * Usage: node scripts/serve.mjs [port]   (default port 4173)
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

/** Content types for the file extensions this site uses. */
export const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
});

/**
 * @typedef {object} HeaderRule
 * @property {string} pattern - URL pattern, such as `/*` or `/fonts/*`.
 * @property {[string, string][]} headers - Header name/value pairs.
 */

/**
 * Parses a Cloudflare Pages `_headers` file (the subset this site uses:
 * exact paths and trailing `*` wildcards).
 *
 * @param {string} text - File contents.
 * @returns {HeaderRule[]} The rules in file order.
 */
export function parseHeadersFile(text) {
  /** @type {HeaderRule[]} */
  const rules = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      rules.push({ pattern: line.trim(), headers: [] });
    } else if (rules.length > 0) {
      const index = line.indexOf(':');
      if (index > 0) {
        rules.at(-1)?.headers.push([line.slice(0, index).trim(), line.slice(index + 1).trim()]);
      }
    }
  }
  return rules;
}

/**
 * Collects the headers that apply to a URL path.
 *
 * @param {HeaderRule[]} rules - Parsed `_headers` rules.
 * @param {string} urlPath - Request path, such as `/fonts/inter.woff2`.
 * @returns {Record<string, string>} Headers to send.
 */
export function headersFor(rules, urlPath) {
  /** @type {Record<string, string>} */
  const result = {};
  for (const rule of rules) {
    const matches = rule.pattern.endsWith('*')
      ? urlPath.startsWith(rule.pattern.slice(0, -1))
      : urlPath === rule.pattern;
    if (matches) for (const [name, value] of rule.headers) result[name] = value;
  }
  return result;
}

/**
 * Finds the file for a request path the way Cloudflare Pages does:
 * a folder serves its `index.html`, and `/about` serves `about.html`.
 *
 * @param {string} filePath - Path on disk built from the URL.
 * @returns {Promise<string>} The file to send.
 * @throws {Error} If no file matches.
 */
export async function resolveFile(filePath) {
  const info = await stat(filePath).catch(() => null);
  if (info?.isFile()) return filePath;
  if (info?.isDirectory()) {
    const index = path.join(filePath, 'index.html');
    if ((await stat(index).catch(() => null))?.isFile()) return index;
  }
  if (!path.extname(filePath)) {
    const html = `${filePath.replace(/[\\/]+$/, '')}.html`;
    if ((await stat(html).catch(() => null))?.isFile()) return html;
  }
  throw new Error(`No file for ${filePath}`);
}

/**
 * Starts the server.
 *
 * @param {number} port - Port to listen on (0 picks a free one).
 * @param {string} [root] - Folder to serve; defaults to `dist/`.
 * @returns {Promise<import('node:http').Server>} The running server.
 */
export async function start(port, root = ROOT) {
  const rules = parseHeadersFile(await readFile(path.join(root, '_headers'), 'utf8').catch(() => ''));

  const server = createServer(async (req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    let filePath = path.join(root, urlPath);
    // Never serve files outside dist/, nor the _headers file itself.
    const inside = filePath === root || filePath.startsWith(root + path.sep);
    if (!inside || path.basename(filePath) === '_headers') {
      res.writeHead(404).end('Not found');
      return;
    }
    try {
      filePath = await resolveFile(filePath);
      const body = await readFile(filePath);
      const type = MIME_TYPES[/** @type {keyof MIME_TYPES} */ (path.extname(filePath))];
      res.writeHead(200, {
        ...headersFor(rules, urlPath),
        'Content-Type': type ?? 'application/octet-stream',
      });
      res.end(body);
    } catch {
      const notFound = await readFile(path.join(root, '404.html')).catch(() => 'Not found');
      res
        .writeHead(404, { ...headersFor(rules, urlPath), 'Content-Type': MIME_TYPES['.html'] })
        .end(notFound);
    }
  });

  await new Promise((resolve) => server.listen(port, resolve));
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] ?? process.env.PORT ?? 4173);
  start(port).then(() => console.log(`Serving dist/ at http://localhost:${port}`));
}
