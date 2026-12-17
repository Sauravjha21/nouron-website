/**
 * Build step: turns `src/` into the deployable site in `dist/`.
 *
 * 1. Copies static files (CSS, JS, fonts, icons, _headers) as they are.
 * 2. For every page in PAGES, expands `<!-- @include name.html -->` comments
 *    with the matching file from `src/partials/`, so the header, contact
 *    section and footer are written once and shared by all pages.
 * 3. Marks the current page in the navigation with `aria-current="page"`.
 * 4. Injects the Web3Forms access key from the WEB3FORMS_ACCESS_KEY environment
 *    variable (set in Cloudflare Pages > Settings > Variables), so the key is
 *    never committed to Git.
 * 5. If SITE_URL is set (for example https://nouron.ai), writes a sitemap.
 *
 * Usage: node scripts/build.mjs
 */

import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SRC_DIR = path.join(ROOT, 'src');
export const DIST_DIR = path.join(ROOT, 'dist');
export const KEY_PLACEHOLDER = '__WEB3FORMS_ACCESS_KEY__';

/**
 * @typedef {object} PageSpec
 * @property {string} file - Source file in `src/`, also the output name in `dist/`.
 * @property {string} urlPath - Public address of the page (Cloudflare drops `.html`).
 * @property {string | null} nav - `data-nav` value of the menu item for this page.
 * @property {boolean} form - Whether the page has the contact form (and so needs the key).
 */

/** @type {readonly PageSpec[]} */
export const PAGES = Object.freeze([
  { file: 'index.html', urlPath: '/', nav: 'home', form: false },
  // The contact form lives on the Services page only.
  { file: 'services.html', urlPath: '/services', nav: 'services', form: true },
  { file: 'about.html', urlPath: '/about', nav: 'about', form: false },
  { file: 'work.html', urlPath: '/work', nav: 'work', form: false },
  { file: '404.html', urlPath: null, nav: null, form: false },
]);

/** Matches `<!-- @include header.html -->`, capturing the file name. */
const INCLUDE_PATTERN = /<!--\s*@include\s+([\w.-]+\.html)\s*-->/g;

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
 * Replaces the access key placeholder in a page.
 *
 * @param {string} html - Page source.
 * @param {string | undefined} key - Access key, or undefined to leave the placeholder.
 * @param {object} [options]
 * @param {boolean} [options.required] - Throw if the page has no placeholder.
 * @returns {string} The page with the key filled in.
 * @throws {Error} If a key is given but is malformed, or a required placeholder is missing.
 */
export function injectAccessKey(html, key, { required = true } = {}) {
  if (!html.includes(KEY_PLACEHOLDER)) {
    if (required) throw new Error(`Placeholder ${KEY_PLACEHOLDER} not found in the page`);
    return html;
  }
  if (key === undefined || key === '') return html;
  if (!isValidAccessKey(key)) {
    throw new Error('WEB3FORMS_ACCESS_KEY does not look like a Web3Forms key (expected a UUID)');
  }
  return html.replaceAll(KEY_PLACEHOLDER, key.trim());
}

/**
 * Expands `<!-- @include name.html -->` comments, including nested ones.
 *
 * @param {string} html - Page source.
 * @param {(name: string) => Promise<string>} load - Returns the text of a partial.
 * @param {string[]} [stack] - Partials being expanded, used to catch include loops.
 * @returns {Promise<string>} The page with every include replaced.
 * @throws {Error} On an include loop or a missing partial.
 */
export async function resolveIncludes(html, load, stack = []) {
  const names = [...new Set([...html.matchAll(INCLUDE_PATTERN)].map((match) => match[1]))];
  /** @type {Map<string, string>} */
  const expanded = new Map();
  for (const name of names) {
    if (stack.includes(name)) throw new Error(`Include loop: ${[...stack, name].join(' -> ')}`);
    let text;
    try {
      text = await load(name);
    } catch {
      throw new Error(`Partial not found: ${name}`);
    }
    expanded.set(name, await resolveIncludes(text.trimEnd(), load, [...stack, name]));
  }
  return html.replace(INCLUDE_PATTERN, (_match, name) => /** @type {string} */ (expanded.get(name)));
}

/**
 * Adds `aria-current="page"` to the navigation item for the current page.
 *
 * @param {string} html - Page source with `data-nav="..."` markers.
 * @param {string | null} nav - The marker of the current page, or null for none.
 * @returns {string} The page with the current item marked.
 */
export function markCurrentNav(html, nav) {
  if (!nav) return html;
  return html.replaceAll(`data-nav="${nav}"`, `data-nav="${nav}" aria-current="page"`);
}

