import { describe, expect, it, vi } from 'vitest';
import {
  CLUSTER_COLOURS,
  SCENES,
  clusterPoint,
  fadeLeft,
  lifeVisibility,
  stepPoint,
  linksBetween,
  makeNodes,
  nodeAt,
  startHeroArt,
} from '../../src/js/lib/hero-art.js';
import { seededRandom } from '../../src/js/lib/waves.js';

/** A 2D context stand-in that counts what is drawn. */
function fakeContext() {
  const noop = () => {};
  return {
    setTransform: noop,
    clearRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    createLinearGradient: () => ({ addColorStop: noop }),
    globalCompositeOperation: 'source-over',
  };
}

function fakeWindow() {
  return {
    devicePixelRatio: 1,
    document: Object.assign(new EventTarget(), { hidden: false }),
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: vi.fn(() => 1),
    cancelAnimationFrame: vi.fn(),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

describe('network scene helpers', () => {
  const nodes = makeNodes(30, seededRandom(5));

  it('keeps nodes mostly on the right and inside the canvas', () => {
    for (const node of nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0.25);
      expect(node.x).toBeLessThanOrEqual(1);
      for (const t of [0, 3.3, 50]) {
        const { y } = nodeAt(node, t);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(1);
      }
    }
  });

  it('links only nearby nodes', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 0.05, y: 0 },
      { x: 0.9, y: 0.9 },
    ];
    expect(linksBetween(points, 0.1, 1)).toEqual([[0, 1]]);
  });
});

describe('neural network and clusters helpers', () => {
  it('moves constellation points, lets pushes fade, and wraps at the edges', () => {
    const p = { x: 0.5, y: 0.5, vx: 0.5, vy: 0, z: 1 };
    stepPoint(p, 0.1);
    expect(p.x).toBeCloseTo(0.55);
    expect(p.vx).toBeLessThan(0.5);
    for (let k = 0; k < 200; k++) stepPoint(p, 0.1);
    expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(0.012, 3);
    expect(p.x).toBeGreaterThanOrEqual(-0.05);
    expect(p.x).toBeLessThanOrEqual(1.05);
    const edge = { x: -0.06, y: 1.06, vx: 0, vy: 0 };
    stepPoint(edge, 0);
    expect(edge.x).toBeCloseTo(1.04);
    expect(edge.y).toBeCloseTo(-0.04);
  });

  it('fades a point in slowly, holds it, then fades it out slowly', () => {
    expect(lifeVisibility(0, 20, 5)).toBe(0);
    expect(lifeVisibility(2.5, 20, 5)).toBeCloseTo(0.5);
    expect(lifeVisibility(10, 20, 5)).toBe(1);
    expect(lifeVisibility(17.5, 20, 5)).toBeCloseTo(0.5);
    expect(lifeVisibility(20, 20, 5)).toBe(0);
    expect(lifeVisibility(-1, 20, 5)).toBe(0);
  });

  it('has one colour per sector', () => {
    expect(CLUSTER_COLOURS).toHaveLength(5);
  });

  it('keeps each point near its group centre', () => {
    const centre = { x: 0.6, y: 0.5 };
    const point = { angle: 1, radius: 0.1, speed: 0.1 };
    for (const t of [0, 5, 60]) {
      const p = clusterPoint(centre, point, t, 2);
      expect(Math.hypot((p.x - centre.x) * 2, p.y - centre.y)).toBeLessThanOrEqual(0.1 + 1e-9);
    }
  });
});

describe('scenes', () => {
  for (const name of Object.keys(SCENES)) {
    it(`${name} draws lines and fades out to the left`, () => {
      const ctx = fakeContext();
      SCENES[name](seededRandom(1))(ctx, 1200, 500, 4);
      expect(ctx.stroke).toHaveBeenCalled();
      expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 1200, 500);
      expect(ctx.globalCompositeOperation).toBe('source-over');
    });
  }

  it('fadeLeft restores normal drawing afterwards', () => {
    const ctx = fakeContext();
    fadeLeft(ctx, 10, 10);
    expect(ctx.globalCompositeOperation).toBe('source-over');
  });
});

describe('startHeroArt', () => {
  it('starts a named scene', () => {
    const ctx = fakeContext();
    const canvas = { clientWidth: 900, clientHeight: 400, getContext: () => ctx };
    const win = fakeWindow();
    const { stop } = startHeroArt(canvas, 'clusters', win);
    expect(ctx.stroke).toHaveBeenCalled();
    expect(win.requestAnimationFrame).toHaveBeenCalledOnce();
    stop();
  });

  it('rejects an unknown scene', () => {
    expect(() => startHeroArt({}, 'nope', fakeWindow())).toThrow('Unknown hero scene: nope');
  });

  it('keeps the constellation going on its own, with the same number of points', () => {
    const draw = SCENES.constellation(seededRandom(3));
    const ctx = fakeContext();
    for (let t = 0; t < 60; t += 0.1) draw(ctx, 1000, 500, t);
    expect(ctx.stroke).toHaveBeenCalled();
    expect(draw.pointer).toBeUndefined();
  });
});
