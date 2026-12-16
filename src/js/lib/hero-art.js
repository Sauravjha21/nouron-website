/**
 * Moving artwork for the heroes of the inner pages, each one echoing what the
 * page is about, in the same thin-line style as the home page's fitted curves:
 *
 * - `network` (What we do): a small network of nodes with signals travelling
 *   along its links, for data systems and intelligent tools.
 * - `braid` (About us): three strands that weave in and out of one another,
 *   for a team working together.
 * - `terrain` (Our work): stacked ridge lines over gently shifting ground, like
 *   fields and landscapes, for work across sectors.
 *
 * Every scene sits mostly on the right and fades out to the left, so the hero
 * text stays easy to read.
 *
 * @module hero-art
 */

import { animateCanvas } from './canvas-loop.js';
import { seededRandom } from './waves.js';

/**
 * Fades everything already drawn towards the left edge.
 *
 * @param {CanvasRenderingContext2D} ctx - The context to fade.
 * @param {number} width - Canvas width.
 * @param {number} height - Canvas height.
 */
export function fadeLeft(ctx, width, height) {
  const mask = ctx.createLinearGradient(0, 0, width, 0);
  mask.addColorStop(0, 'rgba(0, 0, 0, 0.06)');
  mask.addColorStop(0.45, 'rgba(0, 0, 0, 0.45)');
  mask.addColorStop(0.7, 'rgba(0, 0, 0, 1)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * Places the nodes of the network scene, mostly on the right half.
 *
 * @param {number} count - Number of nodes.
 * @param {() => number} random - Random number source.
 * @returns {{ x: number, y: number, phase: number, r: number }[]} Node positions as fractions.
 */
export function makeNodes(count, random) {
  return Array.from({ length: count }, () => ({
    x: 0.25 + random() * 0.75,
    y: 0.22 + random() * 0.7,
    phase: random() * Math.PI * 2,
    r: 1.6 + random() * 1.8,
  }));
}

/**
 * Where a node is at time t: it drifts a little around its resting place.
 *
 * @param {{ x: number, y: number, phase: number }} node - From makeNodes.
 * @param {number} t - Time in seconds.
 * @returns {{ x: number, y: number }} Position as fractions of the canvas.
 */
export function nodeAt(node, t) {
  return {
    x: node.x + 0.012 * Math.sin(t * 0.35 + node.phase),
    y: node.y + 0.03 * Math.cos(t * 0.3 + node.phase * 1.3),
  };
}

/**
 * Pairs of nodes close enough to be linked.
 *
 * @param {{ x: number, y: number }[]} nodes - Node positions.
 * @param {number} maxDistance - Longest link, as a fraction of the width.
 * @param {number} aspect - Width divided by height, so distances look right.
 * @returns {[number, number][]} Index pairs.
 */
export function linksBetween(nodes, maxDistance, aspect) {
  /** @type {[number, number][]} */
  const links = [];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i].x - nodes[j].x;
      const dy = (nodes[i].y - nodes[j].y) / aspect;
      if (Math.hypot(dx, dy) < maxDistance) links.push([i, j]);
    }
  }
  return links;
}

/**
 * Height of the ground in the terrain scene.
 *
 * @param {number} x - Horizontal position from 0 to 1.
 * @param {number} row - Ridge line number, 0 at the back.
 * @param {number} t - Time in seconds.
 * @returns {number} Upward bump as a fraction of the height (0 to about 0.12).
 */
export function ridge(x, row, t) {
  const hills =
    Math.sin(x * 7.5 + row * 0.55 + t * 0.12) * 0.5 +
    Math.sin(x * 13 - row * 0.8 - t * 0.09) * 0.3 +
    Math.sin(x * 3.2 + row * 0.25 + t * 0.05) * 0.6;
  return Math.max(0, hills) * 0.07 * (0.4 + x);
}

/**
 * Vertical position of one strand in the braid scene.
 *
 * @param {number} x - Horizontal position from 0 to 1.
 * @param {number} strand - 0, 1 or 2.
 * @param {number} t - Time in seconds.
 * @returns {number} Vertical position from 0 (top) to 1 (bottom).
 */
