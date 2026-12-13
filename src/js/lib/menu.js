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
 * @returns {MenuController} Controls for the menu.
 */
export function createMenu(button, menu, doc = document) {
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

  button.addEventListener('click', onButtonClick);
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
      menu.removeEventListener('click', onMenuClick);
      doc.removeEventListener('click', onDocumentClick);
      doc.removeEventListener('keydown', onKeydown);
    },
  };
}
