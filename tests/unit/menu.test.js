import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMenu } from '../../src/js/lib/menu.js';

describe('createMenu', () => {
  let button;
  let menu;
  let link;
  let controller;

  beforeEach(() => {
    document.body.innerHTML = `
      <button id="btn" aria-expanded="false">Services</button>
      <div id="menu" hidden><a href="#services">All services</a><p>Text</p></div>
      <p id="outside">Elsewhere</p>`;
    button = document.getElementById('btn');
    menu = document.getElementById('menu');
    link = menu.querySelector('a');
    controller = createMenu(button, menu);
  });

  afterEach(() => controller.destroy());

  it('starts closed', () => {
    expect(controller.isOpen()).toBe(false);
  });

  it('opens and closes when the button is clicked', () => {
    button.click();
    expect(menu.hidden).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    button.click();
    expect(menu.hidden).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes on a click outside', () => {
    controller.open();
    document.getElementById('outside').click();
    expect(controller.isOpen()).toBe(false);
  });

  it('stays open on a click inside the menu that is not a link', () => {
    controller.open();
    menu.querySelector('p').click();
    expect(controller.isOpen()).toBe(true);
  });

  it('closes when a menu link is used', () => {
    controller.open();
    link.click();
    expect(controller.isOpen()).toBe(false);
  });

  it('closes on Escape and returns focus to the button', () => {
    controller.open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(controller.isOpen()).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('ignores other keys', () => {
    controller.open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(controller.isOpen()).toBe(true);
  });

  it('stops listening after destroy', () => {
    controller.destroy();
    button.click();
    expect(menu.hidden).toBe(true);
  });
});
