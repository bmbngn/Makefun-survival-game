// Tidehollow — main: boot, game loop, day/night clock, camera, shots.
// One job: own the game state and wire every module together.

import { createWorld, mulberry32, nearestNode, isInPond, clampToIsland } from './world.js';
import { createPlayer, updatePlayer, eatFood, cookFish, hurtPlayer, nearWarmth } from './player.js';
import { createWolves, spawnWolf, updateWolves, spearAttack, wolvesForNight } from './creatures.js';
import { RECIPES, canCraft, craft, feedFire, tryGather } from './craft.js';
import { createInput, touchLayout, applyTouchPoint } from './input.js';
import { createSounds } from './audio.js';
import { drawGame } from './render.js';

const DAY_LENGTH = 80; // seconds per full day+night; day 0–0.62, night after.
const WIN_DAY = 5;

// Best run, kept across sessions in localStorage so a castaway can chase
// their own record. Storage is garnish — any failure (file://, blocked
// cookies) falls back to a fresh record and never crashes the game.
const BEST_KEY = 'tidehollow-best';
function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return { day: 1, score: 0 };
    const b = JSON.parse(raw);
    return { day: Math.max(1, b.day | 0), score: Math.max(0, b.score | 0) };
  } catch { return { day: 1, score: 0 }; }
}
function saveBest(day, score) {
  try { localStorage.setItem(BEST_KEY, JSON.stringify({ day, score })); } catch { /* ignore */ }
}
function runScore(game) {
  return game.stats.gathered * 10 + game.stats.crafted * 50 + game.stats.wolvesDriven * 25 + (game.day - 1) * 100;
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '20261201', 10) || 20261201;
// One input object for the life of the page: restarting the game must not
// pile up duplicate window listeners.
const sharedInput = createInput(canvas);

export function createGame() {
  const world = createWorld(seed);
  const storedBest = loadBest();
  const game = {
    state: 'title', day: 1, timeOfDay: 0.12, elapsed: 0,
    isNight: false, darkness: 0, raining: false, rainDrops: [],
    world, worldApi: { nearestNode, isInPond, clampToIsland },
    playerApi: { hurtPlayer },
    craftApi: { canCraft },
    player: createPlayer(world.width / 2, world.height / 2 + 120),
    wolves: createWolves(), structures: [], particles: [], messages: [], floaters: [],
    camera: { x: 0, y: 0 }, shake: 0, moveTarget: null, objective: '',
    stats: { gathered: 0, crafted: 0, wolvesDriven: 0 },
    endReason: '', bestDay: storedBest.day, bestScore: storedBest.score, newBest: false,
    showHelp: true, showTouch: false,
    sounds: createSounds(), input: sharedInput, nightSpawned: 0, lastRainCheck: 0,
  };
  game.addMessage = (text) => {
    game.messages.push({ text, at: game.elapsed });
    if (game.messages.length > 8) game.messages.shift();
  };
  game.burst = (x, y, color, n) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 30 + Math.random() * 60;
      game.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0.6, maxLife: 0.6, size: 3 + Math.random() * 3, color });
    }
  };
  game.floater = (x, y, text, color) => {
    game.floaters.push({ x, y, text, color: color || '#fff', life: 1.1, maxLife: 1.1 });
  };
  game.endGame = (won, reason) => {
    if (game.state !== 'playing') return;
    game.state = won ? 'won' : 'lost';
    game.endReason = reason;
    // Beating the stored record — furthest day or highest score — saves
    // the new best and flags it for the end screen's NEW BEST badge.
    const score = runScore(game);
    const prevBestDay = game.bestDay, prevBestScore = game.bestScore;
    game.bestDay = Math.max(game.bestDay, game.day);
    game.bestScore = Math.max(game.bestScore, score);
    game.newBest = game.day > prevBestDay || score > prevBestScore;
    if (game.newBest) saveBest(game.bestDay, game.bestScore);
    if (won) game.sounds.win();
  };
  game.startGame = () => {
    const fresh = createGame();
    // The methods below close over THIS game object (the module-level one).
    // Keep them, plus the single input object and sounds, and copy only
    // fresh state fields — replacing the methods would leave them closing
    // over the discarded fresh object, so game-over / win would silently
    // never fire after the first start.
    const keep = {
      input: game.input, sounds: game.sounds, showTouch: game.showTouch, bestDay: game.bestDay,
      bestScore: game.bestScore,
      addMessage: game.addMessage, burst: game.burst, endGame: game.endGame,
      startGame: game.startGame, floater: game.floater,
    };
    Object.keys(game).forEach((k) => delete game[k]);
    Object.assign(game, fresh, keep);
    game.state = 'playing';
    game.addMessage('Day 1 — gather wood, stone and berries before dark.');
    game.sounds.unlock();
  };
  return game;
}

