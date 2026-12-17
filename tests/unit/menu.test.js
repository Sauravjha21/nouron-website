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

  it('opens while a mouse rests on the hover area and closes when it leaves', () => {
    controller.destroy();
    document.body.insertAdjacentHTML('beforeend', '<div id="area"></div>');
    const area = document.getElementById('area');
    controller = createMenu(button, menu, document, { hoverArea: area });
    const pointer = (type, pointerType) => {
      const event = new Event(type);
      Object.defineProperty(event, 'pointerType', { value: pointerType });
      area.dispatchEvent(event);
    };
    pointer('pointerenter', 'touch');
    expect(controller.isOpen()).toBe(false);
    pointer('pointerenter', 'mouse');
    expect(controller.isOpen()).toBe(true);
    pointer('pointerleave', 'mouse');
    expect(controller.isOpen()).toBe(false);
    controller.destroy();
    pointer('pointerenter', 'mouse');
    expect(controller.isOpen()).toBe(false);
  });

  it('keeps a hover-opened menu open when the mouse then clicks the button', () => {
    controller.destroy();
    controller = createMenu(button, menu, document, { hoverArea: button });
    controller.open();
    const click = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(click, 'pointerType', { value: 'mouse' });
    button.dispatchEvent(click);
    expect(controller.isOpen()).toBe(true);
  });
});
