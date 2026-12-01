// Tidehollow — rendering: one consistent drawn-canvas palette for the
// world, the creatures and the HUD. One job: draw the whole game state.

import { RECIPES } from './craft.js';
import { touchLayout } from './input.js';

const SAND = '#e6cf9e', GRASS = '#69a84f', GRASS_DARK = '#578f3f';
const WATER = '#3d7ea6', WATER_DEEP = '#2c5f80';

const STARS = (() => {
  let a = 987654321;
  const r = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: 70 }, () => ({ x: r() * 960, y: r() * 420, r: 0.6 + r() * 1.4, a: 0.25 + r() * 0.55 }));
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawGame(ctx, game) {
  const W = 960, H = 600;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (game.state === 'title') { drawTitle(ctx, game); ctx.restore(); return; }
  const cam = game.camera;
  const shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  const shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  ctx.translate(-cam.x + shakeX, -cam.y + shakeY);
  drawSeaAndIsland(ctx, game);
  drawPond(ctx, game);
  drawStructures(ctx, game);
  drawNodes(ctx, game);
  drawWolves(ctx, game);
  drawPlayer(ctx, game);
  drawParticles(ctx, game);
  drawFloaters(ctx, game);
  drawWeather(ctx, game);
  ctx.restore();
  drawNightOverlay(ctx, game);
  drawHud(ctx, game);
  drawWolfWarnings(ctx, game);
  drawTouchControls(ctx, game);
  drawMessages(ctx, game);
  if (game.state === 'won' || game.state === 'lost') drawEndScreen(ctx, game);
  if (game.state === 'playing' && game.showHelp) drawHelpCard(ctx, game);
}

