import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULTS,
  curveY,
  makeCurves,
  seededRandom,
  spread,
  startWaves,
  trend,
} from '../../src/js/lib/waves.js';

describe('seededRandom', () => {
  it('repeats the same sequence for the same seed, within [0, 1)', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    const values = Array.from({ length: 200 }, () => a());
    expect(values).toEqual(Array.from({ length: 200 }, () => b()));
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('still works with a seed of 0', () => {
    expect(seededRandom(0)()).toBeGreaterThan(0);
  });
});

describe('curve shapes', () => {
  const curves = makeCurves(DEFAULTS.lines, seededRandom(1729));

  it('keeps every curve inside the canvas', () => {
    for (let t = 0; t < 120; t += 7.3) {
      for (let x = 0; x <= 1; x += 0.05) {
        for (const curve of curves) {
          const y = curveY(x, t, curve);
          expect(y).toBeGreaterThan(0);
          expect(y).toBeLessThan(1);
        }
      }
    }
  });

  it('is narrowest near the middle, like a fit near its data', () => {
    expect(spread(0.55)).toBeLessThan(spread(0));
    expect(spread(0.55)).toBeLessThan(spread(1));
  });

  it('moves over time', () => {
    expect(trend(0.3, 0)).not.toBeCloseTo(trend(0.3, 5), 3);
  });

  it('makes one entry per curve with visible but faint lines', () => {
    expect(curves).toHaveLength(DEFAULTS.lines);
    for (const { alpha } of curves) {
      expect(alpha).toBeGreaterThan(0.1);
      expect(alpha).toBeLessThan(0.5);
    }
  });
});

/** A canvas context that records nothing, enough for startWaves to run. */
function fakeContext() {
  const noop = () => {};
  return {
    setTransform: noop,
    clearRect: noop,
    beginPath: noop,
    arc: noop,
    fill: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: vi.fn(),
    createLinearGradient: () => ({ addColorStop: noop }),
  };
}

/**
 * A window stand-in with controllable animation frames and motion preference.
 *
 * @param {{ reduce?: boolean }} [options]
 */
function fakeWindow({ reduce = false } = {}) {
  const listeners = new Map();
  return {
    devicePixelRatio: 2,
    document: Object.assign(new EventTarget(), { hidden: false }),
    matchMedia: () => ({ matches: reduce }),
    requestAnimationFrame: vi.fn(() => 7),
    cancelAnimationFrame: vi.fn(),
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
    listeners,
  };
}

function fakeCanvas(ctx = fakeContext()) {
  return { clientWidth: 800, clientHeight: 300, width: 0, height: 0, getContext: () => ctx, ctx };
}

describe('startWaves', () => {
  afterEach(() => vi.restoreAllMocks());

  it('draws a first frame straight away and sizes the canvas for sharp lines', () => {
    const canvas = fakeCanvas();
    const win = fakeWindow();
    const { stop } = startWaves(canvas, {}, win);
    expect(canvas.width).toBe(1600);
    expect(canvas.height).toBe(600);
    // One stroke per curve plus the brighter mean line.
    expect(canvas.ctx.stroke).toHaveBeenCalledTimes(DEFAULTS.lines + 1);
    expect(win.requestAnimationFrame).toHaveBeenCalledOnce();
    stop();
    expect(win.cancelAnimationFrame).toHaveBeenCalledWith(7);
    expect(win.listeners.size).toBe(0);
  });

  it('keeps animating frame after frame', () => {
    const canvas = fakeCanvas();
    const win = fakeWindow();
    startWaves(canvas, { lines: 3 }, win);
    const tick = win.requestAnimationFrame.mock.calls[0][0];
    tick(1000);
    tick(1500);
    expect(canvas.ctx.stroke).toHaveBeenCalledTimes(4 * 3);
    expect(win.requestAnimationFrame).toHaveBeenCalledTimes(3);
  });

  it('shows a still picture for visitors who prefer reduced motion', () => {
    const canvas = fakeCanvas();
    const win = fakeWindow({ reduce: true });
    startWaves(canvas, {}, win);
    expect(canvas.ctx.stroke).toHaveBeenCalled();
    expect(win.requestAnimationFrame).not.toHaveBeenCalled();
    // Resizing redraws the still picture.
    win.listeners.get('resize')();
    expect(canvas.ctx.stroke).toHaveBeenCalledTimes(2 * (DEFAULTS.lines + 1));
  });

  it('pauses while the tab is hidden and resumes when it is shown again', () => {
    const win = fakeWindow();
    startWaves(fakeCanvas(), {}, win);
    win.document.hidden = true;
    win.document.dispatchEvent(new Event('visibilitychange'));
    expect(win.cancelAnimationFrame).toHaveBeenCalledOnce();
    win.document.hidden = false;
    win.document.dispatchEvent(new Event('visibilitychange'));
    expect(win.requestAnimationFrame).toHaveBeenCalledTimes(2);
  });

  it('pauses while the canvas is scrolled out of view', () => {
    const win = fakeWindow();
    let report;
    win.IntersectionObserver = class {
      constructor(callback) {
        report = callback;
      }
      observe() {}
      disconnect() {}
    };
    startWaves(fakeCanvas(), {}, win);
    report([{ isIntersecting: false }]);
    expect(win.cancelAnimationFrame).toHaveBeenCalledOnce();
    report([{ isIntersecting: true }]);
    expect(win.requestAnimationFrame).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the browser has no 2D canvas', () => {
    const canvas = { getContext: () => null };
    expect(() => startWaves(canvas, {}, fakeWindow()).stop()).not.toThrow();
  });
});