/**
 * Builds a sitemap listing the given pages.
 *
 * @param {string} siteUrl - Public site address, such as https://nouron.ai.
 * @param {string[]} [paths] - Page paths to list.
 * @param {Date} [now] - Date used for `lastmod`.
 * @returns {string} Sitemap XML.
 */
export function buildSitemap(siteUrl, paths = ['/'], now = new Date()) {
  const url = new URL(siteUrl);
  if (url.protocol !== 'https:') throw new Error('SITE_URL must start with https://');
  const lastmod = now.toISOString().slice(0, 10);
  const entries = paths.map(
    (pagePath) => `  <url><loc>${url.origin}${pagePath}</loc><lastmod>${lastmod}</lastmod></url>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * Short fingerprint of some file contents, used to bust browser caches.
 *
 * @param {(string | Buffer)[]} contents - The contents to fingerprint, in a stable order.
 * @returns {string} The first 10 hex characters of their SHA-256 hash.
 */
export function fingerprint(contents) {
  const hash = createHash('sha256');
  for (const content of contents) hash.update(content);
  return hash.digest('hex').slice(0, 10);
}

/**
 * Adds a version to the stylesheet and script URLs, so that browsers fetch the
 * new files after every change instead of using an old cached copy.
 *
 * @param {string} html - A built page.
 * @param {{ css: string, js: string }} versions - Fingerprints of the CSS and the JavaScript.
 * @returns {string} The page with versioned asset URLs.
 */
export function versionAssets(html, versions) {
  return html
    .replaceAll('href="/css/styles.css"', `href="/css/styles.css?v=${versions.css}"`)
    .replaceAll('src="/js/main.js"', `src="/js/main.js?v=${versions.js}"`);
}

/**
 * Reads every file in a folder tree, sorted by path.
 *
 * @param {string} dir - The folder.
 * @returns {Promise<Buffer[]>} File contents.
 */
async function readTree(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();
  return Promise.all(files.map((file) => readFile(file)));
}

/**
 * Runs the full build.
 *
 * @param {NodeJS.ProcessEnv} [env] - Environment to read settings from.
 * @param {{ srcDir?: string, distDir?: string }} [dirs] - Folder overrides, for tests.
 * @returns {Promise<{ keyInjected: boolean, pages: string[] }>} What the build did.
 */
export async function build(env = process.env, { srcDir = SRC_DIR, distDir = DIST_DIR } = {}) {
  const key = env.WEB3FORMS_ACCESS_KEY;
  // On Cloudflare Pages production builds, a missing key is a mistake: fail loudly.
  if (env.CF_PAGES === '1' && env.CF_PAGES_BRANCH === 'main' && !key) {
    throw new Error('WEB3FORMS_ACCESS_KEY is not set for the production build');
  }

  const partialsDir = path.join(srcDir, 'partials');
  const loadPartial = (/** @type {string} */ name) => readFile(path.join(partialsDir, name), 'utf8');

  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });
  // Copy everything except the partials, which only exist to be included.
  await cp(srcDir, distDir, {
    recursive: true,
    filter: (source) => source !== partialsDir && !source.startsWith(partialsDir + path.sep),
  });

  const versions = {
    css: fingerprint(await readTree(path.join(srcDir, 'css'))),
    js: fingerprint(await readTree(path.join(srcDir, 'js'))),
  };

  for (const page of PAGES) {
    const source = await readFile(path.join(srcDir, page.file), 'utf8');
    let html = await resolveIncludes(source, loadPartial);
    html = markCurrentNav(html, page.nav);
    html = injectAccessKey(html, key, { required: page.form });
    html = versionAssets(html, versions);
    await writeFile(path.join(distDir, page.file), html);
  }

  if (env.SITE_URL) {
    const paths = PAGES.flatMap((page) => (page.urlPath ? [page.urlPath] : []));
    await writeFile(path.join(distDir, 'sitemap.xml'), buildSitemap(env.SITE_URL, paths));
    const robots = await readFile(path.join(distDir, 'robots.txt'), 'utf8');
    const sitemapUrl = `${new URL(env.SITE_URL).origin}/sitemap.xml`;
    await writeFile(path.join(distDir, 'robots.txt'), `${robots.trimEnd()}\n\nSitemap: ${sitemapUrl}\n`);
  }

  return { keyInjected: Boolean(key), pages: PAGES.map((page) => page.file) };
}

// Run when called directly (not when imported by tests).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build()
    .then(({ keyInjected, pages }) => {
      const note = keyInjected ? '' : ' (no WEB3FORMS_ACCESS_KEY: contact form disabled)';
      console.log(`Built ${pages.length} pages to dist/${note}`);
    })
    .catch((error) => {
      console.error(`Build failed: ${error.message}`);
      process.exit(1);
    });
}
