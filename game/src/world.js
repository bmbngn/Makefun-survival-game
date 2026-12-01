// Tidehollow — world generation: a small procedurally-seeded island.
// One job: build the island (terrain, resources, pond) from a seed, and
// answer "what is near this point?" queries for gathering and building.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(seed) {
  const rand = mulberry32(seed);
  const W = 2400, H = 1800;
  const cx = W / 2, cy = H / 2;
  const world = {
    width: W, height: H, seed,
    pond: { x: cx + 420, y: cy - 260, r: 130 },
    trees: [], rocks: [], bushes: [], driftwood: [], flowers: [], clouds: [],
  };
  // Scatter helpers: keep things inside the island ellipse, away from the pond.
  function islandPoint(margin) {
    for (let tries = 0; tries < 40; tries++) {
      const x = rand() * W, y = rand() * H;
      const dx = (x - cx) / (W / 2 - margin), dy = (y - cy) / (H / 2 - margin);
      if (dx * dx + dy * dy > 1) continue;
      const pd = Math.hypot(x - world.pond.x, y - world.pond.y);
      if (pd < world.pond.r + 60) continue;
      return { x, y };
    }
    return { x: cx, y: cy };
  }
  for (let i = 0; i < 46; i++) {
    const p = islandPoint(90);
    world.trees.push({ x: p.x, y: p.y, amount: 3, sway: rand() * 6.28, kind: rand() < 0.7 ? 'palm' : 'pine' });
  }
  for (let i = 0; i < 30; i++) {
    const p = islandPoint(70);
    world.rocks.push({ x: p.x, y: p.y, amount: 3 });
  }
  for (let i = 0; i < 22; i++) {
    const p = islandPoint(80);
    world.bushes.push({ x: p.x, y: p.y, amount: 3 });
  }
  for (let i = 0; i < 16; i++) {
    const p = islandPoint(40);
    world.driftwood.push({ x: p.x, y: p.y, amount: 2 });
  }
  for (let i = 0; i < 60; i++) {
    const p = islandPoint(50);
    world.flowers.push({ x: p.x, y: p.y, hue: rand() });
  }
  for (let i = 0; i < 7; i++) {
    world.clouds.push({ x: rand() * W, y: rand() * H * 0.6, speed: 6 + rand() * 10, size: 60 + rand() * 70 });
  }
  // Opening beat: the first pickups are seconds from the spawn point
  // (castaway spawns at cx, cy+120), so the goal lands in ~10 seconds.
  world.trees.push({ x: cx + 150, y: cy + 190, amount: 3, sway: 1, kind: 'palm' });
  world.bushes.push({ x: cx - 150, y: cy + 170, amount: 3 });
  world.rocks.push({ x: cx + 210, y: cy + 40, amount: 3 });
  world.driftwood.push({ x: cx - 190, y: cy + 30, amount: 2 });
  return world;
}

// Ellipse test: is a point on dry land (inside island, outside pond)?
export function isOnLand(world, x, y) {
  const dx = (x - world.width / 2) / (world.width / 2 - 30);
  const dy = (y - world.height / 2) / (world.height / 2 - 30);
  if (dx * dx + dy * dy > 1) return false;
  return Math.hypot(x - world.pond.x, y - world.pond.y) > world.pond.r + 8;
}

export function isInPond(world, x, y) {
  return Math.hypot(x - world.pond.x, y - world.pond.y) < world.pond.r - 10;
}

// Clamp a walker onto the island, sliding around the pond edge.
export function clampToIsland(world, p) {
  const cx = world.width / 2, cy = world.height / 2;
  let dx = (p.x - cx) / (world.width / 2 - 60);
  let dy = (p.y - cy) / (world.height / 2 - 60);
  const d = Math.hypot(dx, dy);
  if (d > 1) { p.x = cx + (dx / d) * (world.width / 2 - 60); p.y = cy + (dy / d) * (world.height / 2 - 60); }
  const pd = Math.hypot(p.x - world.pond.x, p.y - world.pond.y);
  if (pd < world.pond.r + 14 && pd > 0.01) {
    p.x = world.pond.x + ((p.x - world.pond.x) / pd) * (world.pond.r + 14);
    p.y = world.pond.y + ((p.y - world.pond.y) / pd) * (world.pond.r + 14);
  }
  return p;
}

// All gatherable nodes, flattened with a kind tag, for the gather scan.
export function allNodes(world) {
  const out = [];
  for (const t of world.trees) out.push({ kind: 'wood', node: t });
  for (const r of world.rocks) out.push({ kind: 'stone', node: r });
  for (const b of world.bushes) out.push({ kind: 'berries', node: b });
  for (const d of world.driftwood) out.push({ kind: 'wood', node: d });
  return out;
}

export function nearestNode(world, x, y, maxDist) {
  let best = null, bestD = maxDist;
  for (const entry of allNodes(world)) {
    if (entry.node.amount <= 0) continue;
    const d = Math.hypot(entry.node.x - x, entry.node.y - y);
    if (d < bestD) { bestD = d; best = entry; }
  }
  return best;
}
