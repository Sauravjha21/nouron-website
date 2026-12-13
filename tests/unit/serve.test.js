import { describe, expect, it } from 'vitest';
import { headersFor, parseHeadersFile } from '../../scripts/serve.mjs';

const file = `# comment
/*
  X-Frame-Options: DENY
  Content-Security-Policy: default-src 'self'; img-src 'self' data:

/fonts/*
  Cache-Control: immutable

/exact
  X-Test: yes
`;

describe('parseHeadersFile', () => {
  it('reads rules and keeps colons in values', () => {
    const rules = parseHeadersFile(file);
    expect(rules.map((r) => r.pattern)).toEqual(['/*', '/fonts/*', '/exact']);
    expect(rules[0].headers[1]).toEqual([
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:",
    ]);
  });

  it('ignores indented lines before any rule', () => {
    expect(parseHeadersFile('  X-Orphan: 1\n')).toEqual([]);
  });
});

describe('headersFor', () => {
  const rules = parseHeadersFile(file);

  it('merges matching wildcard rules', () => {
    expect(headersFor(rules, '/fonts/a.woff2')).toMatchObject({
      'X-Frame-Options': 'DENY',
      'Cache-Control': 'immutable',
    });
  });

  it('matches exact paths only exactly', () => {
    expect(headersFor(rules, '/exact')['X-Test']).toBe('yes');
    expect(headersFor(rules, '/exact/more')['X-Test']).toBeUndefined();
  });
});
