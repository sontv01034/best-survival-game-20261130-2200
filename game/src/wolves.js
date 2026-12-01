// wolves.js — the grey wolves of the hollow. They come with the dark, circle
// at the edge of firelight, and charge when they smell hunger or fear.
import { WORLD_W, WORLD_H } from './world.js';
import { isNight } from './daynight.js';
import { sfx } from './audio.js';

const WOLF_SPEED = 150;
const BITE_RANGE = 46;
const BITE_DAMAGE = 12;

/** How many wolves the night should hold on this day. */
export function wolvesTonight(day) {
  return Math.min(5, 1 + Math.floor(day / 1));
}

/** Spawn a wolf at the world's edge, far from the player's fire. */
export function spawnWolf(state, random) {
  const edge = Math.floor(random() * 4);
  let x = 0;
  let y = 0;
  if (edge === 0) { x = 60 + random() * (WORLD_W - 120); y = 60; }
  if (edge === 1) { x = 60 + random() * (WORLD_W - 120); y = WORLD_H - 60; }
  if (edge === 2) { x = 60; y = 60 + random() * (WORLD_H - 120); }
  if (edge === 3) { x = WORLD_W - 60; y = 60 + random() * (WORLD_H - 120); }
  state.wolves.push({
    x, y, hp: 3, stun: 0, biteCd: 0,
    state: 'stalk', stalkAngle: random() * Math.PI * 2,
    fleeing: false, fleeTimer: 0, dead: false,
    phase: random() * Math.PI * 2,
  });
}

/** A lit campfire (or a raised torch) keeps wolves at this distance. */
export function fireRadius(state) {
  let radius = 0;
  for (const s of state.structures) {
    if (s.type === 'campfire' && s.fuel > 0) radius = Math.max(radius, 210);
  }
  return radius;
}

function wolfNearFire(state, wolf) {
  for (const s of state.structures) {
    if (s.type === 'campfire' && s.fuel > 0 && Math.hypot(s.x - wolf.x, s.y - wolf.y) < 210) return true;
  }
  if (state.player.torchLit && Math.hypot(state.player.x - wolf.x, state.player.y - wolf.y) < 130) return true;
  return false;
}

export function updateWolves(state, dt) {
  const player = state.player;
  const night = isNight(state.dayTime);
  const wanted = night ? wolvesTonight(state.day) : 0;
  const alive = state.wolves.filter((w) => !w.dead).length;
  if (night && alive < wanted && Math.random() < dt * 0.25) {
    spawnWolf(state, Math.random);
    if (Math.random() < 0.6) sfx.howl();
  }
  for (const wolf of state.wolves) {
    if (wolf.dead) continue;
    if (wolf.stun > 0) { wolf.stun -= dt; continue; }
    if (wolf.biteCd > 0) wolf.biteCd -= dt;
    const dx = player.x - wolf.x;
    const dy = player.y - wolf.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (wolf.fleeing) {
      wolf.fleeTimer -= dt;
      wolf.x -= (dx / dist) * WOLF_SPEED * 1.2 * dt;
      wolf.y -= (dy / dist) * WOLF_SPEED * 1.2 * dt;
      if (wolf.fleeTimer <= 0) wolf.fleeing = false;
      continue;
    }
    if (!night && state.dayTime > 0.05) {
      // Daylight sends the pack back to the treeline.
      wolf.x -= (dx / dist) * WOLF_SPEED * 0.9 * dt;
      wolf.y -= (dy / dist) * WOLF_SPEED * 0.9 * dt;
      if (wolf.x < 40 || wolf.x > WORLD_W - 40 || wolf.y < 40 || wolf.y > WORLD_H - 40) wolf.dead = true;
      continue;
    }
    if (wolfNearFire(state, wolf)) {
      // Circle the firelight, waiting for the flame to die.
      wolf.stalkAngle += dt * 0.7;
      const tx = player.x + Math.cos(wolf.stalkAngle) * 250;
      const ty = player.y + Math.sin(wolf.stalkAngle) * 250;
      wolf.x += (tx - wolf.x) * Math.min(1, dt * 1.2);
      wolf.y += (ty - wolf.y) * Math.min(1, dt * 1.2);
      wolf.state = 'stalk';
      continue;
    }
    if (dist < BITE_RANGE) {
      wolf.state = 'bite';
      if (wolf.biteCd <= 0) {
        wolf.biteCd = 1.4;
        player.hp = Math.max(0, player.hp - BITE_DAMAGE);
        player.hurt = 0.5;
        const a = Math.atan2(dy, dx);
        player.x += Math.cos(a) * 18;
        player.y += Math.sin(a) * 18;
        state.floaters.push({ x: player.x, y: player.y - 36, text: `-${BITE_DAMAGE} HP`, life: 0.9, color: '#ff6b5e' });
        state.log.push('Teeth! The wolf bites — get to the fire, or fight back!');
        sfx.hurt();
        if (player.hp <= 0) state.mode = 'over';
      }
      continue;
    }
    wolf.state = dist < 420 ? 'chase' : 'stalk';
    const speed = wolf.state === 'chase' ? WOLF_SPEED : WOLF_SPEED * 0.45;
    // Wolves weave as they close in, so the approach reads on screen.
    const weave = Math.sin(state.time * 2 + wolf.phase) * 0.35;
    const ax = dx / dist;
    const ay = dy / dist;
    const px = -ay * weave;
    const py = ax * weave;
    wolf.x += (ax + px) * speed * dt;
    wolf.y += (ay + py) * speed * dt;
    wolf.x = Math.max(30, Math.min(WORLD_W - 30, wolf.x));
    wolf.y = Math.max(30, Math.min(WORLD_H - 30, wolf.y));
  }
  state.wolves = state.wolves.filter((w) => !w.dead);
}
