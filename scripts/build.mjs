/**
 * Build step: copies `src/` to `dist/` and injects the Web3Forms access key.
 *
 * The key comes from the WEB3FORMS_ACCESS_KEY environment variable (set it in
 * Cloudflare Pages > Settings > Variables), so it is never committed to Git.
 * If SITE_URL is set (for example https://nouron.ai), a sitemap is written too.
 *
 * Usage: node scripts/build.mjs
 */

import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SRC_DIR = path.join(ROOT, 'src');
export const DIST_DIR = path.join(ROOT, 'dist');
export const KEY_PLACEHOLDER = '__WEB3FORMS_ACCESS_KEY__';

/** Web3Forms access keys are UUIDs. */
const KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Checks that a value has the shape of a Web3Forms access key.
 *
 * @param {string | undefined} key - Candidate key.
 * @returns {boolean} `true` for a UUID-shaped key.
 */
export function isValidAccessKey(key) {
  return typeof key === 'string' && KEY_PATTERN.test(key.trim());
}

/**
 * Replaces the access key placeholder in the page.
 *
 * @param {string} html - Page source containing the placeholder.
 * @param {string | undefined} key - Access key, or undefined to leave the placeholder.
 * @returns {string} The page with the key filled in.
 * @throws {Error} If a key is given but is malformed, or the page has no placeholder.
 */
export function injectAccessKey(html, key) {
  if (!html.includes(KEY_PLACEHOLDER)) {
    throw new Error(`Placeholder ${KEY_PLACEHOLDER} not found in index.html`);
  }
  if (key === undefined || key === '') return html;
  if (!isValidAccessKey(key)) {
    throw new Error('WEB3FORMS_ACCESS_KEY does not look like a Web3Forms key (expected a UUID)');
  }
  return html.replaceAll(KEY_PLACEHOLDER, key.trim());
}

/**
 * Builds a minimal sitemap for the one-page site.
 *
 * @param {string} siteUrl - Public site address, such as https://nouron.ai.
 * @param {Date} [now] - Date used for `lastmod`.
 * @returns {string} Sitemap XML.
 */
export function buildSitemap(siteUrl, now = new Date()) {
  const url = new URL(siteUrl);
  if (url.protocol !== 'https:') throw new Error('SITE_URL must start with https://');
  const loc = `${url.origin}/`;
  const lastmod = now.toISOString().slice(0, 10);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`,
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * Runs the full build.
 *
 * @param {NodeJS.ProcessEnv} [env] - Environment to read settings from.
 * @param {{ srcDir?: string, distDir?: string }} [dirs] - Folder overrides, for tests.
 * @returns {Promise<{ keyInjected: boolean }>} What the build did.
 */
export async function build(env = process.env, { srcDir = SRC_DIR, distDir = DIST_DIR } = {}) {
  const key = env.WEB3FORMS_ACCESS_KEY;
  // On Cloudflare Pages production builds, a missing key is a mistake: fail loudly.
  if (env.CF_PAGES === '1' && env.CF_PAGES_BRANCH === 'main' && !key) {
    throw new Error('WEB3FORMS_ACCESS_KEY is not set for the production build');
  }

  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });
  await cp(srcDir, distDir, { recursive: true });

  const indexPath = path.join(distDir, 'index.html');
  const html = await readFile(indexPath, 'utf8');
  await writeFile(indexPath, injectAccessKey(html, key));

  if (env.SITE_URL) {
    await writeFile(path.join(distDir, 'sitemap.xml'), buildSitemap(env.SITE_URL));
    const robots = await readFile(path.join(distDir, 'robots.txt'), 'utf8');
    const sitemapUrl = `${new URL(env.SITE_URL).origin}/sitemap.xml`;
    await writeFile(path.join(distDir, 'robots.txt'), `${robots.trimEnd()}\n\nSitemap: ${sitemapUrl}\n`);
  }

  return { keyInjected: Boolean(key) };
}

// Run when called directly (not when imported by tests).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build()
    .then(({ keyInjected }) => {
      console.log(`Built to dist/${keyInjected ? '' : ' (no WEB3FORMS_ACCESS_KEY: contact form disabled)'}`);
    })
    .catch((error) => {
      console.error(`Build failed: ${error.message}`);
      process.exit(1);
    });
}
