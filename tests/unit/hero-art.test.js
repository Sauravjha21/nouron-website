import { describe, expect, it, vi } from 'vitest';
import {
  CLUSTER_COLOURS,
  SCENES,
  clusterPoint,
  fadeLeft,
  pushAway,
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

  it('pushes nearby points away from a click and leaves far ones alone', () => {
    const near = { x: 0.55, y: 0.5, vx: 0, vy: 0 };
    const far = { x: 0.95, y: 0.5, vx: 0, vy: 0 };
    pushAway([near, far], { x: 0.5, y: 0.5 }, 2, 0.25);
    expect(near.vx).toBeGreaterThan(0);
    expect(far.vx).toBe(0);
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

  it('lets the constellation react to the pointer and to clicks', () => {
    const ctx = fakeContext();
    document.body.innerHTML = '<div id="hero"><canvas></canvas><a href="#">Link</a></div>';
    const hero = document.getElementById('hero');
    const canvas = hero.querySelector('canvas');
    canvas.getContext = () => ctx;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 });
    const win = fakeWindow();
    const { stop } = startHeroArt(canvas, 'constellation', win);
    const tick = win.requestAnimationFrame.mock.calls[0][0];
    const strokesBefore = () => ctx.stroke.mock.calls.length;

    hero.dispatchEvent(new MouseEvent('pointermove', { clientX: 600, clientY: 250 }));
    hero.dispatchEvent(new MouseEvent('click', { clientX: 600, clientY: 250, bubbles: true }));
    let before = strokesBefore();
    tick(1000);
    // The click adds a ripple, so this frame draws more than lines between points.
    expect(ctx.stroke.mock.calls.length).toBeGreaterThan(before);

    // Clicking a link does not count as playing with the artwork.
    hero.querySelector('a').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    hero.dispatchEvent(new MouseEvent('pointerleave'));
    before = strokesBefore();
    tick(1100);
    expect(ctx.stroke.mock.calls.length).toBeGreaterThan(before);
    stop();
  });

  it('works without pointer handling for scenes that have none', () => {
    const ctx = fakeContext();
    const canvas = { clientWidth: 900, clientHeight: 400, getContext: () => ctx, parentElement: null };
    expect(() => startHeroArt(canvas, 'network', fakeWindow()).stop()).not.toThrow();
  });

  it('fades clicked points away and brings them back elsewhere, keeping the count', () => {
    const draw = SCENES.constellation(seededRandom(3));
    const ctx = fakeContext();
    draw(ctx, 1000, 500, 1);
    const total = draw.pointer.count();
    draw.pointer.click({ x: 0.5, y: 0.5 }, 2);
    expect(draw.pointer.fading()).toBeGreaterThan(0);
    // Step through the fade, a tenth of a second at a time.
    for (let t = 1.1; t < 5; t += 0.1) draw(ctx, 1000, 500, t);
    expect(draw.pointer.fading()).toBe(0);
    expect(draw.pointer.count()).toBe(total);
  });
});
