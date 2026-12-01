// shots.js — deterministic scenes for the entry's screenshots, driven by
// `?shot=<name>` in the page URL. Each scene starts the game mid-play with
// the time of day, inventory, buildings and wolves the shot needs, so the
// screenshots are real renders of the game's own code, not staged images.
import { newPlayer } from './player.js';
import { generateWorld } from './world.js';
import { newRain } from './daynight.js';

export const SHOT_NAMES = ['day', 'night', 'craft', 'hunt'];

/** A fresh state staged for one named shot. */
export function stateForShot(name) {
  const world = generateWorld(7);
  const state = {
    mode: 'playing',
    time: 12,
    day: name === 'night' || name === 'hunt' ? 3 : 1,
    dayTime: 0.3,
    world,
    player: newPlayer(world),
    wolves: [],
    structures: [],
    particles: [],
    floaters: [],
    rain: newRain(),
    log: [],
    logEntries: [],
    score: { gathered: 0, wolvesDriven: 0 },
    craftOpen: false,
    camera: { x: 0, y: 0 },
    nearest: null,
    mouseWorldX: 0,
    mouseWorldY: 0,
  };
  const p = state.player;
  if (name === 'day') {
    // Midday, axe raised at an oak, pockets already half full.
    state.dayTime = 0.3;
    p.inventory = { wood: 6, stone: 4, fiber: 3, berries: 5, meat: 0, pelt: 0 };
    p.x = world.clearing.x - 60;
    p.y = world.clearing.y + 60;
    const oak = world.trees.find((t) => Math.hypot(t.x - p.x, t.y - p.y) < 200) ?? world.trees[0];
    p.x = oak.x - 70;
    p.y = oak.y + 20;
    p.swing = 0.2;
    p.swingAngle = Math.atan2(oak.y - p.y, oak.x - p.x);
    state.score.gathered = 9;
    state.log.push('The oak falls. The hollow gives, and gives.');
  }
  if (name === 'night') {
    // Deep night: a fed campfire, a lean-to, and a wolf circling the light.
    state.dayTime = 0.82;
    state.day = 2;
    p.inventory = { wood: 12, stone: 6, fiber: 5, berries: 8, meat: 1, pelt: 1 };
    p.x = world.clearing.x;
    p.y = world.clearing.y + 60;
    state.structures.push({ type: 'campfire', x: p.x + 60, y: p.y - 10, fuel: 200, lit: true });
    state.structures.push({ type: 'shelter', x: p.x - 120, y: p.y + 40 });
    state.wolves.push({ x: p.x + 255, y: p.y - 95, hp: 3, stun: 0, biteCd: 0, state: 'stalk', stalkAngle: 0.6, fleeing: false, fleeTimer: 0, dead: false, phase: 1 });
    state.score.gathered = 24;
    state.score.wolvesDriven = 1;
    p.hunger = 62;
    p.hp = 88;
    state.log.push('Night falls. The fire is your small country of light.');
    for (let i = 0; i < 14; i++) {
      state.particles.push({ x: p.x + 60 + (Math.random() - 0.5) * 90, y: p.y - 10 + (Math.random() - 0.5) * 50, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 40, life: 0.8, maxLife: 1, color: '#ff9d2e', size: 2 + Math.random() * 2, kind: 'ember' });
    }
  }
  if (name === 'craft') {
    // Dusk, the crafting panel open, a campfire lit, stew on the menu.
    state.dayTime = 0.62;
    p.inventory = { wood: 14, stone: 8, fiber: 9, berries: 7, meat: 2, pelt: 1 };
    p.x = world.clearing.x;
    p.y = world.clearing.y + 60;
    state.structures.push({ type: 'campfire', x: p.x + 70, y: p.y - 6, fuel: 160, lit: true });
    state.structures.push({ type: 'shelter', x: p.x - 130, y: p.y + 44 });
    state.craftOpen = true;
    state.score.gathered = 31;
    p.hunger = 48;
    state.log.push('Dusk. Build, eat, and be ready — the wolves come with the dark.');
  }
  if (name === 'hunt') {
    // Night combat: a wolf lunging in close, the axe mid-swing, health dented.
    state.dayTime = 0.86;
    state.day = 3;
    p.inventory = { wood: 9, stone: 5, fiber: 4, berries: 3, meat: 0, pelt: 2 };
    p.torchLit = true;
    p.x = world.clearing.x;
    p.y = world.clearing.y + 60;
    p.hp = 64;
    p.hunger = 41;
    state.structures.push({ type: 'campfire', x: p.x - 190, y: p.y - 90, fuel: 90, lit: true });
    const wolf = { x: p.x + 84, y: p.y - 30, hp: 2, stun: 0, biteCd: 0, state: 'chase', stalkAngle: 0, fleeing: false, fleeTimer: 0, dead: false, phase: 2 };
    state.wolves.push(wolf);
    state.wolves.push({ x: p.x + 260, y: p.y + 130, hp: 3, stun: 0, biteCd: 0, state: 'stalk', stalkAngle: 2.2, fleeing: false, fleeTimer: 0, dead: false, phase: 4 });
    p.swing = 0.18;
    p.swingAngle = Math.atan2(wolf.y - p.y, wolf.x - p.x);
    state.score.gathered = 27;
    state.score.wolvesDriven = 2;
    state.floaters.push({ x: wolf.x, y: wolf.y - 34, text: 'THWACK', life: 0.9, color: '#ff8a70' });
    state.log.push('Teeth! The wolf bites — get to the fire, or fight back!');
  }
  state.camera.x = Math.max(0, Math.min(2600 - 1280, p.x - 640));
  state.camera.y = Math.max(0, Math.min(1900 - 800, p.y - 400));
  // Keep the gather prompt out of the night and crafting shots: clear the
  // tufts right beside the player so nothing nearer claims the prompt line.
  if (name !== 'day') {
    state.world.tufts = state.world.tufts.filter((t) => Math.hypot(t.x - p.x, t.y - p.y) > 170);
  }
  state.logEntries = state.log.map((text, i) => ({ text, at: 12 - (state.log.length - i) * 0.5 }));
  return state;
}
