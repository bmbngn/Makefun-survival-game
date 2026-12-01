// Tidehollow — wolves: the night threat. One job: spawn, chase, bite, flee
// from firelight, and die to a spear. Wolves only hunt after dark.

export function createWolves() { return []; }

export function wolvesForNight(day) {
  return Math.min(1 + Math.floor(day / 1), 4);
}

export function spawnWolf(game) {
  const p = game.player;
  const angle = Math.random() * Math.PI * 2;
  const dist = 520 + Math.random() * 220;
  const wolf = {
    x: p.x + Math.cos(angle) * dist, y: p.y + Math.sin(angle) * dist,
    hp: 30, speed: 118 + Math.random() * 26 + game.day * 4,
    state: 'stalk', biteCooldown: 0, howl: 0, flash: 0, wanderAngle: Math.random() * 6.28,
  };
  game.worldApi.clampToIsland(game.world, wolf);
  game.wolves.push(wolf);
  game.addMessage('A wolf howls in the dark…');
  game.sounds.howl();
  return wolf;
}

export function updateWolves(game, dt) {
  const p = game.player;
  if (game.state !== 'playing') return;
  for (const w of game.wolves) {
    if (w.biteCooldown > 0) w.biteCooldown -= dt;
    if (w.flash > 0) w.flash -= dt;
    const dPlayer = Math.hypot(p.x - w.x, p.y - w.y);
    const fire = nearestLitFire(game, w.x, w.y);
    const fireDist = fire ? Math.hypot(fire.x - w.x, fire.y - w.y) : Infinity;
    // Firelight is safety: a wolf inside a lit fire's glow backs off.
    if (fire && fireDist < 150) {
      w.state = 'flee';
      const dx = w.x - fire.x, dy = w.y - fire.y, d = Math.hypot(dx, dy) || 1;
      w.x += (dx / d) * w.speed * 1.15 * dt;
      w.y += (dy / d) * w.speed * 1.15 * dt;
    } else if (game.isNight || dPlayer < 260) {
      w.state = 'chase';
      const dx = p.x - w.x, dy = p.y - w.y, d = Math.hypot(dx, dy) || 1;
      w.x += (dx / d) * w.speed * dt;
      w.y += (dy / d) * w.speed * dt;
      if (dPlayer < 34 && w.biteCooldown <= 0) {
        w.biteCooldown = 1.1;
        const { hurtPlayer } = game.playerApi;
        hurtPlayer(game, 9 + Math.floor(game.day / 2), 'wolf');
      }
    } else {
      w.state = 'stalk';
      w.wanderAngle += (Math.random() - 0.5) * dt * 2;
      w.x += Math.cos(w.wanderAngle) * 40 * dt;
      w.y += Math.sin(w.wanderAngle) * 40 * dt;
    }
    game.worldApi.clampToIsland(game.world, w);
  }
  // Dead wolves drop meat; wolves that fled far away despawn at dawn.
  game.wolves = game.wolves.filter((w) => {
    if (w.hp <= 0) {
      p.inv.meat = (p.inv.meat || 0) + 1;
      game.stats.wolvesDriven += 1;
      game.addMessage('Wolf driven off — gained 1 meat.');
      game.burst(w.x, w.y, '#c0392b', 10);
      return false;
    }
    if (!game.isNight && Math.hypot(p.x - w.x, p.y - w.y) > 700) return false;
    return true;
  });
}

export function nearestLitFire(game, x, y) {
  let best = null, bestD = Infinity;
  for (const s of game.structures) {
    if (s.type !== 'campfire' || s.fuel <= 0) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

// Spear swing: hits every wolf in a short arc in front of the player.
export function spearAttack(game) {
  const p = game.player;
  if (p.attackCooldown > 0 || game.state !== 'playing') return false;
  p.attackCooldown = 0.55;
  p.attackAnim = 0.3;
  const dmg = p.hasSpear ? 16 : 6;
  let hit = false;
  const reach = p.hasSpear ? 78 : 52;
  for (const w of game.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < reach + 18) {
      w.hp -= dmg;
      w.flash = 0.25;
      game.floater(w.x, w.y - 30, '-' + dmg, '#e74c3c');
      // Knock the wolf back so a swing buys breathing room.
      const dx = w.x - p.x, dy = w.y - p.y, dd = Math.hypot(dx, dy) || 1;
      w.x += (dx / dd) * 26; w.y += (dy / dd) * 26;
      hit = true;
      game.burst(w.x, w.y, '#e74c3c', 6);
    }
  }
  game.sounds.swing();
  if (!hit) game.addMessage(p.hasSpear ? 'Spear swing — nothing there.' : 'No spear yet — bare hands barely scratch a wolf. Craft one!');
  return hit;
}
