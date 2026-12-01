// main.js — Emberfall Hollow: bootstrap, the frame loop, and the rules that
// tie the modules together (clock, camera, fire fuel, ambient life).
import { bindInput, keys, mouse, keyHeld, keyPressed, mouseClicked } from './input.js';
import { unlockAudio, toggleMute, sfx } from './audio.js';
import { generateWorld, nearestNode, regrowBushes, WORLD_W, WORLD_H } from './world.js';
import { DAY_LENGTH, isNight, lightAt, updateRain, newRain, phaseAt } from './daynight.js';
import { RECIPES } from './crafting.js';
import { newPlayer, movePlayer, swingAxe, eatBerries, feedFire, craftRecipe, updateVitals, GATHER_RANGE } from './player.js';
import { updateWolves } from './wolves.js';
import { drawGame, VIEW_W, VIEW_H } from './render.js';
import { stateForShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function resize() {
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
}
resize();

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

function newGame(seed) {
  const world = generateWorld(seed ?? Math.floor(Math.random() * 1e9));
  return {
    mode: 'title',
    time: 0,
    day: 1,
    dayTime: 0.12,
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
    lastPhase: 'Day',
  };
}

let state = shotName ? stateForShot(shotName) : newGame(20261130);

bindInput(canvas, unlockAudio);

function log(text) {
  state.log.push(text);
  state.logEntries.push({ text, at: state.time });
  if (state.logEntries.length > 8) state.logEntries.shift();
}

function updateCamera(dt) {
  const p = state.player;
  const tx = Math.max(0, Math.min(WORLD_W - VIEW_W, p.x - VIEW_W / 2));
  const ty = Math.max(0, Math.min(WORLD_H - VIEW_H, p.y - VIEW_H / 2));
  state.camera.x += (tx - state.camera.x) * Math.min(1, dt * 5);
  state.camera.y += (ty - state.camera.y) * Math.min(1, dt * 5);
}

function updateAmbient(state, dt) {
  const light = lightAt(state.dayTime);
  // Fireflies after dark, drifting leaves by day, embers over lit fires.
  if (light < 0.4 && Math.random() < dt * 6) {
    state.particles.push({
      x: state.camera.x + Math.random() * VIEW_W, y: state.camera.y + Math.random() * VIEW_H,
      vx: (Math.random() - 0.5) * 24, vy: (Math.random() - 0.5) * 18,
      life: 1.6, maxLife: 1.6, color: '#d8f79a', size: 2.5, kind: 'firefly',
    });
  }
  if (light > 0.7 && Math.random() < dt * 2) {
    state.particles.push({
      x: state.camera.x + Math.random() * VIEW_W, y: state.camera.y - 10,
      vx: -14 - Math.random() * 20, vy: 26 + Math.random() * 20,
      life: 4, maxLife: 4, color: '#7a9a4d', size: 4, kind: 'leaf',
    });
  }
  for (const s of state.structures) {
    if (s.type === 'campfire' && s.fuel > 0 && Math.random() < dt * 22) {
      state.particles.push({
        x: s.x + (Math.random() - 0.5) * 22, y: s.y - 6,
        vx: (Math.random() - 0.5) * 12, vy: -46 - Math.random() * 40,
        life: 0.7, maxLife: 0.7, color: Math.random() < 0.5 ? '#ff9d2e' : '#ffd23e', size: 2 + Math.random() * 2, kind: 'ember',
      });
    }
  }
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

function update(dt) {
  state.time += dt;
  if (state.mode === 'title') {
    // The hollow idles behind the title: a slow pan over the clearing.
    state.camera.x = (Math.sin(state.time * 0.05) * 0.5 + 0.5) * (WORLD_W - VIEW_W);
    state.camera.y = (Math.cos(state.time * 0.04) * 0.5 + 0.5) * (WORLD_H - VIEW_H);
    updateAmbient(state, dt);
    if (keyPressed('enter') || mouseClicked()) {
      state.mode = 'playing';
      log('Day 1. The hollow is quiet — gather while the sun is up.');
      sfx.dawn();
    }
    return;
  }
  if (state.mode === 'over') {
    if (keyPressed('r')) {
      const seed = Math.floor(Math.random() * 1e9);
      const keepScore = state.score;
      state = newGame(seed);
      state.mode = 'playing';
      state.score = keepScore;
      log('A new dawn, a new lantern. The hollow waits.');
    }
    return;
  }

  // The clock: a full day, then the next, and the night's wolves with it.
  const prevPhase = phaseAt(state.dayTime).name;
  state.dayTime += dt / DAY_LENGTH;
  if (state.dayTime >= 1) {
    state.dayTime -= 1;
    state.day += 1;
    log(`Day ${state.day} dawns. You survived the night.`);
    sfx.dawn();
  }
  const phase = phaseAt(state.dayTime).name;
  if (phase !== prevPhase) {
    if (phase === 'Dusk') log('Dusk. The light thins — finish building, and eat.');
    if (phase === 'Night') { log('Night. Something moves beyond the firelight…'); sfx.howl(); }
  }

  state.rain = updateRain(state.rain, dt, Math.random);
  regrowBushes(state.world, dt);

  // Campfires burn down; a dead fire is just cold stones.
  for (const s of state.structures) {
    if (s.type === 'campfire' && s.fuel > 0) {
      s.fuel -= dt;
      if (s.fuel <= 0) log('The campfire gutters out. Feed it wood, or the dark comes closer.');
    }
  }

  // Mouse position in world coordinates, for the axe swing.
  state.mouseWorldX = state.camera.x + mouse.x;
  state.mouseWorldY = state.camera.y + mouse.y;

  movePlayer(state.player, state.world, { keyHeld }, dt);
  state.nearest = nearestNode(state.world, state.player.x, state.player.y, GATHER_RANGE + 30);
  // Modules push straight to state.log; mirror new lines into the HUD entries.
  while (state.logEntries.length < state.log.length) {
    state.logEntries.push({ text: state.log[state.logEntries.length], at: state.time });
  }
  updateWolves(state, dt);
  updateVitals(state, dt);
  updateAmbient(state, dt);
  updateCamera(dt);

  // Actions.
  if (mouseClicked()) {
    if (state.craftOpen && handleCraftClick()) { /* crafted by click */ }
    else swingAxe(state);
  }
  if (keyPressed('e') && state.nearest) {
    state.mouseWorldX = state.nearest.node.x;
    state.mouseWorldY = state.nearest.node.y;
    swingAxe(state);
  }
  if (keyPressed('q')) eatBerries(state);
  if (keyPressed('f')) feedFire(state);
  if (keyPressed('t')) {
    state.player.torchLit = !state.player.torchLit;
    log(state.player.torchLit ? 'Torch raised. The dark steps back a pace.' : 'Torch lowered.');
  }
  if (keyPressed('c')) state.craftOpen = !state.craftOpen;
  if (keyPressed('m')) {
    const muted = toggleMute();
    log(muted ? 'Sound off.' : 'Sound on.');
  }
  for (const recipe of RECIPES) {
    if (keyPressed(recipe.key)) craftRecipe(state, recipe);
  }
  if (keyPressed('escape')) state.craftOpen = false;
  statusEl.textContent = `Day ${state.day}, ${phase}. Health ${Math.round(state.player.hp)}, hunger ${Math.round(state.player.hunger)}.`;
}

/** Clicking a recipe row in the crafting panel builds it. */
function handleCraftClick() {
  if (!state.craftOpen) return false;
  const cw = 300;
  const cx = VIEW_W - cw - 14;
  const ch = 34 + RECIPES.length * 34;
  const cy = VIEW_H - ch - 14;
  if (mouse.x < cx || mouse.x > cx + cw || mouse.y < cy + 34 || mouse.y > cy + ch) return false;
  const index = Math.floor((mouse.y - (cy + 40)) / 34);
  if (index < 0 || index >= RECIPES.length) return false;
  craftRecipe(state, RECIPES[index]);
  return true;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