export function strandY(x, strand, t) {
  const phase = (strand * 2 * Math.PI) / 3;
  return 0.55 + 0.17 * Math.sin(x * 9 - t * 0.35 + phase) * (0.35 + 0.65 * x);
}

/** @type {Record<string, (random: () => number) => import('./canvas-loop.js').DrawFrame>} */
export const SCENES = {
  network(random) {
    const nodes = makeNodes(34, random);
    const pulses = Array.from({ length: 10 }, () => ({
      pick: random(),
      offset: random(),
      rate: 0.15 + random() * 0.2,
    }));
    return (ctx, width, height, t) => {
      const points = nodes.map((node) => nodeAt(node, t));
      const links = linksBetween(points, 0.15, width / height);
      ctx.lineWidth = 1;
      for (const [i, j] of links) {
        ctx.strokeStyle = 'rgba(143, 198, 224, 0.28)';
        ctx.beginPath();
        ctx.moveTo(points[i].x * width, points[i].y * height);
        ctx.lineTo(points[j].x * width, points[j].y * height);
        ctx.stroke();
      }
      for (const [k, point] of points.entries()) {
        ctx.strokeStyle = 'rgba(181, 228, 216, 0.75)';
        ctx.beginPath();
        ctx.arc(point.x * width, point.y * height, nodes[k].r + 1.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Signals travelling along some of the links.
      if (links.length) {
        ctx.fillStyle = 'rgba(232, 168, 106, 0.95)';
        for (const pulse of pulses) {
          const [i, j] = links[Math.floor(pulse.pick * links.length)];
          const f = (t * pulse.rate + pulse.offset) % 1;
          ctx.beginPath();
          ctx.arc(
            (points[i].x + (points[j].x - points[i].x) * f) * width,
            (points[i].y + (points[j].y - points[i].y) * f) * height,
            2.2,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      fadeLeft(ctx, width, height);
    };
  },

  braid() {
    const colours = ['181, 228, 216', '232, 168, 106', '230, 184, 226'];
    return (ctx, width, height, t) => {
      const step = Math.max(5, width / 200);
      for (let strand = 0; strand < 3; strand++) {
        // A few faint echoes around each strand, then the strand itself.
        for (let echo = -2; echo <= 2; echo++) {
          ctx.strokeStyle = `rgba(${colours[strand]}, ${echo === 0 ? 0.9 : 0.18})`;
          ctx.lineWidth = echo === 0 ? 1.8 : 1;
          ctx.beginPath();
          for (let px = 0; px <= width + step; px += step) {
            const x = px / width;
            const y = (strandY(x, strand, t) + echo * 0.012 * (0.3 + x)) * height;
            if (px === 0) ctx.moveTo(px, y);
            else ctx.lineTo(px, y);
          }
          ctx.stroke();
        }
      }
      fadeLeft(ctx, width, height);
    };
  },

  terrain() {
    const rows = 16;
    return (ctx, width, height, t) => {
      const step = Math.max(5, width / 220);
      ctx.lineWidth = 1;
      for (let row = 0; row < rows; row++) {
        const base = 0.3 + (row / (rows - 1)) * 0.62;
        ctx.strokeStyle = `rgba(181, 228, 216, ${(0.18 + (row / rows) * 0.5).toFixed(2)})`;
        ctx.beginPath();
        for (let px = 0; px <= width + step; px += step) {
          const x = px / width;
          const y = (base - ridge(x, row, t)) * height;
          if (px === 0) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }
        ctx.stroke();
      }
      fadeLeft(ctx, width, height);
    };
  },
};

/**
 * Starts a scene on a canvas.
 *
 * @param {HTMLCanvasElement} canvas - The canvas to draw on.
 * @param {string} scene - One of the keys of SCENES.
 * @param {Window} [win] - The window to use; defaults to the global one.
 * @returns {{ stop: () => void }} Stops the animation.
 * @throws {Error} When the scene name is unknown.
 */
export function startHeroArt(canvas, scene, win = window) {
  const make = SCENES[scene];
  if (!make) throw new Error(`Unknown hero scene: ${scene}`);
  return animateCanvas(canvas, make(seededRandom(1729)), {}, win);
}
