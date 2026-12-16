/**
 * Moving artwork for the heroes of the inner pages, each one echoing what the
 * page is about, in the same thin-line style as the home page's fitted curves:
 *
 * - `network` (What we do): a small network of nodes with signals travelling
 *   along its links, for data systems and intelligent tools.
 * - `constellation` (About us): glowing points drifting on blue that link up
 *   when they come close, like people and ideas connecting. It reacts to the
 *   visitor: points reach out to the pointer, and a click sends out a ripple
 *   that scatters nearby points, which fade away and slowly reappear elsewhere.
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
 * Pushes points away from a click, harder the closer they are.
 *
 * @param {{ x: number, y: number, vx: number, vy: number }[]} points - Changed in place.
 * @param {{ x: number, y: number }} at - The click, in fractions.
 * @param {number} aspect - Width divided by height.
 * @param {number} reach - Radius of the push, as a fraction of the width.
 */
export function pushAway(points, at, aspect, reach) {
  for (const p of points) {
    const dx = p.x - at.x;
    const dy = (p.y - at.y) / aspect;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < reach) {
      const strength = 0.35 * (1 - d / reach);
      p.vx += (dx / d) * strength;
      p.vy += (dy / d) * strength * aspect;
    }
  }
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
    const FADE_OUT = 2.5;
    const FADE_IN = 2.5;
    const newPoint = () => {
      const angle = random() * Math.PI * 2;
      const speed = 0.006 + random() * 0.008;
      return {
        x: random(),
        y: random(),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        z: 0.4 + random() * 0.6,
        /** @type {number | null} When it started fading out after a click. */
        fadingSince: null,
        /** @type {number | null} When it reappeared, to fade back in. */
        bornAt: null,
      };
    };
    const points = Array.from({ length: 70 }, newPoint);
    /** @type {{ x: number, y: number } | null} */
    let pointer = null;
    /** @type {{ x: number, y: number, born: number }[]} */
    const ripples = [];
    let last = 0;
    let now = 0;

    /** How visible a point is right now, from 0 to 1. @param {ReturnType<typeof newPoint>} p */
    const visibility = (p) => {
      if (p.fadingSince !== null) return Math.max(0, 1 - (now - p.fadingSince) / FADE_OUT);
      if (p.bornAt !== null) return Math.min(1, (now - p.bornAt) / FADE_IN);
      return 1;
    };

    /** @type {import('./canvas-loop.js').DrawFrame & { pointer?: object }} */
    const draw = (ctx, width, height, t) => {
      const dt = last ? Math.min(Math.max(t - last, 0), 0.1) : 0;
      last = t;
      now = t;
      for (const [k, p] of points.entries()) {
        stepPoint(p, dt);
        // A faded point comes back somewhere else, fading in gently.
        if (p.fadingSince !== null && now - p.fadingSince >= FADE_OUT) {
          points[k] = { ...newPoint(), bornAt: now };
        }
      }
      const seen = points.map(visibility);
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
        if (pointer) {
          const d = Math.hypot((a.x - pointer.x) * width, (a.y - pointer.y) * height);
          if (d < linkDistance * 1.3) {
            ctx.strokeStyle = `rgba(181, 228, 216, ${((1 - d / (linkDistance * 1.3)) * 0.7 * seen[i]).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x * width, a.y * height);
            ctx.lineTo(pointer.x * width, pointer.y * height);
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

      // Ripples from clicks.
      for (let k = ripples.length - 1; k >= 0; k--) {
        const age = t - ripples[k].born;
        if (age > 1.6) {
          ripples.splice(k, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(181, 228, 216, ${(0.6 * (1 - age / 1.6)).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ripples[k].x * width, ripples[k].y * height, 20 + age * 220, 0, Math.PI * 2);
        ctx.stroke();
      }
      fadeLeft(ctx, width, height, 0.3);
    };

    draw.pointer = {
      /** @param {{ x: number, y: number }} at */
      move(at) {
        pointer = at;
      },
      leave() {
        pointer = null;
      },
      /** @param {{ x: number, y: number }} at @param {number} aspect */
      click(at, aspect) {
        const reach = 0.25;
        pushAway(points, at, aspect, reach);
        // Points near the click fade away slowly, clearing the space.
        for (const p of points) {
          const d = Math.hypot(p.x - at.x, (p.y - at.y) / aspect);
          if (d < reach && p.fadingSince === null) p.fadingSince = now;
        }
        ripples.push({ ...at, born: now });
      },
      /** @returns {number} How many points are fading out, for tests. */
      fading() {
        return points.filter((p) => p.fadingSince !== null).length;
      },
      /** @returns {number} How many points there are, for tests. */
      count() {
        return points.length;
      },
    };
    return draw;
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
 * @returns {{ stop: () => void }} Stops the animation and removes any listeners.
 * @throws {Error} When the scene name is unknown.
 */
export function startHeroArt(canvas, scene, win = window) {
  const make = SCENES[scene];
  if (!make) throw new Error(`Unknown hero scene: ${scene}`);
  const draw = make(seededRandom(1729));
  const loop = animateCanvas(canvas, draw, {}, win);
  const area = canvas.parentElement;
  const handlers = draw.pointer;
  if (!handlers || !area) return loop;

  /** @param {MouseEvent} event @returns {{ x: number, y: number }} */
  const where = (event) => {
    const box = canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };
  /** @param {MouseEvent} event */
  const onMove = (event) => handlers.move(where(event));
  const onLeave = () => handlers.leave();
  /** @param {MouseEvent} event */
  const onClick = (event) => {
    // Clicks on links and buttons keep their normal job.
    if (event.target instanceof Element && event.target.closest('a, button, input, select, textarea')) return;
    const box = canvas.getBoundingClientRect();
    handlers.click(where(event), box.width / box.height || 1);
  };
  area.addEventListener('pointermove', onMove);
  area.addEventListener('pointerleave', onLeave);
  area.addEventListener('click', onClick);
  return {
    stop() {
      loop.stop();
      area.removeEventListener('pointermove', onMove);
      area.removeEventListener('pointerleave', onLeave);
      area.removeEventListener('click', onClick);
    },
  };
}
