// Tidehollow — sound: tiny synthesized WebAudio blips, no audio files.
// One job: make pickups, hits, crafting and wolf howls audible.

export function createSounds() {
  let ctx = null;
  let muted = false;
  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.12, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + dur);
    } catch { /* audio is garnish, never a crash */ }
  }
  return {
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    unlock() { ensure(); },
    pickup() { tone(660, 0.12, 'sine', 0.12, 880); },
    craft() { tone(392, 0.14, 'triangle', 0.14); setTimeout(() => tone(523, 0.18, 'triangle', 0.14), 90); },
    swing() { tone(300, 0.12, 'sawtooth', 0.06, 140); },
    hurt() { tone(180, 0.25, 'sawtooth', 0.16, 90); },
    eat() { tone(520, 0.1, 'sine', 0.1, 700); },
    cook() { tone(440, 0.2, 'triangle', 0.12, 660); },
    deny() { tone(140, 0.16, 'square', 0.08); },
    howl() { tone(420, 0.9, 'sine', 0.07, 240); setTimeout(() => tone(380, 0.7, 'sine', 0.05, 300), 250); },
    dawn() { tone(523, 0.2, 'sine', 0.1); setTimeout(() => tone(659, 0.25, 'sine', 0.1), 140); setTimeout(() => tone(784, 0.3, 'sine', 0.1), 300); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.12), i * 150)); },
  };
}