function drawSeaAndIsland(ctx, game) {
  const w = game.world;
  // Sea.
  ctx.fillStyle = WATER_DEEP; ctx.fillRect(-400, -400, w.width + 800, w.height + 800);
  ctx.fillStyle = WATER;
  ctx.beginPath(); ctx.ellipse(w.width / 2, w.height / 2, w.width / 2 + 60, w.height / 2 + 60, 0, 0, Math.PI * 2); ctx.fill();
  // Sand beach, then grass interior.
  ctx.fillStyle = SAND;
  ctx.beginPath(); ctx.ellipse(w.width / 2, w.height / 2, w.width / 2, w.height / 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = GRASS;
  ctx.beginPath(); ctx.ellipse(w.width / 2, w.height / 2, w.width / 2 - 130, w.height / 2 - 130, 0, 0, Math.PI * 2); ctx.fill();
  // Grass tufts and flowers for texture.
  ctx.fillStyle = GRASS_DARK;
  for (const f of w.flowers) {
    ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = f.hue < 0.5 ? '#e8a2b4' : '#f6e27a';
    ctx.beginPath(); ctx.arc(f.x + 4, f.y - 3, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = GRASS_DARK;
  }
  // Soft clouds drifting over the island — they darken with the night
  // so they never read as a glowing fog after dark.
  ctx.fillStyle = `rgba(255,255,255,${(0.55 * (1 - game.darkness * 0.85)).toFixed(2)})`;
  for (const c of w.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, c.size, c.size * 0.38, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + c.size * 0.5, c.y + 6, c.size * 0.6, c.size * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPond(ctx, game) {
  const p = game.world.pond;
  ctx.fillStyle = '#2f6f96';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.78, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a9bc2';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r - 16, p.r * 0.78 - 12, 0, 0, Math.PI * 2); ctx.fill();
  // Little fish ripples.
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
  const t = game.elapsed;
  for (let i = 0; i < 3; i++) {
    const a = t * 0.7 + i * 2.1;
    ctx.beginPath(); ctx.ellipse(p.x + Math.cos(a) * 55, p.y + Math.sin(a * 1.3) * 38, 12 + (i * 4), 5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#123a52'; ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('🐟 fishing pond — hold E at the edge', p.x, p.y + p.r * 0.78 + 18);
}

function drawNodes(ctx, game) {
  const w = game.world;
  for (const t of w.trees) {
    if (t.amount <= 0) continue;
    const sway = Math.sin(game.elapsed * 1.2 + t.sway) * 3;
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + sway, t.y - 34); ctx.stroke();
    ctx.fillStyle = t.kind === 'palm' ? '#3f9142' : '#2e7d32';
    ctx.beginPath(); ctx.arc(t.x + sway, t.y - 44, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#57ab5a';
    ctx.beginPath(); ctx.arc(t.x + sway - 10, t.y - 36, 12, 0, Math.PI * 2); ctx.fill();
    drawAmountDots(ctx, t.x, t.y + 12, t.amount, '#8b5a2b');
  }
  for (const r of w.rocks) {
    if (r.amount <= 0) continue;
    ctx.fillStyle = '#8d99ae'; ctx.beginPath(); ctx.ellipse(r.x, r.y, 18, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b0b8c4'; ctx.beginPath(); ctx.ellipse(r.x - 4, r.y - 4, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
    drawAmountDots(ctx, r.x, r.y + 18, r.amount, '#5c6675');
  }
  for (const b of w.bushes) {
    if (b.amount <= 0) continue;
    ctx.fillStyle = '#2f7d32';
    ctx.beginPath(); ctx.arc(b.x, b.y, 16, 0, Math.PI * 2); ctx.arc(b.x + 12, b.y + 4, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e63946';
    for (let i = 0; i < Math.min(b.amount, 3); i++) {
      ctx.beginPath(); ctx.arc(b.x - 8 + i * 10, b.y - 6 + (i % 2) * 8, 4, 0, Math.PI * 2); ctx.fill();
    }
    drawAmountDots(ctx, b.x, b.y + 20, b.amount, '#e63946');
  }
  for (const d of w.driftwood) {
    if (d.amount <= 0) continue;
    ctx.strokeStyle = '#a67c52'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(d.x - 14, d.y + 4); ctx.lineTo(d.x + 14, d.y - 6); ctx.stroke();
    drawAmountDots(ctx, d.x, d.y + 14, d.amount, '#8b5a2b');
  }
}

function drawAmountDots(ctx, x, y, n, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(x - 8 + i * 8, y, 3, 0, Math.PI * 2); ctx.fill(); }
}

function drawStructures(ctx, game) {
  for (const s of game.structures) {
    if (s.type === 'campfire') {
      ctx.fillStyle = '#8d99ae';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * 16, s.y + Math.sin(a) * 11, 6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x - 14, s.y + 8); ctx.lineTo(s.x + 14, s.y - 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s.x - 14, s.y - 4); ctx.lineTo(s.x + 14, s.y + 8); ctx.stroke();
      if (s.fuel > 0) {
        const fl = 16 + Math.sin(game.elapsed * 9) * 5 + (s.fuel / 100) * 10;
        ctx.fillStyle = '#f39c12';
        ctx.beginPath(); ctx.moveTo(s.x, s.y - fl - 8); ctx.quadraticCurveTo(s.x + 12, s.y - 4, s.x, s.y + 6);
        ctx.quadraticCurveTo(s.x - 12, s.y - 4, s.x, s.y - fl - 8); ctx.fill();
        ctx.fillStyle = '#f1c40f';
        ctx.beginPath(); ctx.moveTo(s.x, s.y - fl * 0.55); ctx.quadraticCurveTo(s.x + 7, s.y, s.x, s.y + 5);
        ctx.quadraticCurveTo(s.x - 7, s.y, s.x, s.y - fl * 0.55); ctx.fill();
        // Warm glow.
        const g = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, 130 + s.fuel);
        g.addColorStop(0, 'rgba(243,156,18,0.35)'); g.addColorStop(1, 'rgba(243,156,18,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, 130 + s.fuel, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#5c6675'; ctx.font = '12px Georgia'; ctx.textAlign = 'center';
        ctx.fillText('fire out — press F with wood', s.x, s.y - 30);
      }
    } else if (s.type === 'shelter') {
      ctx.fillStyle = '#a67c52';
      ctx.beginPath(); ctx.moveTo(s.x - 46, s.y + 22); ctx.lineTo(s.x, s.y - 34); ctx.lineTo(s.x + 46, s.y + 22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a5230';
      ctx.beginPath(); ctx.moveTo(s.x - 46, s.y + 22); ctx.lineTo(s.x, s.y - 34); ctx.lineTo(s.x - 12, s.y + 22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3d2b1f'; ctx.fillRect(s.x - 12, s.y - 2, 24, 24);
      ctx.fillStyle = '#f6e27a'; ctx.font = 'bold 12px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('SHELTER', s.x, s.y + 38);
    }
  }
}

function drawPlayer(ctx, game) {
  const p = game.player;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
  const x = p.x, y = p.y + bob * 0.4;
  ctx.save();
  if (p.hurtFlash > 0) ctx.globalAlpha = 0.55 + Math.sin(game.elapsed * 30) * 0.3;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 16, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Legs, body, head — a castaway in a torn shirt, satchel on the back.
  ctx.fillStyle = '#5b4636';
  ctx.fillRect(x - 9, y + 2, 7, 14); ctx.fillRect(x + 3, y + 2, 7, 14);
  ctx.fillStyle = '#c0392b'; roundRect(ctx, x - 12, y - 14, 24, 20, 6); ctx.fill();
  ctx.fillStyle = '#8b5a2b'; ctx.fillRect(x - 14, y - 12, 6, 12);
  ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(x, y - 22, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3226'; ctx.beginPath(); ctx.arc(x, y - 25, 10, Math.PI, Math.PI * 2); ctx.fill();
  // Spear in hand when crafted; swing arc while attacking.
  if (p.hasSpear || p.attackAnim > 0) {
    const ang = p.attackAnim > 0 ? -1.2 + (0.3 - p.attackAnim) * 8 : -0.5;
    ctx.save(); ctx.translate(x + p.facing * 10, y - 4); ctx.rotate(p.facing * ang);
    ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -26); ctx.stroke();
    ctx.fillStyle = '#b0b8c4'; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(-5, -24); ctx.lineTo(5, -24); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Gather progress ring.
  if (p.gatherTarget && p.gatherProgress > 0) {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y - 40, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#f1c40f';
    ctx.beginPath(); ctx.arc(x, y - 40, 14, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawWolves(ctx, game) {
  for (const w of game.wolves) {
    const x = w.x, y = w.y;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 12, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = w.flash > 0 ? '#e74c3c' : '#6b7280';
    // Body, head, ears, tail — unmistakably a wolf, not a dog.
    ctx.beginPath(); ctx.ellipse(x, y, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x - 24, y - 6, 10, 5, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 20, y - 6, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 14, y - 13); ctx.lineTo(x + 17, y - 22); ctx.lineTo(x + 21, y - 13); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 22, y - 13); ctx.lineTo(x + 25, y - 22); ctx.lineTo(x + 28, y - 13); ctx.closePath(); ctx.fill();
    // Glowing eyes — the threat you spot first in the dark.
    ctx.fillStyle = w.state === 'chase' ? '#ff3838' : '#ffd32a';
    ctx.beginPath(); ctx.arc(x + 23, y - 8, 2.4, 0, Math.PI * 2); ctx.arc(x + 27, y - 8, 2.4, 0, Math.PI * 2); ctx.fill();
    // Health bar when hurt.
    if (w.hp < 30) {
      ctx.fillStyle = '#222'; ctx.fillRect(x - 16, y - 28, 32, 5);
      ctx.fillStyle = '#e74c3c'; ctx.fillRect(x - 16, y - 28, 32 * (w.hp / 30), 5);
    }
    if (w.state === 'flee') {
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 32);
    }
  }
}

function drawParticles(ctx, game) {
  for (const pt of game.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, game) {
  ctx.textAlign = 'center';
  for (const fl of game.floaters) {
    ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
    ctx.font = 'bold 16px Georgia';
    ctx.fillStyle = '#000';
    ctx.fillText(fl.text, fl.x + 1, fl.y + 1);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;
}

function drawWeather(ctx, game) {
  if (!game.raining) return;
  ctx.strokeStyle = 'rgba(174,194,224,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (const drop of game.rainDrops) {
    ctx.moveTo(drop.x, drop.y); ctx.lineTo(drop.x - 4, drop.y + 16);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = 'bold 14px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('🌧 Rain — the fire burns fuel faster', game.camera.x + 480, game.camera.y + 96);
}

function drawNightOverlay(ctx, game) {
  // Dusk first: a warm orange wash as the sun goes down, then true night.
  const t = game.timeOfDay;
  if (!game.isNight && t > 0.52 && t < 0.62) {
    ctx.fillStyle = `rgba(230,120,40,${((t - 0.52) * 1.6).toFixed(3)})`;
    ctx.fillRect(0, 0, 960, 600);
  }
  // Darkness grows with night; campfire glow punches holes in it.
  const dark = game.darkness;
  if (dark <= 0.02 && !game.raining) return;
  ctx.save();
  ctx.fillStyle = `rgba(8,12,38,${(dark * 0.62).toFixed(3)})`;
  ctx.fillRect(0, 0, 960, 600);
  // Stars prick through the dark (fixed seeded positions, screen space).
  if (dark > 0.25) {
    ctx.fillStyle = '#fff';
    for (const st of STARS) {
      ctx.globalAlpha = st.a * dark;
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Cut firelight holes with destination-out — but only part-way: the pool
  // of light stays night-dimmed (a full erase would look like daylight).
  ctx.globalCompositeOperation = 'destination-out';
  for (const s of game.structures) {
    if (s.type !== 'campfire' || s.fuel <= 0) continue;
    const sx = s.x - game.camera.x, sy = s.y - game.camera.y;
    const g = ctx.createRadialGradient(sx, sy, 20, sx, sy, 150 + s.fuel * 0.8);
    g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 150 + s.fuel * 0.8, 0, Math.PI * 2); ctx.fill();
  }
  // A small glow around the player so you are never blind.
  const px = game.player.x - game.camera.x, py = game.player.y - game.camera.y;
  const pg = ctx.createRadialGradient(px, py, 8, px, py, 70);
  pg.addColorStop(0, 'rgba(0,0,0,0.35)'); pg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, 70, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Warm firelight: a soft orange wash over each lit fire so the light
  // reads warm against the cold dark, and the flame itself pops.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of game.structures) {
    if (s.type !== 'campfire' || s.fuel <= 0) continue;
    const sx = s.x - game.camera.x, sy = s.y - game.camera.y;
    const wg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 120 + s.fuel * 0.7);
    wg.addColorStop(0, 'rgba(243,156,18,0.30)'); wg.addColorStop(1, 'rgba(243,156,18,0)');
    ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(sx, sy, 120 + s.fuel * 0.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Sun / moon dial glow at the top is drawn in the HUD.
}

function bar(ctx, x, y, w, h, frac, fill, label, icon) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 6); ctx.fill();
  ctx.fillStyle = '#2c2c2c'; roundRect(ctx, x, y, w, h, 5); ctx.fill();
  ctx.fillStyle = fill; if (frac > 0) { roundRect(ctx, x, y, w * Math.max(0, Math.min(1, frac)), h, 5); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Georgia'; ctx.textAlign = 'left';
  ctx.fillText(`${icon} ${label} ${Math.round(frac * 100)}`, x + 6, y + h - 4);
}

function drawHud(ctx, game) {
  const p = game.player;
  // Top bar: health, hunger, day + time dial.
  ctx.fillStyle = 'rgba(13,27,42,0.72)'; ctx.fillRect(0, 0, 960, 52);
  bar(ctx, 14, 12, 190, 22, p.hp / p.maxHp, p.hp < 30 ? '#e74c3c' : '#2ecc71', 'Health', '♥');
  bar(ctx, 216, 12, 190, 22, p.hunger / p.maxHunger, p.hunger < 30 ? '#e67e22' : '#f39c12', 'Hunger', '🍗');
  ctx.fillStyle = '#f6e27a'; ctx.font = 'bold 17px Georgia'; ctx.textAlign = 'left';
  ctx.fillText(`Day ${game.day} / 5`, 430, 29);
  const score = game.stats.gathered * 10 + game.stats.crafted * 50 + game.stats.wolvesDriven * 25 + (game.day - 1) * 100;
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Georgia';
  ctx.fillText(`★ ${score}`, 430, 46);
  // Day/night dial: sun travels left→right by day, moon by night.
  ctx.fillStyle = '#1b2a44'; roundRect(ctx, 560, 12, 180, 22, 11); ctx.fill();
  const t = game.timeOfDay;
  const dialX = 566 + (t % 1) * 168;
  ctx.fillStyle = game.isNight ? '#dfe6f3' : '#f1c40f';
  ctx.beginPath(); ctx.arc(dialX, 23, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#cfe8d8'; ctx.font = 'bold 13px Georgia';
  ctx.fillText(game.isNight ? '☾ NIGHT — wolves hunt' : '☀ DAY — gather & build', 756, 29);
  // Craft panel (top-right, same palette as the world).
  ctx.fillStyle = 'rgba(13,27,42,0.72)'; roundRect(ctx, 748, 60, 200, 118, 10); ctx.fill();
  ctx.fillStyle = '#f6e27a'; ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'left';
  ctx.fillText('CRAFT  [1/2/3]', 760, 78);
  RECIPES.forEach((r, i) => {
    const y = 96 + i * 26;
    const ok = game.craftApi.canCraft(game, r);
    ctx.fillStyle = ok ? '#2ecc71' : '#95a5a6';
    ctx.beginPath(); ctx.arc(768, y - 4, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ok ? '#fff' : '#bdc3c7'; ctx.font = '12px Georgia';
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.fillText(`${r.key} ${r.name} — ${cost}`, 780, y);
  });
  // Inventory: six slots along the bottom, drawn like wooden crates.
  const slots = [
    ['🪵', 'Wood', p.inv.wood], ['🪨', 'Stone', p.inv.stone], ['🫐', 'Berries', p.inv.berries],
    ['🐟', 'Fish', p.inv.fish], ['🍖', 'Meat', p.inv.meat], ['🔱', 'Spear', p.hasSpear ? 1 : 0],
  ];
  const invX = 14, invY = 600 - 62;
  ctx.fillStyle = 'rgba(13,27,42,0.72)'; roundRect(ctx, invX - 6, invY - 6, 372, 56, 10); ctx.fill();
  slots.forEach(([icon, name, n], i) => {
    const x = invX + i * 62;
    ctx.fillStyle = '#8b5a2b'; roundRect(ctx, x, invY, 54, 44, 7); ctx.fill();
    ctx.fillStyle = '#e6cf9e'; roundRect(ctx, x + 3, invY + 3, 48, 38, 5); ctx.fill();
    ctx.font = '19px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(icon, x + 27, invY + 22);
    ctx.fillStyle = '#3d2b1f'; ctx.font = 'bold 12px Georgia';
    ctx.fillText(`${name} ×${n}`, x + 27, invY + 37);
  });
  ctx.fillStyle = '#cfe8d8'; ctx.font = '12px Georgia'; ctx.textAlign = 'left';
  ctx.fillText('Q eat berries  •  C cook fish at fire  •  F feed fire wood  •  Space attack  •  E gather', 400, 600 - 22);
  ctx.fillText('Goal: survive 5 days. Shelter + fire + spear = a night you live through.', 400, 600 - 8);
  // Objective banner: the one next step, big and readable.
  if (game.objective) {
    ctx.font = 'bold 15px Georgia';
    const w = ctx.measureText(game.objective).width + 24;
    ctx.fillStyle = 'rgba(13,27,42,0.78)'; roundRect(ctx, (960 - w) / 2, 56, w, 26, 13); ctx.fill();
    ctx.fillStyle = '#f6e27a'; ctx.textAlign = 'center';
    ctx.fillText(game.objective, 480, 74);
  }
}

// Off-screen wolf warnings: a red edge arrow so danger reads before it arrives.
function drawWolfWarnings(ctx, game) {
  if (game.state !== 'playing' || game.wolves.length === 0) return;
  ctx.textAlign = 'center';
  for (const w of game.wolves) {
    const sx = w.x - game.camera.x, sy = w.y - game.camera.y;
    if (sx > -20 && sx < 980 && sy > 40 && sy < 620) continue;
    const cx0 = Math.max(30, Math.min(930, sx)), cy0 = Math.max(100, Math.min(570, sy));
    // Keep warnings off the objective banner and the craft panel.
    const cx = (cx0 > 730 && cy0 < 190) ? 720 : cx0, cy = cy0;
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px Georgia';
    ctx.fillText('🐺', cx, cy + 5);
  }
}

function drawTouchControls(ctx, game) {
  if (!game.showTouch) return;
  const layout = touchLayout();
  const s = layout.stick;
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(s.x + game.input.joyX * 30, s.y + game.input.joyY * 30, 22, 0, Math.PI * 2); ctx.fill();
  for (const b of layout.buttons) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x, b.y + 7);
  }
  ctx.globalAlpha = 1;
}

function drawMessages(ctx, game) {
  ctx.textAlign = 'left';
  game.messages.slice(-4).forEach((m, i) => {
    const age = game.elapsed - m.at;
    if (age > 5) return;
    ctx.globalAlpha = Math.max(0, 1 - (age - 3.5) / 1.5);
    ctx.fillStyle = 'rgba(13,27,42,0.8)'; roundRect(ctx, 14, 92 + i * 24, ctx.measureText(m.text).width + 18, 20, 8); ctx.fill();
    ctx.fillStyle = '#f6e27a'; ctx.font = '13px Georgia';
    ctx.fillText(m.text, 22, 92 + i * 24 + 14);
  });
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, game) {
  const g = ctx.createLinearGradient(0, 0, 0, 600);
  g.addColorStop(0, '#2c5f80'); g.addColorStop(0.55, '#69a84f'); g.addColorStop(1, '#e6cf9e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 960, 600);
  ctx.fillStyle = '#f1c40f'; ctx.beginPath(); ctx.arc(780, 110, 46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3d7ea6'; ctx.beginPath(); ctx.ellipse(480, 520, 560, 90, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#69a84f'; ctx.beginPath(); ctx.ellipse(480, 470, 380, 110, 0, 0, Math.PI * 2); ctx.fill();
  // Little island scene: palm, fire, castaway silhouette.
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(300, 470); ctx.quadraticCurveTo(310, 400, 340, 380); ctx.stroke();
  ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(340, 372, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f39c12'; ctx.beginPath(); ctx.moveTo(620, 440); ctx.quadraticCurveTo(640, 410, 620, 396);
  ctx.quadraticCurveTo(600, 410, 620, 440); ctx.fill();
  ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(520, 420, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(504, 436, 32, 34);
  ctx.fillStyle = '#123a52'; ctx.textAlign = 'center';
  ctx.font = 'bold 64px Georgia';
  ctx.fillText('TIDEHOLLOW', 480, 150);
  ctx.fillStyle = '#f6e27a'; ctx.font = 'italic 22px Georgia';
  ctx.fillText('A castaway. An island. Five nights of wolves.', 480, 190);
  ctx.fillStyle = '#fff'; ctx.font = '18px Georgia';
  ctx.fillText('Gather wood, stone, berries and fish by day.', 480, 250);
  ctx.fillText('Build a campfire, a shelter and a spear — then hold the night.', 480, 278);
  ctx.fillStyle = '#f1c40f'; ctx.font = 'bold 22px Georgia';
  ctx.fillText('Press ENTER or tap to begin  •  WASD move  •  E gather  •  Space attack', 480, 330);
  ctx.fillStyle = '#cfe8d8'; ctx.font = '15px Georgia';
  ctx.fillText('Survive 5 days to win. Hunger drains faster at night — fire is life.', 480, 366);
  if (game.bestDay > 1 || game.bestScore > 0) {
    ctx.fillStyle = '#f6e27a'; ctx.font = 'bold 16px Georgia';
    ctx.fillText(`Best so far: survived to Day ${game.bestDay}  •  ★ ${game.bestScore}`, 480, 400);
  }
}

function drawEndScreen(ctx, game) {
  ctx.fillStyle = game.state === 'won' ? 'rgba(20,60,30,0.82)' : 'rgba(40,10,10,0.82)';
  ctx.fillRect(0, 0, 960, 600);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6e27a'; ctx.font = 'bold 52px Georgia';
  ctx.fillText(game.state === 'won' ? 'YOU SURVIVED!' : 'THE ISLAND WINS', 480, 220);
  ctx.fillStyle = '#fff'; ctx.font = '20px Georgia';
  ctx.fillText(game.endReason || '', 480, 270);
  ctx.fillText(`You reached Day ${game.day} — ${game.stats.gathered} things gathered, ${game.stats.crafted} built, ${game.stats.wolvesDriven} wolves driven off.`, 480, 310);
  const score = game.stats.gathered * 10 + game.stats.crafted * 50 + game.stats.wolvesDriven * 25 + (game.day - 1) * 100;
  ctx.fillText(`Score ★ ${score}`, 480, 338);
  if (game.newBest) {
    ctx.fillStyle = '#f1c40f'; ctx.font = 'bold 24px Georgia';
    ctx.fillText('★ NEW BEST! ★', 480, 372);
  }
  ctx.fillStyle = '#f1c40f'; ctx.font = 'bold 22px Georgia';
  ctx.fillText('Press ENTER to play again', 480, 406);
}

function drawHelpCard(ctx, game) {
  ctx.fillStyle = 'rgba(13,27,42,0.88)'; roundRect(ctx, 280, 170, 400, 190, 12); ctx.fill();
  ctx.fillStyle = '#f6e27a'; ctx.font = 'bold 18px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('How to survive Tidehollow', 480, 200);
  ctx.fillStyle = '#fff'; ctx.font = '15px Georgia'; ctx.textAlign = 'left';
  const lines = [
    '• Walk to a tree, rock or berry bush — hold E to gather.',
    '• Stand at the pond edge, hold E to fish.',
    '• Craft with 1 campfire, 2 shelter, 3 spear.',
    '• At night wolves come. Stay in firelight or fight.',
    '• Burn wood (F) to keep the fire alive — or save',
    '  it to build. Eat with Q, cook fish with C at fire.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, 300, 228 + i * 20));
}
