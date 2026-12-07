'use strict';
/* ============================================================
   Synthesized sound effects (WebAudio, no assets)
   - every sound goes through its own small bus: a stereo panner placed by the
     world x of the source against the camera, quieter the further off screen,
     plus a send into a shared reverb (the box is a big concrete hall)
   - gunshots are built per cartridge from layers: the supersonic crack, a
     saturated muzzle blast that falls in pitch, a low body thump, a mid bark,
     the action cycling, and the hall answering
   - hits on dummies: wet thwacks with squelch grains, a hollow knock on the
     head, granular crunches for bone, tearing for dismemberment, pings and
     thuds off armour
   ============================================================ */
const Sound = (() => {
  let ac = null, master = null, noiseBuf = null, enabled = true, verbIn = null, out = null, curve = null;
  const last = {};
  function makeIR(dur, decay) {
    const n = Math.floor(ac.sampleRate * dur), ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        // the tail darkens as it decays (walls soak up the highs)
        const a = 0.25 + 0.7 * k;
        lp += ((Math.random() * 2 - 1) - lp) * (1 - a);
        d[i] = lp * Math.pow(1 - k, decay) * (i < ac.sampleRate * 0.012 ? i / (ac.sampleRate * 0.012) : 1);
      }
      // a few early slaps off the walls and the floor
      for (const [ms, g] of [[19, 0.5], [31, 0.35], [47, 0.3], [71, 0.22], [103, 0.16]]) {
        const i = Math.floor(ac.sampleRate * (ms + (ch ? 3 : 0)) / 1000);
        if (i < n) d[i] += g * (ch ? -1 : 1);
      }
    }
    return ir;
  }
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = enabled ? 0.5 : 0;
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.18;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // shared reverb
      verbIn = ac.createGain(); verbIn.gain.value = 1;
      const cv = ac.createConvolver(); cv.buffer = makeIR(1.7, 2.6);
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140;
      const wet = ac.createGain(); wet.gain.value = 0.55;
      verbIn.connect(hp); hp.connect(cv); cv.connect(wet); wet.connect(master);
      // soft clipper for muzzle blasts
      curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 3) / Math.tanh(3); }
      out = master;
    } catch (e) { ac = null; }
  }

  /* ---------- building blocks (all connect to the current bus `out`) ---------- */
  function env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function noise(t, dur, vol, type, freq, q = 1, sweepTo = null, attack = 0.002, drive = 0) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    src.playbackRate.value = rand(0.9, 1.1);
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ac.createGain(); env(g, t, vol, attack, dur);
    if (drive) {
      const pre = ac.createGain(); pre.gain.value = drive;
      const ws = ac.createWaveShaper(); ws.curve = curve;
      src.connect(f); f.connect(pre); pre.connect(ws); ws.connect(g);
    } else { src.connect(f); f.connect(g); }
    g.connect(out);
    src.start(t, rand(0, 1)); src.stop(t + dur + 0.05);
  }
  function tone(t, dur, vol, type, f0, f1, attack = 0.002) {
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ac.createGain(); env(g, t, vol, attack, dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  /* scattered tiny ticks: squelch (low, resonant) or crunch (high, dry) */
  function grains(t, n, span, vol, f0, f1, q, d0 = 0.004, d1 = 0.012) {
    for (let i = 0; i < n; i++) noise(t + Math.random() * span, rand(d0, d1), vol * rand(0.45, 1), 'bandpass', rand(f0, f1), q, null, 0.0008);
  }

  /* ---------- gunshots ---------- */
  /* profile: E (J), v (m/s), len (barrel, m), sup, pellets, auto, manual */
  function prof(o) {
    const s = clamp(Math.log(Math.max(1, o.E) / 450) / Math.log(15000 / 450), 0, 1);
    return Object.assign({ s, short: clamp((0.95 - (o.len || 0.6)) / 0.65, 0, 1), crack: clamp(((o.v || 350) - 360) / 450, 0, 1) * ((o.pellets || 1) > 1 ? 0 : 1) }, o);
  }
  function gunshot(t, v, P) {
    const s = P.s, sh = P.short, j = rand(0.94, 1.06), sg = (P.pellets || 1) > 1;
    // supersonic crack: the bullet itself, a sharp snap above everything else
    if (P.crack > 0) noise(t, 0.01 + 0.012 * s, (0.25 + 0.5 * P.crack) * v * (P.sup ? 0.6 : 1), 'highpass', 3000 * j, 0.7, null, 0.0004);
    if (!P.sup) {
      // muzzle blast: driven, lowpassed noise that drops in pitch; short barrels are harsher
      noise(t, 0.08 + 0.24 * s + 0.05 * sh + (sg ? 0.14 : 0), (0.7 + 0.4 * s) * v, 'lowpass', (5600 - 2900 * s) * j, 0.7, 150 + 150 * (1 - s), 0.0008, 2 + 4 * s + 2 * sh);
      // body: a low thump felt more than heard
      tone(t, 0.07 + 0.22 * s + (sg ? 0.1 : 0), (0.5 + 0.65 * s) * v, 'sine', (175 - 85 * s) * j, 30 + 12 * (1 - s), 0.001);
      // bark: the mid-range character of the report
      noise(t + 0.001, 0.035 + 0.06 * s, (0.38 + 0.15 * sh) * v, 'bandpass', (1500 - 650 * s) * j, 1.3, 420 * j, 0.001);
      // the heaviest rounds keep rumbling
      if (s > 0.5) noise(t + 0.012, 0.35 + 0.7 * s, 0.32 * s * v, 'lowpass', 420, 0.7, 55, 0.02);
    } else {
      // suppressed: a muffled pneumatic cough, the action does most of the talking
      noise(t, 0.08, 0.5 * v, 'bandpass', 850 * j, 1.5, 280, 0.001, 1.5);
      tone(t, 0.05, 0.3 * v, 'sine', 240 * j, 85);
      noise(t, 0.015, 0.16 * v, 'highpass', 5200);
    }
    // the action cycling: a metallic clack a moment later
    if (!P.manual) {
      const ta = t + (P.auto ? 0.016 : 0.022) * rand(0.9, 1.1);
      noise(ta, 0.02, (P.sup ? 0.32 : 0.13) * v, 'bandpass', 3300 * j, 3, null, 0.0005);
      tone(ta, 0.035, (P.sup ? 0.12 : 0.05) * v, 'triangle', 2500 * j, 1700);
    }
  }
  /* presets for the sound names guns and turrets used before (and anything still calling them by name) */
  const PRESETS = {
    pistol: prof({ E: 480, v: 350, len: 0.25 }),
    revolver: prof({ E: 1400, v: 420, len: 0.37, manual: true }),
    smg: prof({ E: 500, v: 370, len: 0.55, auto: true }),
    ak: prof({ E: 2070, v: 715, len: 1.0, auto: true }),
    suppressed: prof({ E: 1800, v: 900, len: 1.1, auto: true, sup: true }),
    rifle: prof({ E: 1800, v: 940, len: 0.95, auto: true }),
    shotgun: prof({ E: 3700, v: 400, len: 1.0, pellets: 9, manual: true }),
    awp: prof({ E: 6600, v: 900, len: 1.4, manual: true }),
    lmg: prof({ E: 3600, v: 860, len: 1.4, auto: true }),
    deagle: prof({ E: 2000, v: 450, len: 0.36 }),
    sniper: prof({ E: 3800, v: 800, len: 1.45, manual: true }),
    hmg: prof({ E: 15000, v: 850, len: 2.0, auto: true }),
    minigun: prof({ E: 1800, v: 940, len: 1.1, auto: true }),
  };
  const gunRev = (P) => P.sup ? 0.15 : 0.32 + 0.4 * P.s;

  const defs = {
    thump: (t, v) => { tone(t, 0.18, 0.9 * v, 'sine', 160, 45); noise(t, 0.2, 0.5 * v, 'lowpass', 900, 1, 200); },
    bang: (t, v) => { noise(t, 1.8, 1.5 * v, 'highpass', 900, 0.4, 200, 0.002); tone(t, 1.6, 0.35 * v, 'sine', 4200, 3800, 0.01); tone(t, 0.5, 1.0 * v, 'sine', 90, 30); },
    detonate: (t, v) => { noise(t, 0.5, 0.9 * v, 'lowpass', 2200, 0.6, 150, 0.002, 2); tone(t, 0.3, 0.6 * v, 'sine', 140, 40); noise(t, 0.6, 0.3 * v, 'bandpass', 700, 0.8, 200, 0.03); },
    rail: (t, v) => { tone(t, 0.5, 0.5 * v, 'sawtooth', 2400, 80); noise(t, 0.6, 0.7 * v, 'highpass', 3000, 0.5, 300); tone(t, 0.3, 0.6 * v, 'sine', 80, 30); },
    charge: (t, v) => { tone(t, 0.6, 0.25 * v, 'sawtooth', 120, 2400, 0.3); },
    plasma: (t, v) => { tone(t, 0.2, 0.35 * v, 'square', 900, 140); noise(t, 0.12, 0.2 * v, 'bandpass', 1800, 2); },
    crossbow: (t, v) => { tone(t, 0.25, 0.5 * v, 'triangle', 220, 90); noise(t, 0.08, 0.4 * v, 'highpass', 2500); },
    rocket: (t, v) => { noise(t, 1.2, 0.7 * v, 'bandpass', 900, 0.6, 250, 0.05); tone(t, 0.2, 0.5 * v, 'sine', 90, 40); },
    explosion: (t, v) => { noise(t, 1.6, 1.4 * v, 'lowpass', 1600, 0.5, 60, 0.004, 3); tone(t, 0.9, 1.2 * v, 'sine', 70, 20); noise(t, 0.25, 0.8 * v, 'highpass', 1500); grains(t + 0.15, 10, 0.9, 0.12 * v, 1500, 5000, 1, 0.006, 0.02); },
    small_explosion: (t, v) => { noise(t, 0.6, 0.9 * v, 'lowpass', 2000, 0.5, 120, 0.003, 2.5); tone(t, 0.35, 0.6 * v, 'sine', 100, 32); },
    /* ---- hits on dummies ---- */
    // a round into the body: the skin pops, a wet thwack, squelch
    hit_flesh: (t, v) => {
      noise(t, 0.008, 0.32 * v, 'highpass', 3500, 0.7, null, 0.0004);
      noise(t, 0.09, 0.75 * v, 'lowpass', 1500, 1.3, 200, 0.001);
      tone(t, 0.075, 0.55 * v, 'sine', 220 * rand(0.9, 1.1), 65, 0.001);
      grains(t + 0.01, 4, 0.06, 0.3 * v, 320, 1100, 6);
    },
    // a round into the head: the same, with a hollow knock and the skull cracking
    hit_head: (t, v) => {
      defs.hit_flesh(t, v * 0.8);
      tone(t, 0.09, 0.4 * v, 'triangle', 540 * rand(0.92, 1.08), 360);
      noise(t, 0.05, 0.4 * v, 'bandpass', 1900, 5, 1300);
      grains(t, 5, 0.03, 0.35 * v, 2200, 5000, 2, 0.003, 0.008);
    },
    // bone giving way: a dry granular crackle over a low snap
    crunch: (t, v) => {
      grains(t, 10, 0.07, 0.55 * v, 1400, 5200, 1.4, 0.003, 0.01);
      tone(t, 0.035, 0.45 * v, 'square', 330, 110);
      noise(t, 0.07, 0.35 * v, 'lowpass', 800, 1, 200);
    },
    // a body landing or being struck: a dull vinyl thud
    thud: (t, v) => {
      noise(t, 0.13, 0.75 * v, 'lowpass', 560, 1, 110, 0.002);
      tone(t, 0.13, 0.7 * v, 'sine', 110 * rand(0.9, 1.1), 42);
      noise(t, 0.012, 0.18 * v, 'bandpass', 1700, 1);
    },
    // the head striking something: hollow
    knock: (t, v) => {
      defs.thud(t, v * 0.8);
      tone(t, 0.08, 0.4 * v, 'triangle', 360 * rand(0.92, 1.08), 250);
      noise(t, 0.05, 0.3 * v, 'bandpass', 1150, 5);
    },
    punch: (t, v) => {
      noise(t, 0.016, 0.45 * v, 'highpass', 1800, 0.7, null, 0.0005);
      noise(t, 0.085, 0.7 * v, 'lowpass', 1300, 1, 170, 0.001);
      tone(t, 0.075, 0.6 * v, 'sine', 175, 58, 0.001);
    },
    // a limb coming off: tearing, a wet splat, squelching
    gore: (t, v) => {
      for (let i = 0; i < 7; i++) noise(t + i * 0.026 + rand(0, 0.012), rand(0.02, 0.05), rand(0.25, 0.5) * v, 'bandpass', rand(700, 2300), 2.5, null, 0.002);
      noise(t, 0.1, 0.65 * v, 'lowpass', 2100, 0.8, 280, 0.001);
      noise(t, 0.28, 0.45 * v, 'lowpass', 900, 2, 150, 0.01);
      tone(t, 0.12, 0.5 * v, 'sine', 150, 50, 0.002);
      grains(t + 0.05, 7, 0.24, 0.3 * v, 280, 900, 6);
    },
    slice: (t, v) => {
      noise(t, 0.09, 0.6 * v, 'highpass', 2600, 0.9, 7500, 0.003);
      noise(t + 0.01, 0.12, 0.7 * v, 'bandpass', 950, 1.5, 380, 0.002);
      grains(t + 0.02, 3, 0.07, 0.28 * v, 380, 1000, 6);
    },
    stab: (t, v) => {
      noise(t, 0.012, 0.3 * v, 'highpass', 3000, 0.7, null, 0.0005);
      noise(t, 0.12, 0.65 * v, 'lowpass', 950, 2, 170, 0.002);
      tone(t, 0.09, 0.42 * v, 'sine', 175, 62, 0.001);
      grains(t + 0.02, 4, 0.09, 0.3 * v, 300, 900, 6);
    },
    // a round stopped by a hard plate: a ringing ping, sometimes a whining ricochet
    hit_plate: (t, v) => {
      noise(t, 0.03, 0.6 * v, 'highpass', 2500, 0.7, null, 0.0004);
      tone(t, 0.45, 0.32 * v, 'triangle', rand(1600, 2100), null);
      tone(t, 0.3, 0.18 * v, 'sine', rand(3700, 4600), null);
      tone(t, 0.6, 0.12 * v, 'sine', rand(850, 1100), null);
      if (Math.random() < 0.35) tone(t + 0.02, 0.28, 0.1 * v, 'sine', rand(2800, 3400), 1500, 0.03);
    },
    // a round caught by soft armour: a dull fabric thud
    hit_soft: (t, v) => {
      noise(t, 0.085, 0.6 * v, 'lowpass', 750, 1, 150, 0.001);
      tone(t, 0.08, 0.45 * v, 'sine', 135, 58, 0.001);
      noise(t, 0.022, 0.25 * v, 'bandpass', 2400, 1.2);
    },
    // a round into anything else
    bullethit: (t, v) => { noise(t, 0.008, 0.45 * v, 'highpass', 3000, 0.7, null, 0.0005); noise(t, 0.07, 0.5 * v, 'bandpass', 1100, 1.2, 380); tone(t, 0.05, 0.25 * v, 'sine', 190, 80); },
    wood: (t, v) => { noise(t, 0.12, 0.5 * v, 'bandpass', 700, 3, 300); tone(t, 0.1, 0.35 * v, 'triangle', 320, 180); },
    metal: (t, v) => { tone(t, 0.4, 0.25 * v, 'triangle', rand(900, 1500), null); tone(t, 0.35, 0.18 * v, 'sine', rand(2200, 3100), null); noise(t, 0.05, 0.4 * v, 'highpass', 3000); },
    stone: (t, v) => { noise(t, 0.14, 0.5 * v, 'lowpass', 900, 1, 200); },
    glass: (t, v) => { noise(t, 0.4, 0.6 * v, 'highpass', 4000, 1); for (let i = 0; i < 5; i++) tone(t + rand(0, 0.15), 0.2, 0.12 * v, 'sine', rand(2500, 6000), null); },
    rubber: (t, v) => { tone(t, 0.12, 0.35 * v, 'sine', 180, 90); },
    plastic: (t, v) => { noise(t, 0.06, 0.4 * v, 'bandpass', 1800, 2); },
    swish: (t, v) => { noise(t, 0.22, 0.35 * v, 'bandpass', 900, 1.2, 3500, 0.08); },
    energy_on: (t, v) => { tone(t, 0.5, 0.35 * v, 'sawtooth', 80, 320, 0.05); noise(t, 0.4, 0.2 * v, 'bandpass', 1200, 4, 3000); },
    energy_off: (t, v) => { tone(t, 0.4, 0.3 * v, 'sawtooth', 320, 60, 0.01); },
    energy_hit: (t, v) => { tone(t, 0.25, 0.35 * v, 'sawtooth', 500, 150); noise(t, 0.2, 0.4 * v, 'bandpass', 2500, 3); noise(t + 0.02, 0.3, 0.15 * v, 'highpass', 4000, 0.7, null, 0.05); },
    click: (t, v) => { tone(t, 0.02, 0.5 * v, 'square', 2000, 1500); },
    beep: (t, v) => { tone(t, 0.08, 0.35 * v, 'square', 1800, null); },
    pin: (t, v) => { tone(t, 0.05, 0.4 * v, 'triangle', 3000, 2000); noise(t, 0.05, 0.3 * v, 'highpass', 5000); },
    shell: (t, v) => { tone(t, 0.08, 0.25 * v, 'sine', rand(3500, 5000), null); },
    pump: (t, v) => { noise(t, 0.08, 0.5 * v, 'bandpass', 1400, 3); noise(t + 0.15, 0.08, 0.5 * v, 'bandpass', 1100, 3); },
    punt: (t, v) => { tone(t, 0.3, 0.6 * v, 'sawtooth', 300, 60); noise(t, 0.25, 0.7 * v, 'lowpass', 1800, 1, 200); },
    fire: (t, v) => { noise(t, 0.6, 0.35 * v, 'lowpass', 700, 0.6, 300, 0.1); },
    whoosh: (t, v) => { noise(t, 0.4, 0.4 * v, 'bandpass', 500, 1, 2000, 0.1); },
    heal: (t, v) => { tone(t, 0.25, 0.25 * v, 'sine', 600, 1200, 0.02); tone(t + 0.1, 0.3, 0.2 * v, 'sine', 900, 1800, 0.02); },
    blackhole: (t, v) => { tone(t, 2.5, 0.5 * v, 'sine', 60, 25, 0.3); noise(t, 2.5, 0.3 * v, 'lowpass', 300, 1, 80, 0.5); },
    zap: (t, v) => { tone(t, 0.12, 0.3 * v, 'square', 1200, 200); },
    turret: (t, v) => { tone(t, 0.1, 0.25 * v, 'sine', 800, 1200); },
    spawn: (t, v) => { tone(t, 0.06, 0.15 * v, 'sine', 500, 800); },
  };
  // older names
  defs.flesh = defs.thud;
  defs.bone = defs.crunch;
  for (const k in PRESETS) defs[k] = (t, v) => gunshot(t, v, PRESETS[k]);
  // how much of each sound the hall throws back
  const REV = { explosion: 0.7, small_explosion: 0.5, bang: 0.55, detonate: 0.45, rocket: 0.35, rail: 0.4, metal: 0.18, glass: 0.15, hit_plate: 0.2, thud: 0.08, knock: 0.1, gore: 0.1 };
  for (const k in PRESETS) REV[k] = gunRev(PRESETS[k]);

  /* a bus for one sound: placed in the stereo field by world x, quieter off screen, with a reverb send */
  function bus(x, rev) {
    let pan = 0, att = 1;
    if (x != null && typeof Cam !== 'undefined' && Cam.z) {
      const hw = ((typeof R !== 'undefined' && R.W) || 1200) / Cam.z / 2;
      const dx = x - Cam.x;
      pan = clamp(dx / (hw * 1.25), -1, 1) * 0.8;
      att = 1 / (1 + Math.max(0, Math.abs(dx) - hw) / 9);
    }
    const g = ac.createGain(); g.gain.value = att;
    let node = g;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(master);
    // far sounds are more hall than direct
    const send = rev * (1 + (1 - att) * 1.5);
    if (send > 0.01) { const s = ac.createGain(); s.gain.value = send; node.connect(s); s.connect(verbIn); }
    return g;
  }
  const ready = () => enabled && ac && ac.state === 'running';
  function play(name, vol = 1, minGap = 0.025, x = null) {
    if (!ready()) return;
    const now = ac.currentTime;
    if (last[name] && now - last[name] < minGap) return;
    last[name] = now;
    const fn = defs[name];
    if (!fn) return;
    try { out = bus(x, REV[name] != null ? REV[name] : 0.06); fn(now, clamp(vol, 0.02, 1.5)); } catch (e) {} finally { out = master; }
  }
  /* a firearm shot from a profile (see prof); x = world x of the muzzle */
  function gun(P, vol = 1, x = null, key = 'gun') {
    if (!ready() || !P) return;
    const now = ac.currentTime;
    if (last[key] && now - last[key] < 0.012) return;
    last[key] = now;
    try { out = bus(x, gunRev(P)); gunshot(now, clamp(vol, 0.02, 1.5), P); } catch (e) {} finally { out = master; }
  }
  /* continuous hum for energy blades / minigun spin */
  function hum(freq, vol) {
    if (!ac) return null;
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq;
    const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 1.01;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq * 3;
    const g = ac.createGain(); g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(master);
    o.start(); o2.start();
    g.gain.setTargetAtTime(enabled ? vol : 0, ac.currentTime, 0.05);
    return { stop() { g.gain.setTargetAtTime(0, ac.currentTime, 0.05); setTimeout(() => { try { o.stop(); o2.stop(); } catch (e) {} }, 300); },
             set(fq, v) { o.frequency.setTargetAtTime(fq, ac.currentTime, 0.03); o2.frequency.setTargetAtTime(fq * 1.01, ac.currentTime, 0.03); g.gain.setTargetAtTime(enabled ? v : 0, ac.currentTime, 0.05); } };
  }
  return {
    init, play, hum, gun, prof, PRESETS,
    get enabled() { return enabled; },
    set enabled(v) { enabled = v; if (master) master.gain.value = v ? 0.5 : 0; },
  };
})();
