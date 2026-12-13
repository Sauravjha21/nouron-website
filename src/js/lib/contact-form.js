/**
 * Behaviour of the contact form: validate, send, then show the thank-you panel.
 *
 * @module contact-form
 */

import { validateContact } from './validation.js';
import { formDataToObject, isConfigured, isLikelyBot, submitContact } from './contact.js';

/**
 * @typedef {object} ContactFormElements
 * @property {HTMLFormElement} form - The contact form.
 * @property {HTMLElement} formWrap - Wrapper shown while the form is in use.
 * @property {HTMLElement} sentWrap - Thank-you panel shown after sending.
 * @property {HTMLElement} status - Live region for error messages.
 * @property {HTMLButtonElement} resetButton - "Send another message" button.
 */

/**
 * Attaches submit and reset behaviour to the contact form.
 *
 * @param {ContactFormElements} elements - The elements to wire up.
 * @param {object} [options]
 * @param {typeof submitContact} [options.send] - Sender, injectable for tests.
 * @returns {{ handleSubmit: (event: SubmitEvent) => Promise<void> }} The submit handler, for tests.
 */
export function initContactForm(elements, options = {}) {
  const { form, formWrap, sentWrap, status, resetButton } = elements;
  const send = options.send ?? submitContact;
  const submitButton = /** @type {HTMLButtonElement | null} */ (form.querySelector('button[type="submit"]'));

  const showThanks = () => {
    formWrap.hidden = true;
    sentWrap.hidden = false;
    sentWrap.focus();
  };

  /** @param {Record<string, string>} errors */
  const markInvalid = (errors) => {
    for (const field of form.querySelectorAll('input[name], textarea[name], select[name]')) {
      const name = field.getAttribute('name') ?? '';
      if (errors[name]) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    }
  };

  /** @param {boolean} busy */
  const setBusy = (busy) => {
    if (!submitButton) return;
    submitButton.disabled = busy;
    submitButton.setAttribute('aria-busy', String(busy));
  };

  /** @param {SubmitEvent} event */
  const handleSubmit = async (event) => {
    event.preventDefault();
    status.textContent = '';
    const data = formDataToObject(new FormData(form));

    const { valid, errors } = validateContact(data);
    markInvalid(errors);
    if (!valid) {
      status.textContent = Object.values(errors).join(' ');
      const firstInvalid = /** @type {HTMLElement | null} */ (form.querySelector('[aria-invalid="true"]'));
      firstInvalid?.focus();
      return;
    }

    // Bots that fill the hidden field get the normal thank-you, so they learn nothing.
    if (isLikelyBot(data)) {
      showThanks();
      return;
    }

    if (!isConfigured(data.access_key)) {
      status.textContent =
        'The contact form is not set up yet. Please email nouron1729.ai@gmail.com instead.';
      return;
    }

    setBusy(true);
    const result = await send(data);
    setBusy(false);
    if (result.ok) {
      form.reset();
      showThanks();
    } else {
      status.textContent = result.error ?? 'Sorry, something went wrong.';
    }
  };

  form.addEventListener('submit', handleSubmit);
  resetButton.addEventListener('click', () => {
    form.reset();
    markInvalid({});
    status.textContent = '';
    sentWrap.hidden = true;
    formWrap.hidden = false;
  });

  return { handleSubmit };
}
