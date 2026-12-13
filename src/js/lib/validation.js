/**
 * Client-side validation for the contact form.
 *
 * The browser's built-in validation is turned off on the form (`novalidate`) so
 * that errors are shown in one consistent, accessible message. The form service
 * validates again on its side; this is only for a fast, friendly response.
 *
 * @module validation
 */

/** Longest allowed value for each field, matching the `maxlength` attributes in the HTML. */
export const LIMITS = Object.freeze({
  name: 100,
  email: 200,
  organization: 150,
  message: 5000,
});

/**
 * A pragmatic email check: something@something.tld with no spaces.
 * It does not try to implement the full RFC 5322 grammar.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Checks whether a string looks like a usable email address.
 *
 * @param {string} value - The address typed by the visitor.
 * @returns {boolean} `true` when the address has a plausible shape.
 */
export function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_PATTERN.test(value.trim());
}

/**
 * @typedef {object} ContactFields
 * @property {string} name - Visitor's name (required).
 * @property {string} email - Visitor's email address (required).
 * @property {string} [organization] - Visitor's organisation (optional).
 * @property {string} [interest] - Service the visitor is interested in.
 * @property {string} message - The visitor's message (required).
 */

/**
 * @typedef {object} ValidationResult
 * @property {boolean} valid - `true` when every field passed.
 * @property {Record<string, string>} errors - A plain-language message per failing field.
 */

/**
 * Validates the contact form fields.
 *
 * @param {ContactFields} fields - The values read from the form.
 * @returns {ValidationResult} Which fields failed and why.
 */
export function validateContact(fields) {
  /** @type {Record<string, string>} */
  const errors = {};
  const name = (fields.name ?? '').trim();
  const email = (fields.email ?? '').trim();
  const organization = (fields.organization ?? '').trim();
  const message = (fields.message ?? '').trim();

  if (!name) errors.name = 'Please enter your name.';
  else if (name.length > LIMITS.name) errors.name = 'Please shorten your name.';

  if (!email) errors.email = 'Please enter your email address.';
  else if (email.length > LIMITS.email || !isValidEmail(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (organization.length > LIMITS.organization) {
    errors.organization = 'Please shorten the organization name.';
  }

  if (!message) errors.message = 'Please write a short message.';
  else if (message.length > LIMITS.message) errors.message = 'Please shorten your message.';

  return { valid: Object.keys(errors).length === 0, errors };
}
