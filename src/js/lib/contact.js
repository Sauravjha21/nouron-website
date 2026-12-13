/**
 * Sends contact form messages through Web3Forms (https://web3forms.com),
 * which forwards them to the Nouron AI inbox. There is no server of our own.
 *
 * @module contact
 */

/** Web3Forms submission endpoint. Must also be allowed in the CSP `connect-src`. */
export const ENDPOINT = 'https://api.web3forms.com/submit';

/** Placeholder the build step replaces with the real access key. */
export const KEY_PLACEHOLDER = '__WEB3FORMS_ACCESS_KEY__';

/**
 * Tells whether a real Web3Forms access key has been injected at build time.
 *
 * @param {string | null | undefined} key - Value of the form's `access_key` field.
 * @returns {boolean} `true` when the key is present and not the placeholder.
 */
export function isConfigured(key) {
  return typeof key === 'string' && key.trim() !== '' && key !== KEY_PLACEHOLDER;
}

/**
 * Tells whether the hidden honeypot field was filled in, which only bots do.
 *
 * @param {Record<string, unknown>} data - The form values.
 * @returns {boolean} `true` when the submission looks automated.
 */
export function isLikelyBot(data) {
  const value = data.botcheck;
  return value !== undefined && value !== null && value !== '' && value !== false;
}

/**
 * Turns a FormData object into a plain object with trimmed string values.
 *
 * @param {FormData} formData - Data read from the contact form.
 * @returns {Record<string, string>} The values, keyed by field name.
 */
export function formDataToObject(formData) {
  /** @type {Record<string, string>} */
  const result = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === 'string') result[key] = value.trim();
  }
  return result;
}

/**
 * @typedef {object} SubmitResult
 * @property {boolean} ok - `true` when the message was accepted.
 * @property {string} [error] - A message safe to show the visitor when `ok` is false.
 */

/**
 * Posts the message to Web3Forms.
 *
 * @param {Record<string, string>} data - Form values, including `access_key`.
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl] - Fetch function, injectable for tests.
 * @param {string} [options.endpoint] - Endpoint override, for tests.
 * @param {number} [options.timeoutMs] - Give up after this many milliseconds.
 * @returns {Promise<SubmitResult>} Whether the message went through.
 */
export async function submitContact(data, options = {}) {
  const { fetchImpl = globalThis.fetch, endpoint = ENDPOINT, timeoutMs = 15000 } = options;
  const fallback =
    'Sorry, your message could not be sent. Please try again or email nouron1729.ai@gmail.com.';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data),
      signal: controller.signal,
    });
    /** @type {{ success?: boolean }} */
    let body = {};
    try {
      body = await response.json();
    } catch {
      // A non-JSON reply is treated as a failure below.
    }
    if (response.ok && body.success === true) return { ok: true };
    return { ok: false, error: fallback };
  } catch {
    return { ok: false, error: fallback };
  } finally {
    clearTimeout(timer);
  }
}
