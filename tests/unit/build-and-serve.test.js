/**
 * Runs the real build into a temporary folder, then serves it with the local
 * server, checking the output files and the headers end to end.
 *
 * @vitest-environment node
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build, KEY_PLACEHOLDER } from '../../scripts/build.mjs';
import { start } from '../../scripts/serve.mjs';

const KEY = '3f2b1c4d-0000-4000-8000-123456789abc';
let tmp;

beforeAll(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'nouron-build-'));
});

afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

describe('build', () => {
  it('copies the site and injects the key', async () => {
    const distDir = path.join(tmp, 'with-key');
    const result = await build({ WEB3FORMS_ACCESS_KEY: KEY }, { distDir });
    expect(result.keyInjected).toBe(true);
    const html = await readFile(path.join(distDir, 'index.html'), 'utf8');
    expect(html).toContain(`value="${KEY}"`);
    expect(html).not.toContain(KEY_PLACEHOLDER);
    await expect(access(path.join(distDir, '_headers'))).resolves.toBeUndefined();
    await expect(access(path.join(distDir, 'sitemap.xml'))).rejects.toThrow();
  });

  it('keeps the placeholder without a key', async () => {
    const distDir = path.join(tmp, 'no-key');
    expect((await build({}, { distDir })).keyInjected).toBe(false);
    expect(await readFile(path.join(distDir, 'index.html'), 'utf8')).toContain(KEY_PLACEHOLDER);
  });

  it('writes a sitemap and links it from robots.txt when SITE_URL is set', async () => {
    const distDir = path.join(tmp, 'sitemap');
    await build({ SITE_URL: 'https://nouron.ai' }, { distDir });
    expect(await readFile(path.join(distDir, 'sitemap.xml'), 'utf8')).toContain('https://nouron.ai/');
    expect(await readFile(path.join(distDir, 'robots.txt'), 'utf8')).toContain(
      'Sitemap: https://nouron.ai/sitemap.xml',
    );
  });

  it('fails a Cloudflare production build that has no key', async () => {
    const env = { CF_PAGES: '1', CF_PAGES_BRANCH: 'main' };
    await expect(build(env, { distDir: path.join(tmp, 'prod') })).rejects.toThrow(/not set/);
  });
});

describe('local server', () => {
  let server;
  let base;

  beforeAll(async () => {
    const distDir = path.join(tmp, 'served');
    await build({}, { distDir });
    server = await start(0, distDir);
    base = `http://localhost:${server.address().port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  it('serves the home page with security headers', async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(res.headers.get('content-security-policy')).toContain("script-src 'self'");
    expect(res.headers.get('strict-transport-security')).toContain('max-age=');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
  });

  it('serves fonts with long-lived caching', async () => {
    const res = await fetch(`${base}/fonts/inter-latin-var.woff2`);
    expect(res.headers.get('content-type')).toBe('font/woff2');
    expect(res.headers.get('cache-control')).toContain('immutable');
  });

  it('does not expose the _headers file', async () => {
    expect((await fetch(`${base}/_headers`)).status).toBe(404);
  });

  it('returns 404 for missing files', async () => {
    expect((await fetch(`${base}/nope.html`)).status).toBe(404);
  });
});
