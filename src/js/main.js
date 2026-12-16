/**
 * Entry point shared by every page: finds the interactive parts and wires them up.
 * Loaded as an ES module, so it runs after the HTML has been parsed.
 */

import { createMenu } from './lib/menu.js';
import { initContactForm } from './lib/contact-form.js';
import { startWaves } from './lib/waves.js';

/**
 * Looks up an element by id and fails loudly if the HTML changed.
 *
 * @template {HTMLElement} T
 * @param {string} id - The element's id.
 * @returns {T} The element.
 */
function byId(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in the page`);
  return /** @type {T} */ (element);
}

createMenu(byId('svcBtn'), byId('svcMenu'));

// Only the Services page has the contact form.
if (document.getElementById('contactForm')) {
  initContactForm({
    form: byId('contactForm'),
    formWrap: byId('formWrap'),
    sentWrap: byId('sentWrap'),
    status: byId('formStatus'),
    resetButton: byId('resetBtn'),
  });
}

// Only the home page has the moving lines.
const waves = document.getElementById('heroWaves');
if (waves instanceof HTMLCanvasElement) startWaves(waves);
