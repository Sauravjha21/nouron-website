import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initContactForm } from '../../src/js/lib/contact-form.js';

const KEY = '3f2b1c4d-0000-4000-8000-123456789abc';

/** Renders a cut-down copy of the contact form markup. */
function render(key = KEY) {
  document.body.innerHTML = `
    <div id="formWrap">
      <form id="contactForm" novalidate>
        <input type="hidden" name="access_key" value="${key}">
        <input type="checkbox" name="botcheck">
        <input name="name"><input name="email"><input name="organization">
        <select name="interest"><option>Impact evaluation</option></select>
        <textarea name="message"></textarea>
        <p id="formStatus"></p>
        <button type="submit">Send</button>
      </form>
    </div>
    <div id="sentWrap" hidden tabindex="-1"><button id="resetBtn">Again</button></div>`;
  const get = (id) => document.getElementById(id);
  return {
    form: get('contactForm'),
    formWrap: get('formWrap'),
    sentWrap: get('sentWrap'),
    status: get('formStatus'),
    resetButton: get('resetBtn'),
  };
}

/** Fills the visible fields of the form. */
function fill(form, values) {
  for (const [name, value] of Object.entries(values)) form.elements.namedItem(name).value = value;
}

const good = { name: 'Ada', email: 'ada@example.org', message: 'Hello there' };
const submitEvent = () => new Event('submit', { cancelable: true });

describe('initContactForm', () => {
  let els;
  let send;
  let handleSubmit;

  beforeEach(() => {
    els = render();
    send = vi.fn().mockResolvedValue({ ok: true });
    ({ handleSubmit } = initContactForm(els, { send }));
  });

  it('shows errors and does not send when fields are missing', async () => {
    await handleSubmit(submitEvent());
    expect(send).not.toHaveBeenCalled();
    expect(els.status.textContent).toMatch(/name/);
    expect(els.form.elements.namedItem('name').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(els.form.elements.namedItem('name'));
  });

  it('sends a valid form and shows the thank-you panel', async () => {
    fill(els.form, good);
    await handleSubmit(submitEvent());
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][0]).toMatchObject({ ...good, access_key: KEY });
    expect(els.formWrap.hidden).toBe(true);
    expect(els.sentWrap.hidden).toBe(false);
    expect(els.form.elements.namedItem('name').value).toBe('');
  });

  it('shows the error and keeps the form when sending fails', async () => {
    send.mockResolvedValue({ ok: false, error: 'Nope' });
    fill(els.form, good);
    await handleSubmit(submitEvent());
    expect(els.status.textContent).toBe('Nope');
    expect(els.formWrap.hidden).toBe(false);
    expect(els.form.querySelector('button').disabled).toBe(false);
  });

  it('falls back to a generic error message', async () => {
    send.mockResolvedValue({ ok: false });
    fill(els.form, good);
    await handleSubmit(submitEvent());
    expect(els.status.textContent).toMatch(/went wrong/);
  });

  it('quietly drops honeypot submissions', async () => {
    fill(els.form, good);
    els.form.elements.namedItem('botcheck').checked = true;
    await handleSubmit(submitEvent());
    expect(send).not.toHaveBeenCalled();
    expect(els.sentWrap.hidden).toBe(false);
  });

  it('explains when the form has no access key yet', async () => {
    els = render('__WEB3FORMS_ACCESS_KEY__');
    ({ handleSubmit } = initContactForm(els, { send }));
    fill(els.form, good);
    await handleSubmit(submitEvent());
    expect(send).not.toHaveBeenCalled();
    expect(els.status.textContent).toMatch(/not set up yet/);
  });

  it('is triggered by the form submit event', async () => {
    fill(els.form, good);
    els.form.dispatchEvent(submitEvent());
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
  });

  it('resets back to an empty form', async () => {
    fill(els.form, good);
    await handleSubmit(submitEvent());
    els.resetButton.click();
    expect(els.formWrap.hidden).toBe(false);
    expect(els.sentWrap.hidden).toBe(true);
    expect(els.status.textContent).toBe('');
  });
});
