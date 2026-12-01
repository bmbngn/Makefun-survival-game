// Tidehollow — the castaway: movement, gathering, eating, hunger and health.
// One job: own the player's body, inventory and survival meters.

export function createPlayer(x, y) {
  return {
    x, y, r: 16, facing: 1, moving: false, walkPhase: 0,
    hp: 100, maxHp: 100, hunger: 100, maxHunger: 100,
    inv: { wood: 0, stone: 0, berries: 0, fish: 0, meat: 0 },
    hasSpear: false, hasShelter: false,
    gatherProgress: 0, gatherTarget: null, attackCooldown: 0, attackAnim: 0,
    hurtFlash: 0, eatCooldown: 0,
  };
}

export function updatePlayer(game, dt, input) {
  const p = game.player;
  if (game.state !== 'playing') return;
  // Movement: keyboard, mouse click-to-walk, or touch joystick.
  let mx = 0, my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  if (mx === 0 && my === 0 && input.joyActive) { mx = input.joyX; my = input.joyY; }
  if (mx === 0 && my === 0 && game.moveTarget) {
    const dx = game.moveTarget.x - p.x, dy = game.moveTarget.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 10) game.moveTarget = null;
    else { mx = dx / d; my = dy / d; }
  }
  const len = Math.hypot(mx, my);
  p.moving = len > 0.05;
  if (p.moving) {
    const sprint = input.sprint && p.hunger > 5;
    const speed = (sprint ? 235 : 165) * (game.isNight ? 0.92 : 1);
    p.x += (mx / (len || 1)) * speed * dt;
    p.y += (my / (len || 1)) * speed * dt;
    if (Math.abs(mx) > 0.2) p.facing = mx > 0 ? 1 : -1;
    p.walkPhase += dt * (sprint ? 13 : 9);
    if (sprint) drainHunger(game, dt * 1.6);
  }
  // Keep the castaway on the island.
  const { clampToIsland } = game.worldApi;
  clampToIsland(game.world, p);
  if (p.attackCooldown > 0) p.attackCooldown -= dt;
  if (p.attackAnim > 0) p.attackAnim -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  if (p.eatCooldown > 0) p.eatCooldown -= dt;
  // Hunger always drains; night drains faster — the fire is worth feeding.
  drainHunger(game, dt * (game.isNight ? 1.15 : 0.62));
  // Starving hurts. Well-fed and warm, you slowly mend.
  if (p.hunger <= 0) {
    p.hp -= dt * 2.2;
    if (Math.random() < dt * 0.5) game.addMessage('Starving! Eat berries or fish.');
  } else if (p.hunger > 55 && nearWarmth(game)) {
    p.hp = Math.min(p.maxHp, p.hp + dt * 1.4);
  }
  if (p.hp <= 0) { p.hp = 0; game.endGame(false, 'Your strength gave out on Tidehollow.'); }
}

export function drainHunger(game, amount) {
  const p = game.player;
  p.hunger = Math.max(0, p.hunger - amount);
}

export function nearWarmth(game) {
  const p = game.player;
  for (const s of game.structures) {
    if (s.type === 'campfire' && s.fuel > 0 && Math.hypot(s.x - p.x, s.y - p.y) < 190) return true;
    if (s.type === 'shelter' && Math.hypot(s.x - p.x, s.y - p.y) < 90) return true;
  }
  return false;
}

export function nearCampfire(game, maxDist) {
  const p = game.player;
  for (const s of game.structures) {
    if (s.type === 'campfire' && Math.hypot(s.x - p.x, s.y - p.y) < maxDist) return s;
  }
  return null;
}

export function eatFood(game, kind) {
  const p = game.player;
  if (p.eatCooldown > 0) return false;
  const table = { berries: 18, fish: 26, meat: 34 };
  if (!table[kind] || (p.inv[kind] || 0) <= 0) return false;
  p.inv[kind] -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + table[kind]);
  p.hp = Math.min(p.maxHp, p.hp + (kind === 'meat' ? 6 : 2));
  p.eatCooldown = 0.6;
  game.addMessage(kind === 'berries' ? 'Ate berries (+18 food).' : kind === 'fish' ? 'Ate cooked fish (+26 food).' : 'Ate roast meat (+34 food).');
  game.sounds.eat();
  return true;
}

// Raw fish is only edible at a lit campfire — cooking is the reward for building.
export function cookFish(game) {
  const p = game.player;
  const fire = nearCampfire(game, 130);
  if (!fire || fire.fuel <= 0) { game.addMessage('Need a lit campfire to cook fish.'); return false; }
  if ((p.inv.fish || 0) <= 0) { game.addMessage('No raw fish to cook.'); return false; }
  p.inv.fish -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + 30);
  game.addMessage('Cooked fish over the fire (+30 food).');
  game.sounds.cook();
  return true;
}

export function hurtPlayer(game, amount, source) {
  const p = game.player;
  if (game.state !== 'playing' || p.hurtFlash > 0.15) return;
  p.hp -= amount;
  p.hurtFlash = 0.45;
  game.shake = 7;
  game.addMessage(source === 'wolf' ? 'A wolf bit you! (-' + amount + ' health)' : 'Hurt! (-' + amount + ' health)');
  game.sounds.hurt();
  if (p.hp <= 0) { p.hp = 0; game.endGame(false, 'The wolves of Tidehollow got you.'); }
}
