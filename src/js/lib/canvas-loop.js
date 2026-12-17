/**
 * Shared animation loop for the moving artwork in page heroes.
 *
 * @module canvas-loop
 */

/**
 * Draws one frame.
 *
 * @callback DrawFrame
 * @param {CanvasRenderingContext2D} ctx - The 2D context, scaled to CSS pixels.
 * @param {number} width - Canvas width in CSS pixels.
 * @param {number} height - Canvas height in CSS pixels.
 * @param {number} t - Time in seconds.
 * @returns {void}
 */

/** Time of the still first frame; the animation carries on from here. */
export const START_TIME = 4;

/**
 * Runs an animation on a canvas. The canvas is sized for sharp lines on
 * high-density screens; the animation pauses while the canvas is off screen or
 * the tab is hidden, and shows a single still frame for visitors who prefer
 * reduced motion.
 *
 * @param {HTMLCanvasElement} canvas - The canvas to draw on; it fills its parent.
 * @param {DrawFrame} drawFrame - Draws one frame.
 * @param {object} [options]
 * @param {number} [options.speed] - Animation speed multiplier (1 is normal).
 * @param {Window} [win] - The window to use; defaults to the global one.
 * @returns {{ stop: () => void }} Stops the animation and removes the listeners.
 */
export function animateCanvas(canvas, drawFrame, { speed = 1 } = {}, win = window) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { stop() {} };

  const still = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let width = 0;
  let height = 0;
  let frame = 0;
  let visible = true;
  let start = 0;

  const resize = () => {
    const ratio = Math.min(win.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  /** @param {number} t */
  const draw = (t) => {
    ctx.clearRect(0, 0, width, height);
    drawFrame(ctx, width, height, t);
  };

  /** @param {number} now - Timestamp from requestAnimationFrame. */
  const tick = (now) => {
    if (!start) start = now;
    // Starts where the still first frame left off, so there is no jump.
    draw(START_TIME + ((now - start) / 1000) * speed);
    frame = win.requestAnimationFrame(tick);
  };

  const play = () => {
    if (still || frame || !visible || win.document.hidden) return;
    frame = win.requestAnimationFrame(tick);
  };

  const pause = () => {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
  };

  const onResize = () => {
    resize();
    if (still || !frame) draw(START_TIME);
  };

  const onVisibility = () => (win.document.hidden ? pause() : play());

  resize();
  draw(START_TIME);
  win.addEventListener('resize', onResize);
  win.document.addEventListener('visibilitychange', onVisibility);

  /** @type {IntersectionObserver | undefined} */
  let observer;
  if ('IntersectionObserver' in win) {
    observer = new win.IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) play();
      else pause();
    });
    observer.observe(canvas);
  }
  play();

  return {
    stop() {
      pause();
      observer?.disconnect();
      win.removeEventListener('resize', onResize);
      win.document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
