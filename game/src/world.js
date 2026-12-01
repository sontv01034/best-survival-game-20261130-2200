// world.js — the hollow itself: seeded generation of trees, rocks, berry
// bushes, grass tufts, flowers and the pond, plus lookups for gathering.
export const WORLD_W = 2600;
export const WORLD_H = 1900;

// Mulberry32: a small deterministic PRNG so a seed always grows the same hollow.
export function makeRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scatter(random, count, margin, avoid) {
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard++ < count * 40) {
    const x = margin + random() * (WORLD_W - margin * 2);
    const y = margin + random() * (WORLD_H - margin * 2);
    if (avoid && avoid.some((a) => Math.hypot(x - a.x, y - a.y) < a.r)) continue;
    if (spots.some((s) => Math.hypot(x - s.x, y - s.y) < 46)) continue;
    spots.push({ x, y });
  }
  return spots;
}

/** Build a fresh world from a seed. Nodes carry `hp` (hits left) and `kind`. */
export function generateWorld(seed) {
  const random = makeRandom(seed);
  const pond = { x: WORLD_W * 0.72, y: WORLD_H * 0.30, rx: 220, ry: 130 };
  const clearing = { x: WORLD_W * 0.5, y: WORLD_H * 0.52, r: 130 };
  const avoid = [
    { x: pond.x, y: pond.y, r: 260 },
    { x: clearing.x, y: clearing.y, r: 150 },
  ];
  const world = {
    seed,
    pond,
    clearing,
    trees: [],
    rocks: [],
    bushes: [],
    tufts: [],
    flowers: [],
    stumps: [],
  };
  for (const s of scatter(random, 64, 90, avoid)) {
    world.trees.push({ x: s.x, y: s.y, hp: 3, kind: random() < 0.45 ? 'pine' : 'oak', sway: random() * 6.28, size: 0.85 + random() * 0.4 });
  }
  for (const s of scatter(random, 26, 90, avoid)) {
    world.rocks.push({ x: s.x, y: s.y, hp: 3, size: 0.8 + random() * 0.5 });
  }
  for (const s of scatter(random, 22, 90, avoid)) {
    world.bushes.push({ x: s.x, y: s.y, hp: 2, berries: 3 + Math.floor(random() * 3), regrow: 0 });
  }
  for (const s of scatter(random, 40, 60, avoid)) {
    world.tufts.push({ x: s.x, y: s.y, hp: 1, sway: random() * 6.28 });
  }
  for (const s of scatter(random, 70, 60, avoid)) {
    world.flowers.push({ x: s.x, y: s.y, color: ['#e86a8a', '#f2c14e', '#c9a7eb', '#f4f1de'][Math.floor(random() * 4)], sway: random() * 6.28 });
  }
  return world;
}

/** Is a point inside the pond (impassable water)? */
export function inPond(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}

/** The nearest gatherable node within `range` of a point, or null. */
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestD = range;
  const consider = (list, kind) => {
    for (const node of list) {
      if (node.hp <= 0) continue;
      if (kind === 'bush' && node.berries <= 0) continue;
      const d = Math.hypot(node.x - x, node.y - y);
      if (d < bestD) { bestD = d; best = { node, kind }; }
    }
  };
  consider(world.trees, 'tree');
  consider(world.rocks, 'rock');
  consider(world.bushes, 'bush');
  consider(world.tufts, 'tuft');
  return best;
}

/** Bushes slowly grow their berries back while the player survives. */
export function regrowBushes(world, dt) {
  for (const bush of world.bushes) {
    if (bush.berries < 5) {
      bush.regrow += dt;
      if (bush.regrow > 25) { bush.regrow = 0; bush.berries += 1; }
    }
  }
}
