import { describe, expect, it, vi } from 'vitest';
import {
  ENDPOINT,
  KEY_PLACEHOLDER,
  formDataToObject,
  isConfigured,
  isLikelyBot,
  submitContact,
} from '../../src/js/lib/contact.js';

/** Builds a fake fetch that resolves with the given status and JSON body. */
function fakeFetch(status, body) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    json: () => (body instanceof Error ? Promise.reject(body) : Promise.resolve(body)),
  });
}

describe('isConfigured', () => {
  it('rejects the placeholder and empty values', () => {
    expect(isConfigured(KEY_PLACEHOLDER)).toBe(false);
    expect(isConfigured('')).toBe(false);
    expect(isConfigured('  ')).toBe(false);
    expect(isConfigured(null)).toBe(false);
  });

  it('accepts a real-looking key', () => {
    expect(isConfigured('3f2b1c4d-0000-4000-8000-123456789abc')).toBe(true);
  });
});

describe('isLikelyBot', () => {
  it('is false when the honeypot is empty or absent', () => {
    expect(isLikelyBot({})).toBe(false);
    expect(isLikelyBot({ botcheck: '' })).toBe(false);
    expect(isLikelyBot({ botcheck: false })).toBe(false);
  });

  it('is true when the honeypot is filled', () => {
    expect(isLikelyBot({ botcheck: 'on' })).toBe(true);
  });
});

describe('formDataToObject', () => {
  it('trims string values and skips files', () => {
    const data = new FormData();
    data.append('name', '  Ada  ');
    data.append('upload', new Blob(['x']), 'x.txt');
    expect(formDataToObject(data)).toEqual({ name: 'Ada' });
  });
});

describe('submitContact', () => {
  const payload = { access_key: 'k', name: 'Ada', email: 'ada@example.org', message: 'Hi' };

  it('posts JSON to Web3Forms and reports success', async () => {
    const fetchImpl = fakeFetch(200, { success: true });
    await expect(submitContact(payload, { fetchImpl })).resolves.toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(ENDPOINT);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(payload);
  });

  it('reports failure when the service says no', async () => {
    const result = await submitContact(payload, { fetchImpl: fakeFetch(400, { success: false }) });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/nouron1729\.ai@gmail\.com/);
  });

  it('reports failure on a 200 without success flag', async () => {
    expect((await submitContact(payload, { fetchImpl: fakeFetch(200, {}) })).ok).toBe(false);
  });

  it('reports failure when the reply is not JSON', async () => {
    const result = await submitContact(payload, { fetchImpl: fakeFetch(500, new Error('bad json')) });
    expect(result.ok).toBe(false);
  });

  it('reports failure on a network error', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('offline'));
    expect((await submitContact(payload, { fetchImpl })).ok).toBe(false);
  });

  it('aborts after the timeout', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const pending = submitContact(payload, { fetchImpl, timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect((await pending).ok).toBe(false);
    vi.useRealTimers();
  });
});
