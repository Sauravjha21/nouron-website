/**
 * Moving artwork for the heroes of the inner pages, each one echoing what the
 * page is about, in the same thin-line style as the home page's fitted curves:
 *
 * - `network` (What we do): a small network of nodes with signals travelling
 *   along its links, for data systems and intelligent tools.
 * - `layers` (About us): the layers of a neural network, with activity
 *   flowing from layer to layer, for a team whose skills connect.
 * - `clusters` (Our work): points settling into five groups, as in a
 *   clustering model, one group for each sector.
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
 * Node positions of the neural network scene: columns of nodes on the right.
 *
 * @param {number[]} sizes - Number of nodes in each layer, left to right.
 * @returns {{ x: number, y: number }[][]} Positions as fractions, one array per layer.
 */
export function layerNodes(sizes) {
  return sizes.map((size, layer) => {
    const x = 0.5 + (layer / (sizes.length - 1)) * 0.44;
    return Array.from({ length: size }, (_, i) => ({ x, y: 0.6 + (i - (size - 1) / 2) * 0.1 }));
  });
}

/** Colours of the five clusters, one per sector. */
export const CLUSTER_COLOURS = [
  '125, 211, 252',
  '244, 143, 177',
  '181, 228, 216',
  '232, 168, 106',
  '196, 181, 253',
];

/**
 * Where a point of the clusters scene is: it circles its group's centre, and
 * the group tightens and loosens slowly, like a model settling.
 *
 * @param {{ x: number, y: number }} centre - The group's centre, as fractions.
 * @param {{ angle: number, radius: number, speed: number }} point - The point's own motion.
 * @param {number} t - Time in seconds.
 * @param {number} aspect - Width divided by height.
 * @returns {{ x: number, y: number }} Position as fractions.
 */
export function clusterPoint(centre, point, t, aspect) {
  const spread = 0.75 + 0.25 * Math.sin(t * 0.4 + point.angle);
  const angle = point.angle + t * point.speed;
  return {
    x: centre.x + (Math.cos(angle) * point.radius * spread) / aspect,
    y: centre.y + Math.sin(angle) * point.radius * spread,
  };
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

  layers() {
    const layers = layerNodes([4, 6, 6, 5, 3]);
    return (ctx, width, height, t) => {
      ctx.lineWidth = 1;
      // Links between neighbouring layers, brightening as activity passes.
      for (let l = 0; l < layers.length - 1; l++) {
        const wave = 0.5 + 0.5 * Math.sin(t * 1.2 - l * 1.1);
        for (const [i, a] of layers[l].entries()) {
          for (const [j, b] of layers[l + 1].entries()) {
            const weight = 0.5 + 0.5 * Math.sin(i * 1.7 + j * 2.3 + l);
            ctx.strokeStyle = `rgba(165, 180, 252, ${(0.1 + 0.35 * weight * wave).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x * width, a.y * height);
            ctx.lineTo(b.x * width, b.y * height);
            ctx.stroke();
          }
        }
      }
      // Signals travelling from layer to layer.
      ctx.fillStyle = 'rgba(125, 211, 252, 0.95)';
      for (let l = 0; l < layers.length - 1; l++) {
        const f = (t * 0.45 + l * 0.37) % 1;
        for (let k = 0; k < 2; k++) {
          const a = layers[l][(k * 3 + l) % layers[l].length];
          const b = layers[l + 1][(k * 2 + l * 3) % layers[l + 1].length];
          ctx.beginPath();
          ctx.arc((a.x + (b.x - a.x) * f) * width, (a.y + (b.y - a.y) * f) * height, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Nodes that light up as the activity reaches them.
      for (const [l, layer] of layers.entries()) {
        for (const [i, node] of layer.entries()) {
          const glow = 0.5 + 0.5 * Math.sin(t * 1.2 - l * 1.1 + i * 0.6);
          ctx.fillStyle = `rgba(23, 17, 66, 1)`;
          ctx.strokeStyle = `rgba(181, 228, 216, ${(0.45 + 0.5 * glow).toFixed(2)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(node.x * width, node.y * height, 5 + 1.5 * glow, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      fadeLeft(ctx, width, height);
    };
  },

  clusters(random) {
    const centres = [
      { x: 0.66, y: 0.4 },
      { x: 0.74, y: 0.74 },
      { x: 0.83, y: 0.34 },
      { x: 0.93, y: 0.64 },
      { x: 0.6, y: 0.75 },
    ];
    const points = Array.from({ length: 150 }, (_, i) => ({
      group: i % centres.length,
      angle: random() * Math.PI * 2,
      radius: 0.03 + random() * 0.12,
      speed: (random() - 0.5) * 0.25,
    }));
    return (ctx, width, height, t) => {
      const aspect = width / height;
      for (const point of points) {
        const centre = centres[point.group];
        const { x, y } = clusterPoint(centre, point, t, aspect);
        ctx.strokeStyle = `rgba(${CLUSTER_COLOURS[point.group]}, 0.08)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(centre.x * width, centre.y * height);
        ctx.lineTo(x * width, y * height);
        ctx.stroke();
        ctx.fillStyle = `rgba(${CLUSTER_COLOURS[point.group]}, 0.85)`;
        ctx.beginPath();
        ctx.arc(x * width, y * height, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const [k, centre] of centres.entries()) {
        ctx.strokeStyle = `rgba(${CLUSTER_COLOURS[k]}, 0.9)`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(centre.x * width, centre.y * height, 7 + 2 * Math.sin(t * 0.8 + k), 0, Math.PI * 2);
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
