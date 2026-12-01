// Tidehollow — crafting: turn gathered stock into safety. One job: the
// recipes, their costs, and the spend-one-resource-to-save-another choices.

export const RECIPES = [
  {
    id: 'campfire', key: '1', name: 'Campfire', cost: { wood: 5, stone: 3 },
    desc: 'Light + warmth. Wolves fear it. Cook fish here.',
  },
  {
    id: 'shelter', key: '2', name: 'Shelter', cost: { wood: 8, stone: 4 },
    desc: 'Sleep safe: dawn comes sooner, hunger drains slower at night.',
  },
  {
    id: 'spear', key: '3', name: 'Spear', cost: { wood: 3, stone: 2 },
    desc: 'A real weapon. Space swings it much harder.',
  },
];

export function canCraft(game, recipe) {
  const inv = game.player.inv;
  for (const [k, v] of Object.entries(recipe.cost)) {
    if ((inv[k] || 0) < v) return false;
  }
  if (recipe.id === 'campfire' && game.structures.some((s) => s.type === 'campfire')) return false;
  if (recipe.id === 'shelter' && game.structures.some((s) => s.type === 'shelter')) return false;
  if (recipe.id === 'spear' && game.player.hasSpear) return false;
  return true;
}

export function craft(game, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe || game.state !== 'playing') return false;
  if (!canCraft(game, recipe)) {
    const missing = Object.entries(recipe.cost)
      .filter(([k, v]) => (game.player.inv[k] || 0) < v)
      .map(([k, v]) => `${v - (game.player.inv[k] || 0)} more ${k}`).join(', ');
    game.addMessage(missing ? `Need ${missing} for a ${recipe.name}.` : `Already have a ${recipe.name}.`);
    game.sounds.deny();
    return false;
  }
  for (const [k, v] of Object.entries(recipe.cost)) game.player.inv[k] -= v;
  const p = game.player;
  if (recipe.id === 'campfire') {
    game.structures.push({ type: 'campfire', x: p.x + p.facing * 52, y: p.y + 26, fuel: 100 });
    game.addMessage('Campfire built! Feed it wood (F) or it burns out.');
  } else if (recipe.id === 'shelter') {
    game.structures.push({ type: 'shelter', x: p.x + p.facing * 70, y: p.y + 30 });
    p.hasShelter = true;
    game.addMessage('Shelter built! Nights are safer now.');
  } else if (recipe.id === 'spear') {
    p.hasSpear = true;
    game.addMessage('Spear crafted! Space now hits hard.');
  }
  game.sounds.craft();
  game.burst(p.x, p.y, '#f1c40f', 12);
  return true;
}

// Burn wood to feed the fire: the core trade-off — wood spent on light
// and warmth is wood that cannot become a shelter or a spear.
export function feedFire(game) {
  const p = game.player;
  let fire = null;
  for (const s of game.structures) {
    if (s.type === 'campfire' && Math.hypot(s.x - p.x, s.y - p.y) < 150) fire = s;
  }
  if (!fire) { game.addMessage('No campfire nearby to feed.'); return false; }
  if ((p.inv.wood || 0) <= 0) { game.addMessage('No wood to burn. Gather some first.'); game.sounds.deny(); return false; }
  p.inv.wood -= 1;
  fire.fuel = Math.min(100, fire.fuel + 35);
  game.addMessage('Fed the fire (+35 fuel). The light grows.');
  game.sounds.craft();
  return true;
}

// Gathering: hold E near a node (or the pond) to fill the progress ring.
export function tryGather(game, dt) {
  const p = game.player;
  const { nearestNode, isInPond } = game.worldApi;
  // Fishing: stand at the pond edge and hold E.
  const pondDist = Math.hypot(game.world.pond.x - p.x, game.world.pond.y - p.y);
  if (pondDist < game.world.pond.r + 55) {
    p.gatherTarget = { kind: 'fish', node: game.world.pond };
    p.gatherProgress += dt / 1.6;
    if (p.gatherProgress >= 1) {
      p.gatherProgress = 0;
      p.inv.fish = (p.inv.fish || 0) + 1;
      game.floater(p.x, p.y - 30, '+1 fish', '#3498db');
      game.addMessage('Caught a fish! Cook it at a campfire.');
      game.sounds.pickup();
      game.burst(p.x, p.y - 10, '#3498db', 8);
    }
    return true;
  }
  const found = nearestNode(game.world, p.x, p.y, 64);
  if (!found) { p.gatherProgress = 0; p.gatherTarget = null; return false; }
  p.gatherTarget = found;
  const speed = found.kind === 'berries' ? 1.1 : 0.85;
  p.gatherProgress += (dt * speed) / 1.0;
  if (p.gatherProgress >= 1) {
    p.gatherProgress = 0;
    found.node.amount -= 1;
    p.inv[found.kind] = (p.inv[found.kind] || 0) + 1;
    game.floater(found.node.x, found.node.y - 24, '+1 ' + found.kind, '#f1c40f');
    game.addMessage(found.kind === 'wood' ? 'Gathered wood.' : found.kind === 'stone' ? 'Gathered stone.' : 'Picked berries. Press Q to eat.');
    game.sounds.pickup();
    game.burst(found.node.x, found.node.y, found.kind === 'berries' ? '#e74c3c' : '#f1c40f', 7);
    if (found.node.amount <= 0) game.addMessage('That spot is picked clean — it regrows by dawn.');
  }
  return true;
}
