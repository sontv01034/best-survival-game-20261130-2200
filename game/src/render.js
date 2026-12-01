// render.js — everything the player sees: the hollow, its creatures, the
// firelight and the night, and a HUD drawn in the same painted style.
import { WORLD_W, WORLD_H, inPond } from './world.js';
import { lightAt, phaseAt, dialAngle } from './daynight.js';
import { ITEMS, RECIPES, canAfford, costText, recipeBlocked } from './crafting.js';
import { GATHER_RANGE } from './player.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW_W;
lightCanvas.height = VIEW_H;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawGame(ctx, state) {
  const cam = state.camera;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, state);
  drawPond(ctx, state);
  drawStructures(ctx, state);
  drawNodes(ctx, state);
  drawWolves(ctx, state);
  drawPlayer(ctx, state);
  drawParticles(ctx, state);
  ctx.restore();
  drawLighting(ctx, state);
  drawRain(ctx, state);
  drawHud(ctx, state);
  drawLog(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.mode === 'over') drawGameOver(ctx, state);
}

function drawGround(ctx, state) {
  const cam = state.camera;
  const light = lightAt(state.dayTime);
  const base = shade('#5d7d43', light);
  ctx.fillStyle = base;
  ctx.fillRect(cam.x - 20, cam.y - 20, VIEW_W + 40, VIEW_H + 40);
  // Mottled grass patches, seeded by position so they never shimmer.
  const x0 = Math.max(0, Math.floor((cam.x - 60) / 130));
  const x1 = Math.min(Math.ceil(WORLD_W / 130), Math.floor((cam.x + VIEW_W + 60) / 130));
  const y0 = Math.max(0, Math.floor((cam.y - 60) / 130));
  const y1 = Math.min(Math.ceil(WORLD_H / 130), Math.floor((cam.y + VIEW_H + 60) / 130));
  for (let gx = x0; gx <= x1; gx++) {
    for (let gy = y0; gy <= y1; gy++) {
      const n = hash2(gx, gy);
      if (n < 0.55) continue;
      ctx.fillStyle = shade(n < 0.75 ? '#54703c' : '#68884a', light);
      ellipse(ctx, gx * 130 + 65, gy * 130 + 65, 46 + n * 30, 30 + n * 22);
    }
  }
  // Flowers and grass tufts.
  for (const f of state.world.flowers) {
    if (!onScreen(state, f.x, f.y, 40)) continue;
    const sway = Math.sin(state.time * 1.4 + f.sway) * 3;
    ctx.strokeStyle = shade('#3f6132', light);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + sway, f.y - 10); ctx.stroke();
    ctx.fillStyle = shade(f.color, light);
    ellipse(ctx, f.x + sway, f.y - 12, 4, 4);
  }
  for (const t of state.world.tufts) {
    if (t.hp <= 0 || !onScreen(state, t.x, t.y, 40)) continue;
    const sway = Math.sin(state.time * 1.6 + t.sway) * 4;
    ctx.strokeStyle = shade('#c9b458', light);
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(t.x + i * 5, t.y); ctx.lineTo(t.x + i * 6 + sway, t.y - 16 - Math.abs(i) * 3); ctx.stroke();
    }
  }
  // Stumps of felled trees.
  for (const s of state.world.stumps) {
    if (!onScreen(state, s.x, s.y, 40)) continue;
    ctx.fillStyle = shade('#8a6238', light);
    ellipse(ctx, s.x, s.y, 16, 10);
    ctx.fillStyle = shade('#c9a06a', light);
    ellipse(ctx, s.x, s.y - 2, 12, 7);
  }
  // World edge: a dark treeline hems the hollow in.
  ctx.fillStyle = shade('#2c4423', light);
  ctx.fillRect(cam.x - 20, cam.y - 20, WORLD_W + 40, 26);
  ctx.fillRect(cam.x - 20, cam.y + WORLD_H - 6, WORLD_W + 40, 26);
  ctx.fillRect(cam.x - 20, cam.y - 20, 26, WORLD_H + 40);
  ctx.fillRect(cam.x + WORLD_W - 6, cam.y - 20, 26, WORLD_H + 40);
}