const game = createGame();

// Touch: show the joystick + buttons on touch devices, or with ?touch=1.
if (params.get('touch') === '1' || 'ontouchstart' in window) game.showTouch = true;
window.addEventListener('touchstart', () => { game.showTouch = true; }, { once: true, passive: true });

// --- Screenshot presets: deterministic staged states for real renders ---
function applyShot(name) {
  game.startGame();
  const p = game.player;
  p.inv = { wood: 9, stone: 7, berries: 5, fish: 2, meat: 1 };
  p.hasSpear = true;
  game.structures.push({ type: 'campfire', x: p.x + 60, y: p.y + 40, fuel: 85 });
  game.structures.push({ type: 'shelter', x: p.x + 150, y: p.y + 60 });
  p.hasShelter = true;
  game.stats.gathered = 14; game.stats.crafted = 3;
  if (name === 'night') {
    game.timeOfDay = 0.78; game.day = 2; game.showHelp = false; game.darkness = 0.95;
    game.wolves.push({ x: p.x + 260, y: p.y - 40, hp: 30, speed: 120, state: 'chase', biteCooldown: 0, howl: 0, flash: 0, wanderAngle: 0 });
    game.wolves.push({ x: p.x - 300, y: p.y + 90, hp: 30, speed: 120, state: 'stalk', biteCooldown: 0, howl: 0, flash: 0, wanderAngle: 0 });
    game.addMessage('Night 2 — wolves hunt. Stay in the firelight!');
  } else if (name === 'craft') {
    game.timeOfDay = 0.3; game.day = 1;
    game.showHelp = true;
    p.inv = { wood: 12, stone: 9, berries: 6, fish: 3, meat: 0 };
    game.addMessage('Gathered plenty — craft a campfire (1), shelter (2), spear (3).');
  } else if (name === 'day') {
    game.timeOfDay = 0.3; game.day = 1;
    game.showHelp = false;
    game.wolves.push({ x: p.x + 420, y: p.y - 160, hp: 30, speed: 120, state: 'stalk', biteCooldown: 0, howl: 0, flash: 0, wanderAngle: 0 });
  } else { // cover: the complete game at its best, mid-afternoon.
    game.timeOfDay = 0.42; game.day = 2; game.showHelp = false;
    game.wolves.push({ x: p.x + 250, y: p.y - 70, hp: 30, speed: 120, state: 'chase', biteCooldown: 0, howl: 0, flash: 0, wanderAngle: 0 });
    game.wolves.push({ x: p.x - 330, y: p.y + 120, hp: 22, speed: 120, state: 'stalk', biteCooldown: 0, howl: 0, flash: 0, wanderAngle: 0 });
    game.addMessage('Day 2 — fire lit, shelter up, a wolf circles…');
  }
  updateClock(0);
  updateCamera(0);
}

function updateClock(dt) {
  game.timeOfDay += dt / DAY_LENGTH;
  if (game.timeOfDay >= 1) {
    game.timeOfDay -= 1;
    game.day += 1;
    dawn();
  }
  const wasNight = game.isNight;
  game.isNight = game.timeOfDay >= 0.62;
  // Darkness ramps in at dusk, peaks mid-night, lifts at dawn.
  if (!game.isNight) game.darkness = Math.max(0, game.darkness - dt * 0.5);
  else game.darkness = Math.min(1, game.darkness + dt * 0.4);
  if (game.isNight && !wasNight) {
    game.nightSpawned = 0;
    game.addMessage(`Night ${game.day} — wolves are out. Keep the fire burning!`);
    game.sounds.howl();
  }
  // Spawn the night's wolves gradually, more each day.
  if (game.isNight && game.nightSpawned < wolvesForNight(game.day)) {
    game.nightSpawned += 1;
    spawnWolf(game);
  }
}

function dawn() {
  // Regrow gathered nodes, clear wolves, win check.
  for (const list of [game.world.trees, game.world.rocks, game.world.bushes, game.world.driftwood]) {
    for (const n of list) n.amount = 3;
  }
  game.wolves = [];
  game.raining = false;
  game.sounds.dawn();
  if (game.day > WIN_DAY) { game.endGame(true, 'Five nights survived — a rescue sail on the horizon!'); return; }
  game.addMessage(`Dawn of Day ${game.day} — you survived the night.`);
}

