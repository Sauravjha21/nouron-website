import { describe, expect, it } from 'vitest';
import {
  fingerprint,
  versionAssets,
  buildSitemap,
  injectAccessKey,
  isValidAccessKey,
  KEY_PLACEHOLDER,
  markCurrentNav,
  resolveIncludes,
} from '../../scripts/build.mjs';

const KEY = '3f2b1c4d-0000-4000-8000-123456789abc';
const html = `<input name="access_key" value="${KEY_PLACEHOLDER}">`;

describe('isValidAccessKey', () => {
  it('accepts a UUID', () => expect(isValidAccessKey(KEY)).toBe(true));
  it.each(['', 'abc', `${KEY}x`, undefined])('rejects %j', (key) =>
    expect(isValidAccessKey(key)).toBe(false),
  );
});

describe('injectAccessKey', () => {
  it('replaces the placeholder', () => {
    expect(injectAccessKey(html, KEY)).toBe(`<input name="access_key" value="${KEY}">`);
  });

  it('leaves the placeholder when no key is given', () => {
    expect(injectAccessKey(html, undefined)).toBe(html);
    expect(injectAccessKey(html, '')).toBe(html);
  });

  it('refuses a malformed key, so nothing odd is written into the page', () => {
    expect(() => injectAccessKey(html, '"><script>')).toThrow(/UUID/);
  });

  it('fails if a page that needs the form lost its placeholder', () => {
    expect(() => injectAccessKey('<p>no form</p>', KEY)).toThrow(/not found/);
  });

  it('allows pages without a form when not required', () => {
    expect(injectAccessKey('<p>no form</p>', KEY, { required: false })).toBe('<p>no form</p>');
  });
});

describe('resolveIncludes', () => {
  const partials = {
    'a.html': '<p>A</p>\n',
    'outer.html': '<div><!-- @include a.html --></div>',
    'loop1.html': '<!-- @include loop2.html -->',
    'loop2.html': '<!-- @include loop1.html -->',
  };
  const load = async (name) => {
    if (!(name in partials)) throw new Error('ENOENT');
    return partials[name];
  };

  it('replaces include comments, trimming trailing whitespace', async () => {
    await expect(resolveIncludes('x<!-- @include a.html -->y', load)).resolves.toBe('x<p>A</p>y');
  });

  it('expands nested includes and repeats', async () => {
    const out = await resolveIncludes('<!--@include outer.html--><!-- @include a.html -->', load);
    expect(out).toBe('<div><p>A</p></div><p>A</p>');
  });

  it('leaves ordinary comments alone', async () => {
    await expect(resolveIncludes('<!-- note -->', load)).resolves.toBe('<!-- note -->');
  });

  it('reports a missing partial by name', async () => {
    await expect(resolveIncludes('<!-- @include nope.html -->', load)).rejects.toThrow(
      'Partial not found: nope.html',
    );
  });

  it('detects include loops', async () => {
    await expect(resolveIncludes('<!-- @include loop1.html -->', load)).rejects.toThrow(/Include loop/);
  });
});

describe('markCurrentNav', () => {
  const nav = '<a data-nav="about">About</a><a data-nav="work">My work</a>';

  it('marks only the matching item', () => {
    expect(markCurrentNav(nav, 'work')).toBe(
      '<a data-nav="about">About</a><a data-nav="work" aria-current="page">My work</a>',
    );
  });

  it('marks nothing on pages without a menu item', () => {
    expect(markCurrentNav(nav, null)).toBe(nav);
  });
});

describe('buildSitemap', () => {
  it('lists every page', () => {
    const xml = buildSitemap(
      'https://nouron.ai/some/path',
      ['/', '/about'],
      new Date('2026-01-02T03:04:05Z'),
    );
    expect(xml).toContain('<loc>https://nouron.ai/</loc>');
    expect(xml).toContain('<loc>https://nouron.ai/about</loc>');
    expect(xml).toContain('<lastmod>2026-01-02</lastmod>');
  });

  it('defaults to the home page', () => {
    expect(buildSitemap('https://nouron.ai')).toContain('<loc>https://nouron.ai/</loc>');
  });

  it('requires https', () => {
    expect(() => buildSitemap('http://nouron.ai')).toThrow(/https/);
  });
});

describe('fingerprint and versionAssets', () => {
  it('gives the same short fingerprint for the same contents, and a new one when they change', () => {
    const a = fingerprint(['body {}', 'a {}']);
    expect(a).toMatch(/^[0-9a-f]{10}$/);
    expect(fingerprint(['body {}', 'a {}'])).toBe(a);
    expect(fingerprint(['body { color: red }', 'a {}'])).not.toBe(a);
  });

  it('adds the versions to the stylesheet and script URLs', () => {
    const html =
      '<link rel="stylesheet" href="/css/styles.css"><script type="module" src="/js/main.js"></script>';
    expect(versionAssets(html, { css: 'abc', js: 'def' })).toBe(
      '<link rel="stylesheet" href="/css/styles.css?v=abc"><script type="module" src="/js/main.js?v=def"></script>',
    );
  });
});
