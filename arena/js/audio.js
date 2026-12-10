'use strict';
// Tiny synthesised sound effects (no audio files).

const Sfx = (() => {
  let ctx = null, master = null, noiseBuf = null, muted = localStorage.getItem('ss-muted') === '1';

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function out(x) {
    if (!ctx.createStereoPanner || x === undefined) return master;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.8, Math.min(0.8, (x / WORLD_W) * 2 - 1));
    p.connect(master);
    return p;
  }

  function noise(dur, freq, q, vol, x, type = 'bandpass', slide = 1) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    f.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(out(x));
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  function tone(f0, f1, dur, vol, x, type = 'square') {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out(x));
    o.start(t); o.stop(t + dur + 0.05);
  }

  const shotSounds = {
    pistol: x => { noise(0.12, 2200, 0.8, 0.5, x, 'bandpass', 0.3); tone(300, 80, 0.08, 0.15, x); },
    smg: x => { noise(0.07, 2800, 0.9, 0.35, x, 'bandpass', 0.4); },
    rifle: x => { noise(0.1, 1800, 0.7, 0.45, x, 'bandpass', 0.3); tone(200, 60, 0.07, 0.12, x); },
    shotgun: x => { noise(0.3, 1200, 0.5, 0.7, x, 'lowpass', 0.15); tone(120, 40, 0.2, 0.25, x); },
    sniper: x => { noise(0.45, 2600, 0.6, 0.7, x, 'bandpass', 0.1); tone(500, 50, 0.3, 0.2, x, 'sawtooth'); },
    rocket: x => { noise(0.5, 500, 0.8, 0.5, x, 'lowpass', 2.5); },
  };

  return {
    init,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted; localStorage.setItem('ss-muted', muted ? '1' : '0');
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    shot(t, x) { (shotSounds[t] || shotSounds.pistol)(x); },
    punch(hit, x) { if (hit) { noise(0.12, 400, 1, 0.6, x, 'lowpass'); tone(150, 60, 0.1, 0.3, x, 'sine'); } else noise(0.1, 1400, 1.5, 0.15, x, 'bandpass', 0.5); },
    swing(hit, x) { noise(0.16, 3000, 2, 0.25, x, 'bandpass', 0.4); if (hit) tone(900, 300, 0.12, 0.15, x, 'triangle'); },
    hit(x) { noise(0.08, 700, 1, 0.35, x, 'bandpass', 0.6); },
    boom(x) { noise(0.9, 900, 0.5, 1.0, x, 'lowpass', 0.08); tone(90, 30, 0.6, 0.5, x, 'sine'); },
    jump(x) { tone(220, 440, 0.08, 0.06, x, 'triangle'); },
    pick(x) { tone(660, 990, 0.07, 0.1, x, 'square'); },
    drop() { tone(1200, 700, 0.15, 0.05, undefined, 'sine'); },
    throwW(x) { noise(0.18, 1800, 2, 0.18, x, 'bandpass', 0.5); },
    die(x) { noise(0.35, 300, 0.7, 0.6, x, 'lowpass', 0.3); tone(400, 60, 0.4, 0.2, x, 'sawtooth'); },
    count() { tone(440, 440, 0.12, 0.15, undefined, 'square'); },
    go() { tone(880, 880, 0.25, 0.18, undefined, 'square'); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, f, 0.18, 0.15, undefined, 'square'), i * 110)); },
    click() { tone(1000, 600, 0.03, 0.08, undefined, 'square'); },
  };
})();
