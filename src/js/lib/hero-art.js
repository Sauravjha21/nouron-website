/**
 * Moving artwork for the heroes of the inner pages, each one echoing what the
 * page is about, in the same thin-line style as the home page's fitted curves:
 *
 * - `network` (What we do): a small network of nodes with signals travelling
 *   along its links, for data systems and intelligent tools.
 * - `constellation` (About us): glowing points drifting on blue that link up
 *   when they come close, like people and ideas connecting. Each point slowly
 *   fades in, drifts for a while, fades away and reappears elsewhere. It does
 *   not react to the visitor.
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
 * @param {number} [floor] - How much stays visible at the far left (0 to 1).
 */
export function fadeLeft(ctx, width, height, floor = 0.06) {
  const mask = ctx.createLinearGradient(0, 0, width, 0);
  mask.addColorStop(0, `rgba(0, 0, 0, ${floor})`);
  mask.addColorStop(0.45, `rgba(0, 0, 0, ${Math.max(floor, 0.45)})`);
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

/**
 * Moves a point of the constellation one step: it drifts, slows down after a
 * push, and wraps around the edges.
 *
 * @param {{ x: number, y: number, vx: number, vy: number }} p - The point, in fractions; changed in place.
 * @param {number} dt - Seconds since the last step.
 */
export function stepPoint(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  // Pushes from clicks fade away; the slow drift stays.
  const damping = Math.exp(-dt * 1.5);
  const drift = 0.012;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > drift) {
    const target = drift + (speed - drift) * damping;
    p.vx *= target / speed;
    p.vy *= target / speed;
  }
  if (p.x < -0.05) p.x += 1.1;
  if (p.x > 1.05) p.x -= 1.1;
  if (p.y < -0.05) p.y += 1.1;
  if (p.y > 1.05) p.y -= 1.1;
}

/**
 * How visible a constellation point is during its life: it fades in slowly,
 * stays, then fades out slowly.
 *
 * @param {number} age - Seconds since the point appeared.
 * @param {number} life - How long the point lives, in seconds.
 * @param {number} fade - How long each fade takes, in seconds.
 * @returns {number} Visibility from 0 to 1.
 */
export function lifeVisibility(age, life, fade) {
  if (age <= 0 || age >= life) return 0;
  const v = Math.min(1, age / fade, (life - age) / fade);
  // Ease in and out, so the change is hard to notice.
  return v * v * (3 - 2 * v);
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

  constellation(random) {
    const FADE = 5;
    /** @param {number} born - When the point appears, in seconds. */
    const newPoint = (born) => {
      const angle = random() * Math.PI * 2;
      const speed = 0.006 + random() * 0.008;
      return {
        x: random(),
        y: random(),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        z: 0.4 + random() * 0.6,
        born,
        life: 14 + random() * 14,
      };
    };
    // Start points at different moments of their lives so they never fade together.
    const points = Array.from({ length: 70 }, () => {
      const p = newPoint(0);
      p.born = -random() * p.life;
      return p;
    });
    let last = 0;

    return (ctx, width, height, t) => {
      const dt = last ? Math.min(Math.max(t - last, 0), 0.1) : 0;
      last = t;
      for (const [k, p] of points.entries()) {
        stepPoint(p, dt);
        if (t - p.born >= p.life) points[k] = newPoint(t);
      }
      const seen = points.map((p) => lifeVisibility(t - p.born, p.life, FADE));
      const linkDistance = Math.min(170, width * 0.14);

      ctx.lineWidth = 1;
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        for (let j = i + 1; j < points.length; j++) {
          const b = points[j];
          const d = Math.hypot((a.x - b.x) * width, (a.y - b.y) * height);
          if (d < linkDistance) {
            const alpha = (1 - d / linkDistance) * 0.45 * Math.min(a.z, b.z) * Math.min(seen[i], seen[j]);
            ctx.strokeStyle = `rgba(214, 232, 255, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x * width, a.y * height);
            ctx.lineTo(b.x * width, b.y * height);
            ctx.stroke();
          }
        }
      }

      for (const [i, p] of points.entries()) {
        const r = 1.4 + 2.2 * p.z;
        ctx.fillStyle = `rgba(214, 232, 255, ${(0.14 * p.z * seen[i]).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x * width, p.y * height, r * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(240, 247, 255, ${((0.55 + 0.45 * p.z) * seen[i]).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x * width, p.y * height, r, 0, Math.PI * 2);
        ctx.fill();
      }
      fadeLeft(ctx, width, height, 0.3);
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