// The objective line: one clear next step, always visible, so the first
// ten seconds already teach the loop (gather → build → survive the night).
function updateObjective() {
  const p = game.player;
  const hasFire = game.structures.some((s) => s.type === 'campfire');
  const hasShelter = game.structures.some((s) => s.type === 'shelter');
  if (game.isNight) game.objective = '🎯 Survive the night — stay in the firelight, spear ready!';
  else if (!hasFire && p.inv.wood < 5) game.objective = `🎯 Gather ${5 - p.inv.wood} more wood — hold E near a palm (first tree is right beside you)`;
  else if (!hasFire) game.objective = '🎯 Build a campfire — press 1 (5 wood + 3 stone)';
  else if (!hasShelter) game.objective = '🎯 Build a shelter — press 2, then craft a spear with 3';
  else if (!p.hasSpear) game.objective = '🎯 Craft a spear — press 3. Night is coming.';
  else game.objective = `🎯 Day ${game.day} of 5 — stock up, eat well, keep the fire fed (F)`;
}

function updateCamera(dt) {
  const p = game.player;
  let tx = Math.max(0, Math.min(game.world.width - 960, p.x - 480));
  let ty = Math.max(0, Math.min(game.world.height - 600, p.y - 300));
  // At night the camera leans toward the nearest wolf, so danger is
  // on screen before it reaches you.
  if (game.isNight && game.wolves.length > 0) {
    let nearest = null, nd = Infinity;
    for (const w of game.wolves) {
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d < nd) { nd = d; nearest = w; }
    }
    if (nearest) {
      tx = Math.max(0, Math.min(game.world.width - 960, tx + (nearest.x - p.x) * 0.22));
      ty = Math.max(0, Math.min(game.world.height - 600, ty + (nearest.y - p.y) * 0.22));
    }
  }
  game.camera.x += (tx - game.camera.x) * Math.min(1, dt * 5 + 0.2);
  game.camera.y += (ty - game.camera.y) * Math.min(1, dt * 5 + 0.2);
}

function updateRain(dt) {
  game.lastRainCheck += dt;
  if (game.lastRainCheck > 4) {
    game.lastRainCheck = 0;
    if (Math.random() < 0.22 && !game.raining) {
      game.raining = true;
      game.addMessage('Rain moves in — the fire will burn fuel faster.');
    } else if (game.raining && Math.random() < 0.5) game.raining = false;
  }
  if (game.raining) {
    for (const d of game.rainDrops) { d.y += 620 * dt; d.x -= 60 * dt; if (d.y > game.camera.y + 620) { d.y = game.camera.y - 20; d.x = game.camera.x + Math.random() * 1000; } }
    if (game.rainDrops.length < 60) {
      for (let i = 0; i < 4; i++) game.rainDrops.push({ x: game.camera.x + Math.random() * 960, y: game.camera.y + Math.random() * 600 });
    }
    // Rain eats fire fuel.
    for (const s of game.structures) if (s.type === 'campfire') s.fuel = Math.max(0, s.fuel - dt * 1.2);
  }
  for (const c of game.world.clouds) {
    c.x += c.speed * dt;
    if (c.x > game.world.width + 120) c.x = -120;
  }
}

function handleInput(dt) {
  const input = game.input;
  if (input.startQueued) {
    input.startQueued = false;
    if (game.state === 'title' || game.state === 'won' || game.state === 'lost') game.startGame();
    return;
  }
  if (game.state !== 'playing') return;
  if (input.attackQueued) { input.attackQueued = false; spearAttack(game); }
  if (input.eatQueued) {
    input.eatQueued = false;
    if (!eatFood(game, 'berries') && !eatFood(game, 'meat')) game.addMessage('Nothing to eat — gather berries or hunt a wolf.');
  }
  if (input.cookQueued) { input.cookQueued = false; cookFish(game); }
  if (input.feedQueued) { input.feedQueued = false; feedFire(game); }
  if (input.craftQueued) { const id = input.craftQueued; input.craftQueued = null; if (craft(game, id)) game.stats.crafted += 1; }
  if (input.gatherHeld) {
    const before = game.player.inv.wood + game.player.inv.stone + game.player.inv.berries + game.player.inv.fish;
    tryGather(game, dt);
    const after = game.player.inv.wood + game.player.inv.stone + game.player.inv.berries + game.player.inv.fish;
    if (after > before) game.stats.gathered += after - before;
  } else {
    game.player.gatherProgress = 0; game.player.gatherTarget = null;
  }
  // Mouse click: craft-panel buttons first, else click-to-walk.
  if (input.clickWorld) {
    const c = input.clickWorld; input.clickWorld = null;
    const craftHit = clickCraftPanel(c.x, c.y);
    if (!craftHit && c.pointerType !== 'touch') {
      game.moveTarget = { x: c.x + game.camera.x, y: c.y + game.camera.y };
    }
  }
}

