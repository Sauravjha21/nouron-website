import { describe, expect, it, vi } from 'vitest';
import {
  SCENES,
  fadeLeft,
  linksBetween,
  makeNodes,
  nodeAt,
  ridge,
  startHeroArt,
  strandY,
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

describe('braid and terrain helpers', () => {
  it('keeps the three strands inside the canvas and apart in phase', () => {
    for (let x = 0; x <= 1; x += 0.1) {
      const ys = [0, 1, 2].map((s) => strandY(x, s, 2));
      for (const y of ys) {
        expect(y).toBeGreaterThan(0.3);
        expect(y).toBeLessThan(0.8);
      }
    }
    expect(strandY(0.5, 0, 1)).not.toBeCloseTo(strandY(0.5, 1, 1), 3);
  });

  it('only raises the ground, never lowers it', () => {
    for (let x = 0; x <= 1; x += 0.05) {
      const bump = ridge(x, 3, 7);
      expect(bump).toBeGreaterThanOrEqual(0);
      expect(bump).toBeLessThan(0.15);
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
    const { stop } = startHeroArt(canvas, 'braid', win);
    expect(ctx.stroke).toHaveBeenCalled();
    expect(win.requestAnimationFrame).toHaveBeenCalledOnce();
    stop();
  });

  it('rejects an unknown scene', () => {
    expect(() => startHeroArt({}, 'nope', fakeWindow())).toThrow('Unknown hero scene: nope');
  });
});
