import { describe, expect, it } from 'vitest';
import { buildSitemap, injectAccessKey, isValidAccessKey, KEY_PLACEHOLDER } from '../../scripts/build.mjs';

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

  it('fails if the page lost its placeholder', () => {
    expect(() => injectAccessKey('<p>no form</p>', KEY)).toThrow(/not found/);
  });
});

describe('buildSitemap', () => {
  it('lists the home page', () => {
    const xml = buildSitemap('https://nouron.ai/some/path', new Date('2026-01-02T03:04:05Z'));
    expect(xml).toContain('<loc>https://nouron.ai/</loc>');
    expect(xml).toContain('<lastmod>2026-01-02</lastmod>');
  });

  it('requires https', () => {
    expect(() => buildSitemap('http://nouron.ai')).toThrow(/https/);
  });
});
