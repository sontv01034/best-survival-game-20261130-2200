// player.js — Wren, the lantern-keeper: movement, gathering, eating, the axe
// swing, and the slow arithmetic of health and hunger.
import { WORLD_W, WORLD_H, inPond, nearestNode } from './world.js';
import { canAfford, payCost, RECIPES } from './crafting.js';
import { isNight } from './daynight.js';
import { sfx } from './audio.js';

export const PLAYER_SPEED = 235;
export const GATHER_RANGE = 96;
export const AXE_RANGE = 92;

export function newPlayer(world) {
  return {
    x: world.clearing.x,
    y: world.clearing.y + 40,
    vx: 0, vy: 0,
    facing: 1,
    hp: 100, maxHp: 100,
    hunger: 100, maxHunger: 100,
    inventory: { wood: 0, stone: 0, fiber: 0, berries: 2, meat: 0, pelt: 0 },
    torchLit: false,
    swing: 0, swingAngle: 0,
    hurt: 0, gather: 0,
    steps: 0,
  };
}

/** Move with WASD/arrows, clamped to the hollow and kept out of the pond. */
export function movePlayer(player, world, input, dt) {
  let dx = 0;
  let dy = 0;
  if (input.keyHeld('w', 'arrowup')) dy -= 1;
  if (input.keyHeld('s', 'arrowdown')) dy += 1;
  if (input.keyHeld('a', 'arrowleft')) dx -= 1;
  if (input.keyHeld('d', 'arrowright')) dx += 1;
  const len = Math.hypot(dx, dy);
  if (len > 0) {
    dx /= len; dy /= len;
    player.facing = dx !== 0 ? Math.sign(dx) : player.facing;
    player.steps += dt * 10;
  }
  const speed = PLAYER_SPEED * (player.torchLit ? 0.94 : 1);
  const nx = player.x + dx * speed * dt;
  const ny = player.y + dy * speed * dt;
  if (!inPond(world, nx, player.y) && nx > 30 && nx < WORLD_W - 30) player.x = nx;
  if (!inPond(world, player.x, ny) && ny > 30 && ny < WORLD_H - 30) player.y = ny;
}

/** Swing the axe toward the mouse: chops, mines, picks — or hits a wolf. */
export function swingAxe(state) {
  const { player } = state;
  if (player.swing > 0) return;
  player.swing = 0.28;
  player.swingAngle = Math.atan2(state.mouseWorldY - player.y, state.mouseWorldX - player.x);
  sfx.chop();
  let hitSomething = false;
  const target = nearestNode(state.world, player.x, player.y, AXE_RANGE + 26);
  if (target && Math.abs(angleDiff(player.swingAngle, Math.atan2(target.node.y - player.y, target.node.x - player.x))) < 1.2) {
    hitSomething = true;
    gatherNode(state, target);
  }
  for (const wolf of state.wolves) {
    if (wolf.hp <= 0) continue;
    const d = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    const a = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    if (d < AXE_RANGE + 18 && Math.abs(angleDiff(player.swingAngle, a)) < 1.1) {
      hitSomething = true;
      hurtWolf(state, wolf);
    }
  }
  if (!hitSomething) {
    state.floaters.push({ x: player.x, y: player.y - 34, text: 'swish', life: 0.6, color: '#d8d2c0' });
  }
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += -Math.PI * 2;
  return d;
}

function gatherNode(state, target) {
  const { node, kind } = target;
  const player = state.player;
  node.hp -= 1;
  state.score.gathered += 1;
  const yields = { tree: 'wood', rock: 'stone', bush: 'berries', tuft: 'fiber' };
  const item = yields[kind];
  const amount = kind === 'bush' ? Math.min(2, node.berries) : 1;
  if (kind === 'bush') node.berries -= amount;
  player.inventory[item] += amount;
  burst(state, node.x, node.y, kind === 'tree' ? '#a4713b' : kind === 'rock' ? '#9aa0a8' : kind === 'bush' ? '#d94f6a' : '#c9b458', 8);
  state.floaters.push({ x: node.x, y: node.y - 30, text: `+${amount} ${item}`, life: 0.9, color: '#ffe9a8' });
  sfx.pickup();
  if (node.hp <= 0) {
    if (kind === 'tree') state.world.stumps.push({ x: node.x, y: node.y });
    if (kind === 'bush') { node.hp = 2; node.berries = 0; node.regrow = 0; }
    else if (kind !== 'bush') { /* trees and rocks stay as spent stumps / rubble */ }
    state.log.push(kind === 'tree' ? 'The oak falls. The hollow gives, and gives.' : kind === 'rock' ? 'Stone, split clean.' : kind === 'bush' ? 'Berries picked. The bush will grow more.' : 'Fiber gathered.');
  }
}

/** A wolf takes an axe hit: damage, knockback, and a chance it turns tail. */
export function hurtWolf(state, wolf) {
  wolf.hp -= 1;
  const a = Math.atan2(wolf.y - state.player.y, wolf.x - state.player.x);
  wolf.x += Math.cos(a) * 26;
  wolf.y += Math.sin(a) * 26;
  wolf.stun = 0.5;
  sfx.wolfHit();
  burst(state, wolf.x, wolf.y, '#c0392b', 10);
  state.floaters.push({ x: wolf.x, y: wolf.y - 30, text: 'THWACK', life: 0.7, color: '#ff8a70' });
  if (wolf.hp <= 0) {
    wolf.dead = true;
    state.score.wolvesDriven += 1;
    state.player.inventory.meat += 1;
    state.player.inventory.pelt += 1;
    state.log.push('The grey wolf falls. Meat and pelt — the hollow provides, harshly.');
    sfx.wolfDie();
  } else if (wolf.hp === 1) {
    wolf.fleeing = true;
    wolf.fleeTimer = 3;
    state.log.push('The wolf limps off into the dark.');
  }
}