function clickCraftPanel(x, y) {
  if (x < 748 || x > 948 || y < 88 || y > 170) return false;
  const idx = Math.floor((y - 88) / 26);
  if (idx < 0 || idx > 2) return false;
  if (craft(game, RECIPES[idx].id)) game.stats.crafted += 1;
  return true;
}

// Touch pointer handling on the canvas (joystick, buttons, tap-to-walk).
(function wireTouch() {
  const layout = touchLayout();
  const active = new Map();
  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      game.showTouch = true;
      const p = toCanvas(e);
      active.set(e.pointerId, p);
      if (!applyTouchPoint(game.input, layout, p.x, p.y, true)) {
        game.input.clickWorld = { x: p.x, y: p.y, pointerType: 'touch' };
      }
      if (game.state !== 'playing') game.input.startQueued = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || !active.has(e.pointerId)) return;
    const p = toCanvas(e);
    applyTouchPoint(game.input, layout, p.x, p.y, true);
  });
  function endTouch(e) {
    if (!active.has(e.pointerId)) return;
    active.delete(e.pointerId);
    const p = toCanvas(e);
    applyTouchPoint(game.input, layout, p.x, p.y, false);
    game.input.gatherHeld = false;
  }
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);
})();

let last = performance.now();
let lastFrameAt = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  lastFrameAt = now;
  if (game.state === 'playing') {
    game.elapsed += dt;
    updateClock(dt);
    updateRain(dt);
    updateObjective();
    updatePlayer(game, dt, game.input);
    updateWolves(game, dt);
    // Campfire fuel burns down; an unfed fire goes out.
    for (const s of game.structures) {
      if (s.type === 'campfire' && s.fuel > 0) s.fuel = Math.max(0, s.fuel - dt * 0.9);
    }
    // Shelter halves night hunger drain (handled via a small refund).
    if (game.player.hasShelter && game.isNight) game.player.hunger = Math.min(100, game.player.hunger + dt * 0.35);
    updateCamera(dt);
    // Particles and floating pickup text.
    for (const pt of game.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
    game.particles = game.particles.filter((pt) => pt.life > 0);
    for (const fl of game.floaters) { fl.y -= 34 * dt; fl.life -= dt; }
    game.floaters = game.floaters.filter((fl) => fl.life > 0);
    if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 30);
    if (game.showHelp && game.elapsed > 14) game.showHelp = false;
  }
  // Input runs on every frame, not only while playing — Enter on the
  // title / end screens is how the game starts and restarts.
  handleInput(dt);
  drawGame(ctx, game);
  requestAnimationFrame(frame);
}
// Watchdog: some headless / backgrounded browsers never fire rAF, which
// would freeze the whole game. If no rAF tick arrived in 200 ms, step
// the loop from a timer instead. (When rAF is alive this never fires.)
setInterval(() => {
  if (performance.now() - lastFrameAt > 200) frame(performance.now());
}, 100);

// Test + screenshot hooks (used by headless playtests, not by players).
window.__tide = {
  game,
  start: () => game.startGame(),
  state: () => ({
    state: game.state, day: game.day, timeOfDay: game.timeOfDay, isNight: game.isNight,
    hp: game.player.hp, hunger: game.player.hunger, inv: { ...game.player.inv },
    hasSpear: game.player.hasSpear, wolves: game.wolves.length, objective: game.objective,
    score: runScore(game),
    bestDay: game.bestDay, bestScore: game.bestScore, newBest: game.newBest,
    structures: game.structures.map((s) => s.type), messages: game.messages.map((m) => m.text),
  }),
  setTime: (t) => { game.timeOfDay = t; updateClock(0); },
  setDay: (d) => { game.day = d; },
  give: (item, n) => { game.player.inv[item] = (game.player.inv[item] || 0) + n; },
  hurt: (n) => { game.player.hp = Math.max(0, game.player.hp - n); if (game.player.hp <= 0) game.endGame(false, 'Your strength gave out on Tidehollow.'); },
  teleport: (x, y) => { game.player.x = x; game.player.y = y; updateCamera(0); },
};

const shot = params.get('shot');
if (shot) applyShot(shot);
requestAnimationFrame(frame);