function drawPond(ctx, state) {
  const pond = state.world.pond;
  if (!onScreen(state, pond.x, pond.y, 280)) return;
  const light = lightAt(state.dayTime);
  ctx.fillStyle = shade('#3d6f8e', light);
  ellipse(ctx, pond.x, pond.y, pond.rx, pond.ry);
  ctx.fillStyle = shade('#4f86a8', light);
  ellipse(ctx, pond.x - 20, pond.y - 12, pond.rx * 0.8, pond.ry * 0.68);
  ctx.strokeStyle = shade('#7fb3cc', light);
  ctx.lineWidth = 2;
  const wob = Math.sin(state.time * 1.1) * 6;
  ctx.beginPath(); ctx.ellipse(pond.x + wob, pond.y, pond.rx * 0.55, pond.ry * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = shade('#c9a06a', light);
  ellipse(ctx, pond.x + pond.rx * 0.55, pond.y + pond.ry * 0.5, 18, 10);
}

function drawStructures(ctx, state) {
  const light = lightAt(state.dayTime);
  for (const s of state.structures) {
    if (!onScreen(state, s.x, s.y, 120)) continue;
    if (s.type === 'shelter') {
      ctx.fillStyle = shade('#7a5230', light);
      ctx.beginPath(); ctx.moveTo(s.x - 52, s.y + 18); ctx.lineTo(s.x, s.y - 46); ctx.lineTo(s.x + 52, s.y + 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade('#5d3d22', light);
      ctx.beginPath(); ctx.moveTo(s.x - 52, s.y + 18); ctx.lineTo(s.x, s.y - 46); ctx.lineTo(s.x + 18, s.y + 18); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade('#4a2f1a', light); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(s.x - 52, s.y + 18); ctx.lineTo(s.x, s.y - 46); ctx.lineTo(s.x + 52, s.y + 18); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = shade('#2c1f14', light);
      ctx.beginPath(); ctx.moveTo(s.x - 18, s.y + 18); ctx.lineTo(s.x, s.y - 14); ctx.lineTo(s.x + 18, s.y + 18); ctx.closePath(); ctx.fill();
    }
    if (s.type === 'campfire') {
      const flick = Math.sin(state.time * 9 + s.x) * 3 + Math.sin(state.time * 13) * 2;
      ctx.fillStyle = shade('#6e6a66', light);
      ellipse(ctx, s.x, s.y + 8, 26, 12);
      ctx.fillStyle = shade('#8d8880', light);
      ellipse(ctx, s.x - 12, s.y + 4, 10, 6);
      ellipse(ctx, s.x + 12, s.y + 4, 10, 6);
      if (s.fuel > 0) {
        ctx.fillStyle = '#ff9d2e';
        ctx.beginPath(); ctx.moveTo(s.x - 14, s.y + 6); ctx.quadraticCurveTo(s.x - 16, s.y - 22 - flick, s.x, s.y - 34 - flick); ctx.quadraticCurveTo(s.x + 16, s.y - 22 - flick, s.x + 14, s.y + 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath(); ctx.moveTo(s.x - 8, s.y + 6); ctx.quadraticCurveTo(s.x - 9, s.y - 12 - flick, s.x, s.y - 20 - flick); ctx.quadraticCurveTo(s.x + 9, s.y - 12 - flick, s.x + 8, s.y + 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff3c4';
        ellipse(ctx, s.x, s.y + 2, 5, 4);
      } else {
        ctx.fillStyle = shade('#3a3a3a', light);
        ellipse(ctx, s.x, s.y + 2, 12, 5);
      }
    }
  }
}

function drawNodes(ctx, state) {
  const light = lightAt(state.dayTime);
  const near = state.nearest;
  for (const tree of state.world.trees) {
    if (tree.hp <= 0 || !onScreen(state, tree.x, tree.y, 90)) continue;
    const sway = Math.sin(state.time * 0.9 + tree.sway) * 3;
    const size = tree.size;
    ctx.fillStyle = shade('#6b4a26', light);
    ctx.fillRect(tree.x - 5 * size, tree.y - 6, 10 * size, 22);
    if (tree.kind === 'pine') {
      ctx.fillStyle = shade('#2e5d33', light);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(tree.x - (34 - i * 8) * size + sway * (i + 1) * 0.3, tree.y - (6 + i * 20) * size);
        ctx.lineTo(tree.x + sway * (i + 1) * 0.3, tree.y - (44 + i * 20) * size);
        ctx.lineTo(tree.x + (34 - i * 8) * size + sway * (i + 1) * 0.3, tree.y - (6 + i * 20) * size);
        ctx.closePath(); ctx.fill();
      }
    } else {
      ctx.fillStyle = shade('#4a7a35', light);
      ellipse(ctx, tree.x + sway, tree.y - 44 * size, 34 * size, 30 * size);
      ctx.fillStyle = shade('#5d8f42', light);
      ellipse(ctx, tree.x - 16 * size + sway, tree.y - 30 * size, 20 * size, 16 * size);
      ellipse(ctx, tree.x + 18 * size + sway, tree.y - 32 * size, 18 * size, 15 * size);
    }
    if (near && near.node === tree) drawNodeRing(ctx, tree.x, tree.y, '#ffd23e');
  }
  for (const rock of state.world.rocks) {
    if (rock.hp <= 0 || !onScreen(state, rock.x, rock.y, 60)) continue;
    ctx.fillStyle = shade('#7d838c', light);
    ctx.beginPath(); ctx.moveTo(rock.x - 22 * rock.size, rock.y + 8); ctx.lineTo(rock.x - 12 * rock.size, rock.y - 16 * rock.size); ctx.lineTo(rock.x + 10 * rock.size, rock.y - 18 * rock.size); ctx.lineTo(rock.x + 24 * rock.size, rock.y + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade('#9aa0a8', light);
    ctx.beginPath(); ctx.moveTo(rock.x - 12 * rock.size, rock.y - 16 * rock.size); ctx.lineTo(rock.x + 10 * rock.size, rock.y - 18 * rock.size); ctx.lineTo(rock.x + 4 * rock.size, rock.y - 2); ctx.closePath(); ctx.fill();
    if (near && near.node === rock) drawNodeRing(ctx, rock.x, rock.y, '#ffd23e');
  }
  for (const bush of state.world.bushes) {
    if (bush.hp <= 0 || !onScreen(state, bush.x, bush.y, 60)) continue;
    ctx.fillStyle = shade('#3c6b2f', light);
    ellipse(ctx, bush.x, bush.y - 8, 26, 20);
    ctx.fillStyle = shade('#4d8340', light);
    ellipse(ctx, bush.x - 8, bush.y - 14, 14, 11);
    if (bush.berries > 0) {
      ctx.fillStyle = shade('#d94f6a', light);
      for (let i = 0; i < Math.min(5, bush.berries); i++) {
        const a = (i / 5) * Math.PI * 2;
        ellipse(ctx, bush.x + Math.cos(a) * 14, bush.y - 10 + Math.sin(a) * 8, 3.5, 3.5);
      }
    }
    if (near && near.node === bush) drawNodeRing(ctx, bush.x, bush.y, '#ffd23e');
  }
}

function drawNodeRing(ctx, x, y, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.ellipse(x, y + 4, 34, 18, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}

function drawWolves(ctx, state) {
  const light = lightAt(state.dayTime);
  for (const wolf of state.wolves) {
    if (!onScreen(state, wolf.x, wolf.y, 80)) continue;
    const run = Math.sin(state.time * 10 + wolf.phase) * 4;
    const dir = state.player.x >= wolf.x ? 1 : -1;
    const body = shade('#6d7286', light);
    const dark = shade('#54586b', light);
    // Tail, body, head, ears, legs.
    ctx.strokeStyle = dark; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(wolf.x - dir * 22, wolf.y - 4); ctx.lineTo(wolf.x - dir * 34, wolf.y - 12 + run * 0.4); ctx.stroke();
    ctx.fillStyle = body;
    ellipse(ctx, wolf.x, wolf.y - 8, 26, 13);
    ctx.fillStyle = dark;
    ellipse(ctx, wolf.x + dir * 20, wolf.y - 14, 13, 10);
    ctx.beginPath(); ctx.moveTo(wolf.x + dir * 14, wolf.y - 22); ctx.lineTo(wolf.x + dir * 18, wolf.y - 32); ctx.lineTo(wolf.x + dir * 23, wolf.y - 22); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(wolf.x + dir * 24, wolf.y - 20); ctx.lineTo(wolf.x + dir * 30, wolf.y - 30); ctx.lineTo(wolf.x + dir * 33, wolf.y - 20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(wolf.x + dir * 28, wolf.y - 14); ctx.lineTo(wolf.x + dir * 40, wolf.y - 8); ctx.lineTo(wolf.x + dir * 28, wolf.y - 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i += 2) {
      ctx.beginPath(); ctx.moveTo(wolf.x - 12 + i * 10, wolf.y + 2); ctx.lineTo(wolf.x - 12 + i * 10 + run * 0.3, wolf.y + 12); ctx.stroke();
    }
    // Eyes: amber, and they glow after dark.
    const night = light < 0.5;
    ctx.fillStyle = night ? '#ffb62e' : '#3a2c14';
    ellipse(ctx, wolf.x + dir * 26, wolf.y - 17, 2.6, night ? 3.4 : 2.2);
    if (wolf.hp < 3) {
      ctx.fillStyle = '#c0392b';
      ctx.fillRect(wolf.x - 16, wolf.y - 40, 32 * (wolf.hp / 3), 4);
    }
    if (wolf.state === 'stalk' || wolf.state === 'chase') {
      ctx.fillStyle = 'rgba(255,220,120,0.9)';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(wolf.state === 'chase' ? '!' : '…', wolf.x, wolf.y - 44);
    }
  }
}

function drawPlayer(ctx, state) {
  const p = state.player;
  const light = lightAt(state.dayTime);
  const bob = Math.sin(p.steps) * 2;
  const blink = p.hurt > 0 && Math.floor(state.time * 14) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ellipse(ctx, p.x, p.y + 14, 18, 7);
  // Cloak body.
  ctx.fillStyle = shade('#b5542e', light);
  ctx.beginPath(); ctx.moveTo(p.x - 13, p.y + 14); ctx.quadraticCurveTo(p.x - 15, p.y - 10, p.x, p.y - 14); ctx.quadraticCurveTo(p.x + 15, p.y - 10, p.x + 13, p.y + 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade('#8f3f20', light);
  ctx.beginPath(); ctx.moveTo(p.x, p.y - 14); ctx.quadraticCurveTo(p.x + 15, p.y - 10, p.x + 13, p.y + 14); ctx.lineTo(p.x, p.y + 14); ctx.closePath(); ctx.fill();
  // Hooded head.
  ctx.fillStyle = shade('#d9a06b', light);
  ellipse(ctx, p.x, p.y - 20 + bob * 0.3, 10, 10);
  ctx.fillStyle = shade('#b5542e', light);
  ctx.beginPath(); ctx.moveTo(p.x - 11, p.y - 18); ctx.quadraticCurveTo(p.x, p.y - 38, p.x + 11, p.y - 18); ctx.quadraticCurveTo(p.x, p.y - 26, p.x - 11, p.y - 18); ctx.closePath(); ctx.fill();
  // Lantern glow at the belt.
  ctx.fillStyle = '#ffd23e';
  ellipse(ctx, p.x + p.facing * 12, p.y + 2, 4, 5);
  // Axe, raised while swinging.
  const swing = p.swing > 0 ? (0.28 - p.swing) / 0.28 : 0;
  const armAngle = p.swing > 0 ? -1.9 + swing * 2.6 : -0.5;
  const ax = p.x + Math.cos(p.swingAngle) * 4;
  const ay = p.y - 6;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(p.swing > 0 ? p.swingAngle + armAngle * 0.4 : p.swingAngle);
  ctx.strokeStyle = shade('#6b4a26', light); ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(22, 0); ctx.stroke();
  ctx.fillStyle = shade('#c8ccd4', light);
  ctx.beginPath(); ctx.moveTo(20, -7); ctx.lineTo(32, 0); ctx.lineTo(20, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
  if (p.torchLit) {
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath(); ctx.moveTo(p.x - p.facing * 14, p.y - 8); ctx.quadraticCurveTo(p.x - p.facing * 18, p.y - 26, p.x - p.facing * 12, p.y - 30); ctx.quadraticCurveTo(p.x - p.facing * 8, p.y - 24, p.x - p.facing * 10, p.y - 8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, state) {
  const light = lightAt(state.dayTime);
  for (const pt of state.particles) {
    if (!onScreen(state, pt.x, pt.y, 20)) continue;
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    if (pt.kind === 'ember') {
      ellipse(ctx, pt.x, pt.y, pt.size, pt.size * 1.4);
    } else if (pt.kind === 'firefly') {
      ctx.fillStyle = '#d8f79a';
      ellipse(ctx, pt.x, pt.y, 2.5, 2.5);
    } else if (pt.kind === 'leaf') {
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size * 0.6);
    } else {
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawLighting(ctx, state) {
  const light = lightAt(state.dayTime);
  if (light >= 0.98 && state.rain.intensity < 0.05) return;
  const lctx = lightCanvas.getContext('2d');
  const darkness = Math.round((1 - light) * 235 + state.rain.intensity * 12);
  lctx.clearRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(8, 12, 34, ${Math.min(0.94, darkness / 255)})`;
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const cam = state.camera;
  const hole = (wx, wy, r, strength) => {
    const g = lctx.createRadialGradient(wx - cam.x, wy - cam.y, r * 0.15, wx - cam.x, wy - cam.y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath(); lctx.arc(wx - cam.x, wy - cam.y, r, 0, Math.PI * 2); lctx.fill();
  };
  hole(state.player.x, state.player.y, state.player.torchLit ? 240 : 170, 0.85);
  for (const s of state.structures) {
    if (s.type === 'campfire' && s.fuel > 0) hole(s.x, s.y, 300 + Math.sin(state.time * 7) * 14, 0.95);
  }
  ctx.drawImage(lightCanvas, 0, 0);
}

function drawRain(ctx, state) {
  if (state.rain.intensity < 0.05) return;
  ctx.strokeStyle = `rgba(174, 194, 224, ${0.35 * state.rain.intensity})`;
  ctx.lineWidth = 1.5;
  const n = Math.floor(70 * state.rain.intensity);
  for (let i = 0; i < n; i++) {
    const x = ((i * 173 + state.time * 260) % (VIEW_W + 60)) - 30;
    const y = ((i * 97 + state.time * 520) % (VIEW_H + 60)) - 30;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 8, y + 22); ctx.stroke();
  }
}

function bar(ctx, x, y, w, h, frac, fill, bg) {
  ctx.fillStyle = bg;
  rr(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0.02) { rr(ctx, x + 2, y + 2, Math.max(6, (w - 4) * frac), h - 4, (h - 4) / 2); ctx.fill(); }
  ctx.strokeStyle = 'rgba(20,16,10,0.85)'; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, h / 2); ctx.stroke();
}

function drawHud(ctx, state) {
  const p = state.player;
  const phase = phaseAt(state.dayTime);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Top-left panel: health and hunger.
  ctx.fillStyle = 'rgba(16, 20, 14, 0.72)';
  rr(ctx, 14, 12, 300, 74, 12); ctx.fill();
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = '#f4ead2';
  ctx.fillText('❤  Health', 26, 36);
  bar(ctx, 104, 24, 188, 16, p.hp / p.maxHp, p.hp < 30 ? '#e0483e' : '#7ec850', 'rgba(0,0,0,0.55)');
  ctx.fillText('🍗  Hunger', 26, 64);
  bar(ctx, 104, 52, 188, 16, p.hunger / p.maxHunger, p.hunger < 30 ? '#e08a3e' : '#e8b64c', 'rgba(0,0,0,0.55)');
  // Top-center: day, phase and the sun/moon dial.
  ctx.fillStyle = 'rgba(16, 20, 14, 0.72)';
  rr(ctx, VIEW_W / 2 - 130, 12, 260, 56, 12); ctx.fill();
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${state.day} — ${phase.name}`, VIEW_W / 2, 34);
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(VIEW_W / 2, 56, 9, Math.PI, 0); ctx.stroke();
  const a = Math.PI - dialAngle(state.dayTime);
  const ox = Math.cos(a) * 9;
  const oy = -Math.sin(a) * 9;
  ctx.fillStyle = phase.name === 'Night' ? '#dfe6ff' : '#ffd23e';
  ctx.beginPath(); ctx.arc(VIEW_W / 2 + ox, 56 + oy, 5, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'left';
  // Top-right: score.
  ctx.fillStyle = 'rgba(16, 20, 14, 0.72)';
  rr(ctx, VIEW_W - 214, 12, 200, 74, 12); ctx.fill();
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = '#f4ead2';
  ctx.fillText(`Gathered: ${state.score.gathered}`, VIEW_W - 200, 36);
  ctx.fillText(`Wolves driven off: ${state.score.wolvesDriven}`, VIEW_W - 200, 64);
  if (state.rain.intensity > 0.4) {
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillStyle = '#aec2e0';
    ctx.fillText('🌧  Rain — hunger drains faster', VIEW_W - 200, 86);
  }
  // Bottom-left: inventory.
  const items = Object.keys(ITEMS);
  const slot = 52;
  const ix = 14;
  const iy = VIEW_H - 66;
  ctx.fillStyle = 'rgba(16, 20, 14, 0.72)';
  rr(ctx, ix - 6, iy - 6, items.length * slot + 12, 64, 12); ctx.fill();
  items.forEach((key, i) => {
    const x = ix + i * slot;
    ctx.fillStyle = 'rgba(244, 234, 210, 0.12)';
    rr(ctx, x, iy, 46, 52, 8); ctx.fill();
    ctx.font = '20px serif';
    ctx.textAlign = 'center';
    ctx.fillText(ITEMS[key].icon, x + 23, iy + 26);
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillStyle = '#f4ead2';
    ctx.fillText(String(p.inventory[key] ?? 0), x + 23, iy + 46);
    ctx.textAlign = 'left';
  });
  // Bottom-right: crafting panel.
  const cw = 300;
  const ch = state.craftOpen ? 34 + RECIPES.length * 34 : 34;
  const cx = VIEW_W - cw - 14;
  const cy = VIEW_H - ch - 14;
  ctx.fillStyle = 'rgba(16, 20, 14, 0.78)';
  rr(ctx, cx, cy, cw, ch, 12); ctx.fill();
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('🔨  Craft  [C]', cx + 14, cy + 22);
  if (state.craftOpen) {
    RECIPES.forEach((recipe, i) => {
      const y = cy + 40 + i * 34;
      const nearFire = state.structures.some((s) => s.type === 'campfire' && s.fuel > 0 && Math.hypot(s.x - p.x, s.y - p.y) < 220);
      const blocked = recipeBlocked(recipe, nearFire);
      const afford = canAfford(p.inventory, recipe.cost);
      ctx.fillStyle = afford && !blocked ? 'rgba(255, 233, 168, 0.16)' : 'rgba(244, 234, 210, 0.05)';
      rr(ctx, cx + 8, y - 18, cw - 16, 30, 7); ctx.fill();
      ctx.font = '14px Georgia, serif';
      ctx.fillStyle = afford && !blocked ? '#f4ead2' : '#9a917e';
      ctx.fillText(`${recipe.key}  ${recipe.icon} ${recipe.name}`, cx + 16, y + 3);
      ctx.textAlign = 'right';
      ctx.fillText(costText(recipe.cost), cx + cw - 14, y + 3);
      ctx.textAlign = 'left';
      if (blocked) {
        ctx.fillStyle = '#e08a3e';
        ctx.font = '12px Georgia, serif';
        ctx.fillText('needs a lit campfire', cx + 16, y + 18);
      }
    });
  }
  // Controls hint.
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = 'rgba(244, 234, 210, 0.75)';
  ctx.textAlign = 'center';
  ctx.fillText('WASD move · Click axe · E gather · Q eat berries · F feed fire · T torch · C craft · M mute', VIEW_W / 2, VIEW_H - 10);
  ctx.textAlign = 'left';
  // Nearest-node prompt.
  if (state.nearest && state.mode === 'playing') {
    const label = { tree: 'Chop the tree  [E / click]', rock: 'Mine the stone  [E / click]', bush: 'Pick the berries  [E / click]', tuft: 'Gather the fiber  [E / click]' }[state.nearest.kind];
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.fillText(label, VIEW_W / 2, VIEW_H - 84);
    ctx.textAlign = 'left';
  }
}

function drawLog(ctx, state) {
  const now = state.time;
  const lines = state.logEntries.filter((e) => now - e.at < 6).slice(-3);
  ctx.font = 'italic 14px Georgia, serif';
  ctx.textAlign = 'center';
  lines.forEach((entry, i) => {
    const alpha = Math.min(1, (6 - (now - entry.at)) / 1.5);
    ctx.fillStyle = `rgba(244, 234, 210, ${0.9 * alpha})`;
    ctx.fillText(entry.text, VIEW_W / 2, VIEW_H - 108 - (lines.length - 1 - i) * 20);
  });
  ctx.textAlign = 'left';
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText('EMBERFALL HOLLOW', VIEW_W / 2, 210);
  ctx.fillStyle = '#f4ead2';
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText('A lantern-keeper. A hollow that hungers. One night at a time.', VIEW_W / 2, 252);
  ctx.font = '17px Georgia, serif';
  const lines = [
    'Gather wood, stone, fiber and berries while the sun is up.',
    'Build a campfire before dark — the grey wolves fear its light.',
    'Eat when hunger gnaws. Mend by the fire. Survive the night.',
    '',
    'WASD move · Click to swing the axe · E gather · Q eat · F feed the fire',
    'T torch · C craft · M mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 320 + i * 30));
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 24px Georgia, serif';
  const pulse = 0.7 + Math.sin(state.time * 3) * 0.3;
  ctx.globalAlpha = pulse;
  ctx.fillText('Click or press Enter to begin', VIEW_W / 2, 560);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(10, 6, 8, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a70';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('THE HOLLOW CLAIMS ANOTHER LANTERN', VIEW_W / 2, 300);
  ctx.fillStyle = '#f4ead2';
  ctx.font = '21px Georgia, serif';
  ctx.fillText(`You survived ${state.day - 1} ${state.day - 1 === 1 ? 'night' : 'nights'} · gathered ${state.score.gathered} · drove off ${state.score.wolvesDriven} ${state.score.wolvesDriven === 1 ? 'wolf' : 'wolves'}`, VIEW_W / 2, 360);
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText('The embers are still warm. The hollow will wait for you.', VIEW_W / 2, 400);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('Press R to try again', VIEW_W / 2, 470);
  ctx.textAlign = 'left';
}

function onScreen(state, x, y, margin) {
  const cam = state.camera;
  return x > cam.x - margin && x < cam.x + VIEW_W + margin && y > cam.y - margin && y < cam.y + VIEW_H + margin;
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return (((h ^ (h >> 16)) >>> 0) % 1000) / 1000;
}

/** Mix a hex colour toward dusk by `light` (0 = deep night, 1 = full colour).
 * The floor keeps the world readable at night; the lighting overlay adds the dark. */
export function shade(hex, light) {
  const f = 0.45 + 0.55 * light;
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f + 12 * (1 - f));
  const g = Math.round(((n >> 8) & 255) * f + 14 * (1 - f));
  const b = Math.round((n & 255) * f + 24 * (1 - f));
  return `rgb(${r},${g},${b})`;
}
