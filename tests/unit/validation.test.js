import { describe, expect, it } from 'vitest';
import { LIMITS, isValidEmail, validateContact } from '../../src/js/lib/validation.js';

const valid = { name: 'Ada', email: 'ada@example.org', organization: '', message: 'Hello' };

describe('isValidEmail', () => {
  it.each(['a@b.co', 'first.last+tag@sub.example.org', '  padded@example.com  '])('accepts %s', (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each(['', 'plain', 'a@b', 'a@b.c', 'a b@example.com', '@example.com', 'a@.com'])(
    'rejects %j',
    (email) => {
      expect(isValidEmail(email)).toBe(false);
    },
  );

  it('rejects non-strings', () => {
    expect(isValidEmail(undefined)).toBe(false);
    expect(isValidEmail(42)).toBe(false);
  });
});

describe('validateContact', () => {
  it('passes a complete form', () => {
    expect(validateContact(valid)).toEqual({ valid: true, errors: {} });
  });

  it('requires name, email and message', () => {
    const { valid: ok, errors } = validateContact({ name: ' ', email: '', message: '' });
    expect(ok).toBe(false);
    expect(Object.keys(errors).sort()).toEqual(['email', 'message', 'name']);
  });

  it('treats missing fields as empty', () => {
    expect(validateContact({}).valid).toBe(false);
  });

  it('flags a malformed email', () => {
    expect(validateContact({ ...valid, email: 'not-an-email' }).errors.email).toMatch(/valid email/);
  });

  it.each([
    ['name', LIMITS.name],
    ['email', LIMITS.email],
    ['organization', LIMITS.organization],
    ['message', LIMITS.message],
  ])('enforces the %s length limit', (field, limit) => {
    const tooLong = field === 'email' ? `${'a'.repeat(limit)}@example.com` : 'x'.repeat(limit + 1);
    const { errors } = validateContact({ ...valid, [field]: tooLong });
    expect(errors[field]).toBeDefined();
  });

  it('accepts values exactly at the limit', () => {
    expect(validateContact({ ...valid, message: 'x'.repeat(LIMITS.message) }).valid).toBe(true);
  });
});
