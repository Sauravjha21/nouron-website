/**
 * The moving wavy lines behind the home page hero.
 *
 * They are drawn like the curves of a fitted model: a bundle of thin lines,
 * each one a plausible fit, that drift and breathe around a shared smooth trend
 * while a few faint data points sit underneath. The bundle is wider where the
 * fit is less certain, so it reads as a band of uncertainty. The trend rises
 * from left to right.
 *
 * @module waves
 */

/**
 * @typedef {object} WaveOptions
 * @property {number} [lines] - How many fitted curves to draw.
 * @property {number} [points] - How many faint data points to scatter along the trend.
 * @property {number} [speed] - Animation speed multiplier (1 is the default pace).
 */

/** Default look of the animation. */
export const DEFAULTS = Object.freeze({ lines: 28, points: 46, speed: 1 });

/**
 * Small deterministic random number generator, so the curves look the same on
 * every visit and in tests.
 *
 * @param {number} seed - Any integer.
 * @returns {() => number} A function that returns numbers in [0, 1).
 */
export function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    // xorshift32
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

/**
 * The shared smooth trend every curve follows, as a fraction of the height.
 *
 * @param {number} x - Horizontal position from 0 (left) to 1 (right).
 * @param {number} t - Time in seconds.
 * @returns {number} Vertical position from 0 (top) to 1 (bottom).
 */
export function trend(x, t) {
  // A gentle upward trend (higher on the right), so the lines stay below the
  // hero text on the left and fill the open space on the right.
  return (
    0.8 -
    0.3 * x +
    0.07 * Math.sin(2 * Math.PI * (x * 1.3 + 0.1) + t * 0.18) +
    0.03 * Math.sin(2 * Math.PI * (x * 2.6 + 0.3) - t * 0.11)
  );
}

/**
 * How spread out the curves are at a given point: narrow near the middle,
 * wider at the edges, like the uncertainty of a fit away from the data.
 *
 * @param {number} x - Horizontal position from 0 to 1.
 * @returns {number} Spread as a fraction of the height.
 */
export function spread(x) {
  const fromCentre = x - 0.55;
  return 0.025 + 0.16 * fromCentre * fromCentre;
}

/**
 * Creates the random settings of each curve: how far it sits from the trend
 * and how its own small wobble moves.
 *
 * @param {number} count - Number of curves.
 * @param {() => number} random - Random number source.
 * @returns {{ offset: number, tilt: number, phase: number, rate: number, alpha: number }[]}
 *   One entry per curve.
 */
export function makeCurves(count, random) {
  return Array.from({ length: count }, () => ({
    offset: random() * 2 - 1,
    tilt: random() * 2 - 1,
    phase: random() * Math.PI * 2,
    rate: 0.25 + random() * 0.35,
    alpha: 0.12 + random() * 0.28,
  }));
}

/**
 * Vertical position of one curve.
 *
 * @param {number} x - Horizontal position from 0 to 1.
 * @param {number} t - Time in seconds.
 * @param {{ offset: number, tilt: number, phase: number, rate: number }} curve - From makeCurves.
 * @returns {number} Vertical position from 0 (top) to 1 (bottom).
 */
export function curveY(x, t, curve) {
  const wobble =
    curve.offset * Math.cos(t * curve.rate + curve.phase) +
    curve.tilt * (x - 0.55) * 1.6 * Math.sin(t * curve.rate * 0.7 + curve.phase);
  return trend(x, t) + spread(x) * wobble;
}

/**
 * Starts the animation on a canvas. It pauses when the canvas is off screen or
 * the tab is hidden, and draws a single still frame for visitors who prefer
 * reduced motion.
 *
 * @param {HTMLCanvasElement} canvas - The canvas to draw on; it fills its parent.
 * @param {WaveOptions} [options] - Look of the animation.
 * @param {Window} [win] - The window to use; defaults to the global one.
 * @returns {{ stop: () => void }} Stops the animation and removes the listeners.
 */
export function startWaves(canvas, options = {}, win = window) {
  const { lines, points, speed } = { ...DEFAULTS, ...options };
  const ctx = canvas.getContext('2d');
  if (!ctx) return { stop() {} };

  const random = seededRandom(1729);
  const curves = makeCurves(lines, random);
  const data = Array.from({ length: points }, () => ({ x: random(), noise: random() * 2 - 1 }));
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

  /** @param {number} t - Time in seconds. */
  const draw = (t) => {
    ctx.clearRect(0, 0, width, height);
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    // Faint on the left, behind the hero text, and full strength on the right.
    gradient.addColorStop(0, 'rgba(91, 123, 213, 0.08)');
    gradient.addColorStop(0.4, 'rgba(79, 160, 210, 0.35)');
    gradient.addColorStop(0.65, '#4FB3C8');
    gradient.addColorStop(1, '#B5E4D8');
    const step = Math.max(6, width / 160);

    // Faint data points the curves are "fitted" to.
    for (const point of data) {
      ctx.fillStyle = `rgba(181, 228, 216, ${(0.08 + 0.4 * point.x).toFixed(2)})`;
      const y = (trend(point.x, t) + spread(point.x) * point.noise * 0.9) * height;
      ctx.beginPath();
      ctx.arc(point.x * width, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1;
    for (const curve of curves) {
      ctx.globalAlpha = curve.alpha;
      ctx.beginPath();
      for (let px = 0; px <= width + step; px += step) {
        const y = curveY(px / width, t, curve) * height;
        if (px === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    }

    // The mean fit, a little brighter.
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = 0; px <= width + step; px += step) {
      const y = trend(px / width, t) * height;
      if (px === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  /** @param {number} now - Timestamp from requestAnimationFrame. */
  const tick = (now) => {
    if (!start) start = now;
    // Starts where the still first frame left off, so there is no jump.
    draw(4 + ((now - start) / 1000) * speed);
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
    if (still || !frame) draw(4);
  };

  const onVisibility = () => (win.document.hidden ? pause() : play());

  resize();
  draw(4);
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
