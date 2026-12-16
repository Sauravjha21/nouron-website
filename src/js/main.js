/**
 * Entry point shared by every page: finds the interactive parts and wires them up.
 * Loaded as an ES module, so it runs after the HTML has been parsed.
 */

import { createMenu } from './lib/menu.js';
import { initContactForm } from './lib/contact-form.js';
import { startWaves } from './lib/waves.js';
import { startHeroArt } from './lib/hero-art.js';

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

// On devices with a mouse, the list of capabilities also opens on hover.
const canHover = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
createMenu(byId('svcBtn'), byId('svcMenu'), document, { hoverArea: canHover ? byId('svcWrap') : undefined });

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

// The inner pages each have their own moving artwork, named by data-scene.
const art = document.getElementById('heroArt');
if (art instanceof HTMLCanvasElement && art.dataset.scene) startHeroArt(art, art.dataset.scene);