/** Eat berries with Q, or roast/stew when the crafting keys are pressed. */
export function eatBerries(state) {
  const player = state.player;
  if (player.inventory.berries <= 0) {
    state.log.push('No berries. The bushes by the pond still bear fruit.');
    sfx.denied();
    return;
  }
  player.inventory.berries -= 1;
  player.hunger = Math.min(player.maxHunger, player.hunger + 22);
  player.hp = Math.min(player.maxHp, player.hp + 2);
  state.floaters.push({ x: player.x, y: player.y - 36, text: '+22 hunger', life: 0.9, color: '#ffb3c2' });
  sfx.eat();
}

export function feedFire(state) {
  const fire = state.structures.find((s) => s.type === 'campfire' && Math.hypot(s.x - state.player.x, s.y - state.player.y) < 130);
  if (!fire) { state.log.push('Stand by a campfire to feed it.'); sfx.denied(); return; }
  if (state.player.inventory.wood <= 0) { state.log.push('No wood to feed the fire.'); sfx.denied(); return; }
  state.player.inventory.wood -= 1;
  fire.fuel = Math.min(240, fire.fuel + 60);
  state.log.push('The fire eats the wood and burns brighter.');
  sfx.fire();
}

/** Build the recipe at the player's feet (or eat the cooked dish at once). */
export function craftRecipe(state, recipe) {
  const player = state.player;
  const nearFire = state.structures.some((s) => s.type === 'campfire' && s.fuel > 0 && Math.hypot(s.x - player.x, s.y - player.y) < 220);
  if (recipe.needs === 'campfire' && !nearFire) {
    state.log.push(`${recipe.name} needs a lit campfire nearby.`);
    sfx.denied();
    return false;
  }
  if (!canAfford(player.inventory, recipe.cost)) {
    state.log.push(`Not enough for ${recipe.name}: need ${Object.entries(recipe.cost).map(([i, n]) => `${n} ${i}`).join(', ')}.`);
    sfx.denied();
    return false;
  }
  payCost(player.inventory, recipe.cost);
  if (recipe.id === 'campfire') {
    state.structures.push({ type: 'campfire', x: player.x + player.facing * 46, y: player.y + 18, fuel: 120, lit: true });
    state.log.push('A campfire catches. Its light is a small country of its own.');
  } else if (recipe.id === 'shelter') {
    state.structures.push({ type: 'shelter', x: player.x + player.facing * 60, y: player.y + 24 });
    state.log.push('A lean-to stands. Rain and teeth, kept a little further off.');
  } else if (recipe.id === 'torch') {
    player.torchLit = true;
    state.log.push('Torch lit. The dark steps back a pace.');
  } else if (recipe.id === 'stew') {
    player.hunger = Math.min(player.maxHunger, player.hunger + 55);
    player.hp = Math.min(player.maxHp, player.hp + 8);
    state.floaters.push({ x: player.x, y: player.y - 36, text: '+55 hunger', life: 1, color: '#ffb3c2' });
    state.log.push('Berry stew, eaten by firelight. Warmth all the way down.');
  } else if (recipe.id === 'roast') {
    player.hunger = Math.min(player.maxHunger, player.hunger + 70);
    player.hp = Math.min(player.maxHp, player.hp + 12);
    state.floaters.push({ x: player.x, y: player.y - 36, text: '+70 hunger', life: 1, color: '#ffb3c2' });
    state.log.push('Roast wolf meat. The night tastes better than it looks.');
  }
  sfx.craft();
  return true;
}

/** Hunger drains; starving hurts; firelight and shelter slowly mend. */
export function updateVitals(state, dt) {
  const player = state.player;
  const night = isNight(state.dayTime);
  let drain = 100 / 260;
  if (night) drain *= 1.5;
  if (state.rain.intensity > 0.4) drain *= 1.3;
  player.hunger = Math.max(0, player.hunger - drain * dt);
  if (player.hunger <= 0) {
    player.hp -= 2.5 * dt;
    if (Math.random() < dt * 0.5) state.log.push('Starving. Find berries — the bushes remember where they grow.');
  }
  const nearFire = state.structures.some((s) => s.type === 'campfire' && s.fuel > 0 && Math.hypot(s.x - player.x, s.y - player.y) < 200);
  const underShelter = state.structures.some((s) => s.type === 'shelter' && Math.hypot(s.x - player.x, s.y - player.y) < 110);
  if (nearFire || underShelter) {
    player.hp = Math.min(player.maxHp, player.hp + (underShelter ? 2 : 1) * dt);
  }
  if (player.hp <= 0) {
    player.hp = 0;
    state.mode = 'over';
  }
  if (player.swing > 0) player.swing -= dt;
  if (player.hurt > 0) player.hurt -= dt;
}

export function burst(state, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 90;
    state.particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 30, life: 0.5 + Math.random() * 0.4, maxLife: 0.9, color, size: 2 + Math.random() * 3, kind: 'chip' });
  }
}

export { RECIPES };
