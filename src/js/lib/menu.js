/**
 * The "Services" dropdown in the top navigation.
 *
 * @module menu
 */

/**
 * @typedef {object} MenuController
 * @property {() => boolean} isOpen - Whether the menu is showing.
 * @property {() => void} open - Shows the menu.
 * @property {(options?: { returnFocus?: boolean }) => void} close - Hides the menu.
 * @property {() => void} toggle - Shows or hides the menu.
 * @property {() => void} destroy - Removes the document-level listeners.
 */

/**
 * Wires up a disclosure-style dropdown: the button toggles the menu, and the
 * menu closes on Escape, on a click outside it, or when one of its links is used.
 *
 * @param {HTMLButtonElement} button - The button that controls the menu.
 * @param {HTMLElement} menu - The menu element, hidden with the `hidden` attribute.
 * @param {Document} [doc] - The document to listen on; defaults to the global one.
 * @param {object} [options]
 * @param {HTMLElement} [options.hoverArea] - When given, the menu also opens while the
 *   pointer rests on this element (for mouse users) and closes when it leaves.
 * @returns {MenuController} Controls for the menu.
 */
export function createMenu(button, menu, doc = document, { hoverArea } = {}) {
  const isOpen = () => !menu.hidden;

  const open = () => {
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  };

  const close = ({ returnFocus = false } = {}) => {
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
  };

  const toggle = () => (isOpen() ? close() : open());

  /** @param {MouseEvent} event */
  const onButtonClick = (event) => {
    event.stopPropagation();
    // A mouse resting on the hover area has already opened the menu, so a click
    // there should not immediately close it again.
    const fromMouse = /** @type {PointerEvent} */ (event).pointerType === 'mouse';
    if (hoverArea && fromMouse && isOpen()) return;
    toggle();
  };

  /** @param {MouseEvent} event */
  const onDocumentClick = (event) => {
    if (isOpen() && event.target instanceof Node && !menu.contains(event.target)) close();
  };

  /** @param {KeyboardEvent} event */
  const onKeydown = (event) => {
    if (event.key === 'Escape' && isOpen()) close({ returnFocus: true });
  };

  /** @param {MouseEvent} event */
  const onMenuClick = (event) => {
    if (event.target instanceof Element && event.target.closest('a')) close();
  };

  /** @param {PointerEvent} event */
  const onPointerEnter = (event) => {
    if (event.pointerType === 'mouse') open();
  };

  /** @param {PointerEvent} event */
  const onPointerLeave = (event) => {
    if (event.pointerType === 'mouse') close();
  };

  button.addEventListener('click', onButtonClick);
  hoverArea?.addEventListener('pointerenter', onPointerEnter);
  hoverArea?.addEventListener('pointerleave', onPointerLeave);
  menu.addEventListener('click', onMenuClick);
  doc.addEventListener('click', onDocumentClick);
  doc.addEventListener('keydown', onKeydown);

  return {
    isOpen,
    open,
    close,
    toggle,
    destroy() {
      button.removeEventListener('click', onButtonClick);
      hoverArea?.removeEventListener('pointerenter', onPointerEnter);
      hoverArea?.removeEventListener('pointerleave', onPointerLeave);
      menu.removeEventListener('click', onMenuClick);
      doc.removeEventListener('click', onDocumentClick);
      doc.removeEventListener('keydown', onKeydown);
    },
  };
}
