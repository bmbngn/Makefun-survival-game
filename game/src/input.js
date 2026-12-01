// Tidehollow — input: keyboard, mouse and touch in one place.
// One job: turn physical input into a single clean input state.

export function createInput(canvas) {
  const input = {
    up: false, down: false, left: false, right: false, sprint: false,
    gatherHeld: false, attackQueued: false, eatQueued: false, feedQueued: false,
    cookQueued: false, craftQueued: null, startQueued: false,
    joyActive: false, joyX: 0, joyY: 0,
    mouseX: 0, mouseY: 0, clickWorld: null,
    touchButtons: {},
  };
  const keys = {};
  function keyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    keys[e.key.toLowerCase()] = true;
    refresh();
    if (e.key === ' ' && !e.repeat) input.attackQueued = true;
    if ((e.key === 'e' || e.key === 'E') && !e.repeat) input.gatherHeld = true;
    if ((e.key === 'q' || e.key === 'Q') && !e.repeat) input.eatQueued = true;
    if ((e.key === 'f' || e.key === 'F') && !e.repeat) input.feedQueued = true;
    if ((e.key === 'c' || e.key === 'C') && !e.repeat) input.cookQueued = true;
    if (e.key === '1') input.craftQueued = 'campfire';
    if (e.key === '2') input.craftQueued = 'shelter';
    if (e.key === '3') input.craftQueued = 'spear';
    if (e.key === 'Enter' && !e.repeat) input.startQueued = true;
  }
  function keyUp(e) {
    keys[e.key.toLowerCase()] = false;
    if (e.key === 'e' || e.key === 'E') input.gatherHeld = false;
    refresh();
  }
  function refresh() {
    input.up = !!(keys['w'] || keys['arrowup']);
    input.down = !!(keys['s'] || keys['arrowdown']);
    input.left = !!(keys['a'] || keys['arrowleft']);
    input.right = !!(keys['d'] || keys['arrowright']);
    input.sprint = !!(keys['shift']);
  }
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  // Mouse: click the world to walk there; click HUD buttons to use them.
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
    input.mouseY = (e.clientY - rect.top) * (canvas.height / rect.height);
    input.clickWorld = { x: input.mouseX, y: input.mouseY, pointerType: e.pointerType };
  });
  return input;
}

// Touch joystick: a virtual stick bottom-left, action buttons bottom-right.
// The renderer draws them; this module owns the hit-testing math.
export function touchLayout() {
  return {
    stick: { x: 92, y: 500, r: 64 },
    buttons: [
      { id: 'gather', label: 'E', x: 836, y: 500, r: 38 },
      { id: 'attack', label: '⚔', x: 748, y: 524, r: 34 },
      { id: 'eat', label: '🍓', x: 886, y: 426, r: 32 },
    ],
  };
}

export function applyTouchPoint(input, layout, px, py, isDown) {
  const s = layout.stick;
  const d = Math.hypot(px - s.x, py - s.y);
  if (d < s.r + 30) {
    input.joyActive = isDown;
    if (isDown) {
      const cl = Math.min(d, s.r) || 1;
      input.joyX = ((px - s.x) / (d || 1)) * (cl / s.r);
      input.joyY = ((py - s.y) / (d || 1)) * (cl / s.r);
    } else { input.joyX = 0; input.joyY = 0; }
    return true;
  }
  if (isDown) {
    for (const b of layout.buttons) {
      if (Math.hypot(px - b.x, py - b.y) < b.r + 14) {
        if (b.id === 'gather') input.gatherHeld = true;
        if (b.id === 'attack') input.attackQueued = true;
        if (b.id === 'eat') input.eatQueued = true;
        return true;
      }
    }
  }
  return false;
}
