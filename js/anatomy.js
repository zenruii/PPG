'use strict';
/* ============================================================
   Dummy anatomy: layered damage and model detail
   The dummy is still a crash-test dummy on the outside (grey vinyl, seams,
   hinges, screws), but it is built in layers underneath:
     vinyl skin → a thin pale padding → red flesh with fibres → bone
   - wounds open through the layers: small holes show a ring of flesh,
     big exit wounds, deep cuts and blast tears show the bone inside
   - every part has its own bones in the right place (humerus, radius and ulna,
     femur, tibia and fibula, ribs and spine, pelvis, skull)
   - a severed limb leaves a torn end on both pieces: ragged flesh, padding,
     flaps of skin and a broken bone sticking out; energy blades leave a clean
     charred cut, freezing leaves a glassy break
   - the static detail (seams, hinges, screws, knee pads, fingers, laces) is
     drawn once per part shape, side and zoom into a shared sprite
   All coordinates are part-local (y up), like the rest of the damage marks.
   ============================================================ */
const ANAT = {
  edge: 'rgba(226,220,216,0.78)', lip: '#3b0a0f', fat: '#d9a28c', flesh: '#a92d37', fleshL: '#c4434a', fleshD: '#6e141d',
  fiber: 'rgba(64,6,14,0.38)', core: '#1c0305', bone: '#ece4d5', boneS: '#a99c87', marrow: '#7a2129',
  char: '#2a1a14', ember: 'rgba(255,138,58,0.85)', ice: '#a9d6f0', iceL: '#e6f6ff',
};
/* small seeded random generator so a wound always redraws the same */
function srng(seed) {
  let s = (Math.floor(Math.abs(seed) * 2147483646) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const wSeed = (w) => w.seed != null ? w.seed : (w.seed = hash(w.lx * 997 + w.ly * 131, w.r * 1000));

/* ---------------------------------------------------------- bones */
function boneRod(g, x, y0, y1, w, knob) {
  g.beginPath(); roundRectPath(g, x - w / 2, y0, w, y1 - y0, w * 0.45);
  if (knob) { g.moveTo(x + w * 0.8, y1 - w * 0.2); g.arc(x, y1 - w * 0.2, w * 0.8, 0, TAU); g.moveTo(x + w * 0.8, y0 + w * 0.2); g.arc(x, y0 + w * 0.2, w * 0.8, 0, TAU); }
  g.fill(); g.stroke();
}
function vertebrae(g, x, y0, y1, w) {
  for (let y = y0; y < y1 - 0.01; y += 0.034) { g.beginPath(); roundRectPath(g, x - w / 2, y, w, Math.min(0.027, y1 - y), 0.006); g.fill(); g.stroke(); }
}
/* the bones of one part, in place */
function drawBones(g, p, f) {
  const d = p.d, hw = d.hw, hh = d.hh, n = p.n;
  g.fillStyle = ANAT.bone; g.strokeStyle = ANAT.boneS; g.lineWidth = 0.003;
  if (n.startsWith('uarm') || n.startsWith('thigh')) boneRod(g, 0, -hh + 0.016, hh - 0.016, hw * 0.48, true);
  else if (n.startsWith('larm')) {
    boneRod(g, -hw * 0.24, -hh + 0.07, hh - 0.012, hw * 0.3, false);
    boneRod(g, hw * 0.24, -hh + 0.07, hh - 0.012, hw * 0.26, false);
    for (const x of [-0.35, 0, 0.35]) boneRod(g, x * hw, -hh + 0.008, -hh + 0.064, hw * 0.17, false);
  } else if (n.startsWith('shin')) {
    boneRod(g, f * hw * 0.14, -hh + 0.014, hh - 0.012, hw * 0.46, true);
    boneRod(g, -f * hw * 0.45, -hh + 0.03, hh - 0.03, hw * 0.18, false);
  } else if (n.startsWith('foot')) {
    g.beginPath(); roundRectPath(g, -hw + 0.02, -hh * 0.3, hw * 2 - 0.04, hh * 0.65, 0.008); g.fill(); g.stroke();
  } else if (n === 'chest') {
    for (let y = -0.135; y < 0.12; y += 0.045) { g.beginPath(); roundRectPath(g, -hw + 0.02, y, hw * 2 - 0.035, 0.016, 0.007); g.fill(); g.stroke(); }
    g.beginPath(); roundRectPath(g, -hw + 0.02, hh - 0.03, hw * 2 - 0.04, 0.014, 0.006); g.fill(); g.stroke();   // collarbone
    vertebrae(g, -f * (hw - 0.04), -hh, hh, 0.045);
  } else if (n === 'abdomen') {
    vertebrae(g, -f * (hw - 0.04), -hh + 0.04, hh, 0.045);
    g.beginPath(); roundRectPath(g, -hw + 0.012, -hh + 0.004, hw * 2 - 0.03, 0.058, 0.02); g.fill(); g.stroke();  // pelvis
    g.fillStyle = 'rgba(90,40,40,0.5)'; g.beginPath(); g.ellipse(f * 0.04, -hh + 0.033, 0.022, 0.012, 0, 0, TAU); g.fill();
  } else if (n === 'head') {
    g.beginPath(); roundRectPath(g, -hw + 0.006, -hh + 0.006, hw * 2 - 0.012, hh * 2 - 0.012, 0.02); g.fill(); g.stroke();
  }
}
/* where the main bone runs, for the bone sticking out of a torn end (part x) */
function boneAt(p, f) {
  const n = p.n, d = p.d;
  if (n.startsWith('shin')) return [f * d.hw * 0.14, d.hw * 0.46];
  if (n === 'chest' || n === 'abdomen') return [-f * (d.hw - 0.04), 0.045];
  if (n === 'head') return [0, 0.04];
  if (n.startsWith('foot')) return [0, 0.04];
  return [0, d.hw * 0.48];
}

/* ---------------------------------------------------------- wound shapes */
/* outline of an opening, as points around (0,0), built once per wound */
function woundShape(w) {
  if (w._pts) return w._pts;
  const rnd = srng(wSeed(w)), r = w.r, pts = [];
  const ring = (n, f) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const k = f(i); pts.push(Math.cos(a) * k, Math.sin(a) * k); } };
  switch (w.type) {
    case 'entry': ring(10, () => r * rand2(rnd, 0.85, 1.1)); break;
    case 'exit': {   // blown outward: an uneven crater with a few splits running off it
      const split = new Set([Math.floor(rnd() * 16), Math.floor(rnd() * 16)]);
      let k = 1;
      ring(16, (i) => { k = k * 0.5 + rand2(rnd, 0.65, 1.2) * 0.5; return r * (split.has(i) ? rand2(rnd, 1.2, 1.45) : k); });
      break;
    }
    case 'pepper': ring(8, () => r * 0.3 * rand2(rnd, 0.8, 1.2)); break;
    case 'cut': case 'stab': {
      const L = w.type === 'stab' ? r * 1.25 : r * 2.6, W = w.type === 'stab' ? r * 0.3 : r * 0.55;
      const ca = Math.cos(w.ang), sa = Math.sin(w.ang), N = 12;
      const P = (x, y) => pts.push(x * ca - y * sa, x * sa + y * ca);
      for (let i = 0; i <= N; i++) { const u = -1 + 2 * i / N; P(u * L, Math.sqrt(1 - u * u) * W * rand2(rnd, 0.8, 1.15)); }
      for (let i = N - 1; i > 0; i--) { const u = -1 + 2 * i / N; P(u * L, -Math.sqrt(1 - u * u) * W * rand2(rnd, 0.8, 1.15)); }
      break;
    }
    case 'compound': ring(12, (i) => r * rand2(rnd, 0.8, 1.15) * Math.hypot(0.75 * Math.cos(i / 12 * TAU), 1.3 * Math.sin(i / 12 * TAU))); break;
    case 'socket': ring(13, () => r * rand2(rnd, 0.8, 1.2)); break;
    default: {   // tear: an irregular rip, stretched one way
      const st = rand2(rnd, 1.15, 1.7), a0 = rnd() * Math.PI, ca = Math.cos(a0), sa = Math.sin(a0);
      let k = 0.9;
      for (let i = 0; i < 22; i++) {
        k = Math.min(1.2, Math.max(0.5, k + (rnd() - 0.5) * 0.35));
        const notch = rnd() < 0.12 ? 0.62 : 1, a = (i / 22) * TAU, rr = r * k * notch, x = Math.cos(a) * rr * st, y = Math.sin(a) * rr;
        pts.push(x * ca - y * sa, x * sa + y * ca);
      }
    }
  }
  return (w._pts = pts);
}
const rand2 = (rnd, a, b) => a + rnd() * (b - a);
function shapePath(g, pts, cx, cy, k) {
  g.beginPath(); g.moveTo(cx + pts[0] * k, cy + pts[1] * k);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(cx + pts[i] * k, cy + pts[i + 1] * k);
  g.closePath();
}
/* muscle fibres run along the part */
function fibres(g, p, cx, cy, R) {
  const along = p.n.startsWith('foot') ? 0 : p.n === 'chest' ? 0 : 1;
  g.strokeStyle = ANAT.fiber; g.lineWidth = 0.0022; g.beginPath();
  for (let o = -R; o <= R; o += 0.0065) {
    if (along) { g.moveTo(cx + o, cy - R); g.lineTo(cx + o + 0.002, cy + R); } else { g.moveTo(cx - R, cy + o); g.lineTo(cx + R, cy + o + 0.002); }
  }
  g.stroke();
}
/* an opening through the layers; deep ones show the bone */
function openWound(g, p, w, f, o = {}) {
  const pts = woundShape(w), x = w.lx, y = w.ly, R = w.r * 1.6, head = p.n === 'head';
  const burnt = w.burnt;
  // bruising and wet blood around it
  if (!o.noHalo) blob(g, x, y, R * 1.25, R * 1.25, burnt ? '40,24,18' : '112,14,22', 0.4);
  // torn vinyl edge, a dark lip, then the padding
  g.fillStyle = burnt ? 'rgba(40,28,22,0.9)' : ANAT.edge; shapePath(g, pts, x, y, 1.15); g.fill();
  g.fillStyle = burnt ? ANAT.char : ANAT.lip; shapePath(g, pts, x, y, 1.07); g.fill();
  if (head) {
    // under the head's skin is the skull: a ring of bone around a dark hole
    g.fillStyle = ANAT.bone; shapePath(g, pts, x, y, 1.0); g.fill();
    g.strokeStyle = ANAT.boneS; g.lineWidth = 0.0025; g.stroke();
    if (w.type === 'exit' || w.type === 'tear') {
      const rnd = srng(wSeed(w) + 0.5);
      g.strokeStyle = 'rgba(70,40,40,0.7)'; g.lineWidth = 0.0025; g.beginPath();
      for (let i = 0; i < 4; i++) { const a = rnd() * TAU, l = w.r * rand2(rnd, 1.5, 2.6); g.moveTo(x + Math.cos(a) * w.r * 0.8, y + Math.sin(a) * w.r * 0.8); g.lineTo(x + Math.cos(a + 0.2) * l, y + Math.sin(a + 0.2) * l); }
      g.stroke();
    }
    g.fillStyle = ANAT.fleshD; shapePath(g, pts, x, y, 0.72); g.fill();
    g.fillStyle = ANAT.core; shapePath(g, pts, x, y, 0.45); g.fill();
    return;
  }
  g.fillStyle = burnt ? '#4a2a1c' : ANAT.fat; shapePath(g, pts, x, y, 1.0); g.fill();
  // flesh, darker toward the middle, with fibres
  g.save();
  shapePath(g, pts, x, y, 0.88); g.clip();
  g.fillStyle = burnt ? '#5a1c14' : ANAT.flesh; g.fillRect(x - R * 2, y - R * 2, R * 4, R * 4);
  if (!burnt) fibres(g, p, x, y, R * 1.6);
  const gr = g.createRadialGradient(x, y, 0, x, y, w.r * 1.3);
  gr.addColorStop(0, 'rgba(50,4,10,0.65)'); gr.addColorStop(1, 'rgba(50,4,10,0)');
  g.fillStyle = gr; g.fillRect(x - R * 2, y - R * 2, R * 4, R * 4);
  if (o.deep) {
    drawBones(g, p, f);
    if (w.type === 'exit' || w.type === 'tear') {   // shattered fragments
      const rnd = srng(wSeed(w) + 0.7);
      g.fillStyle = ANAT.bone; g.strokeStyle = ANAT.boneS; g.lineWidth = 0.002;
      for (let i = 0; i < 4; i++) {
        const a = rnd() * TAU, d = w.r * rand2(rnd, 0.15, 0.6), cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d, s2 = w.r * rand2(rnd, 0.12, 0.22);
        g.beginPath(); g.moveTo(cx - s2, cy - s2 * 0.4); g.lineTo(cx + s2 * 0.2, cy - s2); g.lineTo(cx + s2, cy + s2 * 0.3); g.lineTo(cx - s2 * 0.3, cy + s2 * 0.8); g.closePath(); g.fill(); g.stroke();
      }
    }
  }
  if (o.ball) {   // a torn-out joint: the ball of the bone in its socket
    g.fillStyle = 'rgba(40,4,8,0.7)'; g.beginPath(); g.arc(x, y, o.ball * 1.35, 0, TAU); g.fill();
    g.fillStyle = ANAT.bone; g.strokeStyle = ANAT.boneS; g.lineWidth = 0.003; g.beginPath(); g.arc(x, y, o.ball, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(x - o.ball * 0.3, y + o.ball * 0.3, o.ball * 0.3, 0, TAU); g.fill();
  }
  g.restore();
  if (burnt) { g.strokeStyle = ANAT.ember; g.lineWidth = 0.003; shapePath(g, pts, x, y, 0.9); g.stroke(); }
  // the wound channel
  if (o.core) { g.fillStyle = ANAT.core; shapePath(g, pts, x, y, o.core); g.fill(); }
  // a wet glint
  if (w.r > 0.012 && !burnt) {
    g.strokeStyle = 'rgba(255,215,215,0.4)'; g.lineWidth = 0.0025;
    g.beginPath(); g.arc(x - w.r * 0.15, y + w.r * 0.1, w.r * 0.5, 2.0, 2.9); g.stroke();
  }
}

/* ---------------------------------------------------------- torn ends */
/* a stump on the end of a part: the edge it sits on, its frame and size */
function stumpFrame(p, w) {
  const d = p.d, ex = d.hw - Math.abs(w.lx), ey = d.hh - Math.abs(w.ly);
  const sw = Math.min(w.sw || w.r * 1.15, (ey <= ex ? d.hw : d.hh));
  if (ey < 0.035 && ey <= ex) { const s = w.ly >= 0 ? 1 : -1; return { E: [w.lx, s * d.hh], o: [0, s], u: [s, 0], sw }; }
  if (ex < 0.035) { const s = w.lx >= 0 ? 1 : -1; return { E: [s * d.hw, w.ly], o: [s, 0], u: [0, -s], sw }; }
  return null;
}
function stumpBone(p, w, F, f) {
  // a waist cut shows the spine at the back; a limb shows its own bone; a parent shows the child's bone in the middle
  const torso = (n) => n === 'chest' || n === 'abdomen';
  if (torso(p.n) && !torso(w.other || '')) return [0, Math.max(0.03, F.sw * 0.42)];
  const [bx, bw] = boneAt(p, f);
  const a = (bx - F.E[0]) * F.u[0];
  if (!w.parentSide || torso(p.n)) return [F.o[0] ? 0 : a, bw];
  return [0, Math.max(0.022, F.sw * 0.45)];
}
/* inside the part (drawn into the damage image, clipped to the part) */
function drawStumpFace(g, p, w, f) {
  const F = stumpFrame(p, w);
  if (!F) {   // a joint torn out of the middle of a part (an arm off the chest)
    const sw = w.sw || w.r * 1.15;
    const fake = { lx: w.lx, ly: w.ly, r: sw * 1.1, type: 'socket', seed: wSeed(w), burnt: w.cut };
    if (w.ice) { g.fillStyle = ANAT.ice; g.beginPath(); g.arc(w.lx, w.ly, sw, 0, TAU); g.fill(); g.fillStyle = ANAT.iceL; g.beginPath(); g.arc(w.lx, w.ly, sw * 0.45, 0, TAU); g.fill(); return; }
    openWound(g, p, fake, f, { ball: sw * 0.38 });
    return;
  }
  const rnd = srng(wSeed(w)), { E, o, u, sw } = F;
  const P = (a, b) => [E[0] + u[0] * a + o[0] * b, E[1] + u[1] * a + o[1] * b];
  const D = 0.026 + sw * 0.22;
  // the jagged line where the skin tore, a little way back from the end
  const jag = [];
  for (let a = sw + 0.006; a > -sw - 0.006; a -= 0.011) jag.push([a, -D + (rnd() - 0.5) * (w.cut || w.ice ? 0.004 : 0.018)]);
  jag.push([-sw - 0.006, -D]);
  const band = (shift) => {
    g.beginPath();
    let q = P(-sw - 0.006, 0.03); g.moveTo(q[0], q[1]); q = P(sw + 0.006, 0.03); g.lineTo(q[0], q[1]);
    for (const [a, b] of jag) { q = P(a, b - shift); g.lineTo(q[0], q[1]); }
    g.closePath();
  };
  if (w.ice) {
    g.fillStyle = ANAT.ice; band(0); g.fill();
    g.fillStyle = ANAT.iceL; band(-D * 0.5); g.fill();
    return;
  }
  if (!w.cut) blob(g, E[0] - o[0] * D, E[1] - o[1] * D, sw * 1.2, sw * 1.2, '112,14,22', 0.45);
  g.fillStyle = w.cut ? 'rgba(40,28,22,0.95)' : ANAT.edge; band(0.007); g.fill();
  g.fillStyle = w.cut ? ANAT.char : ANAT.lip; band(0.003); g.fill();
  g.fillStyle = w.cut ? '#4a2a1c' : ANAT.fat; band(0); g.fill();
  g.save();
  band(-0.005); g.clip();
  const c = P(0, -D / 2);
  g.fillStyle = w.cut ? '#3a1810' : ANAT.flesh; g.fillRect(c[0] - sw * 2, c[1] - sw * 2, sw * 4, sw * 4);
  if (!w.cut) {
    g.strokeStyle = ANAT.fiber; g.lineWidth = 0.0022; g.beginPath();
    for (let a = -sw; a <= sw; a += 0.0065) { const q0 = P(a, -D), q1 = P(a + 0.002, 0.01); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); }
    g.stroke();
    // the cut face is darker and wetter right at the end
    const q0 = P(0, -D), q1 = P(0, 0), gr = g.createLinearGradient(q0[0], q0[1], q1[0], q1[1]);
    gr.addColorStop(0, 'rgba(60,4,10,0)'); gr.addColorStop(1, 'rgba(60,4,10,0.55)');
    g.fillStyle = gr; g.fillRect(c[0] - sw * 2, c[1] - sw * 2, sw * 4, sw * 4);
  }
  // the bone running out to the end
  const [ba, bw] = stumpBone(p, w, F, f);
  g.fillStyle = w.cut ? '#5a4a3c' : ANAT.bone; g.strokeStyle = ANAT.boneS; g.lineWidth = 0.003;
  const b0 = P(ba - bw / 2, -D - 0.01), b1 = P(ba + bw / 2, 0.01);
  g.beginPath(); g.rect(Math.min(b0[0], b1[0]), Math.min(b0[1], b1[1]), Math.abs(b1[0] - b0[0]), Math.abs(b1[1] - b0[1])); g.fill(); g.stroke();
  g.restore();
  if (w.cut) { g.strokeStyle = ANAT.ember; g.lineWidth = 0.004; const q0 = P(-sw, -0.003), q1 = P(sw, -0.003); g.beginPath(); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); g.stroke(); }
}
/* outside the outline: flaps of skin and flesh hanging off the end, and the broken bone */
function drawStumpOverlay(ctx, p, w, f, skin) {
  const F = stumpFrame(p, w);
  if (!F) return;
  const rnd = srng(wSeed(w) + 0.25), { E, o, u, sw } = F;
  const P = (a, b) => [E[0] + u[0] * a + o[0] * b, E[1] + u[1] * a + o[1] * b];
  const poly = (pts, fill, stroke, lw = 0.0025) => {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };
  if (w.ice) {
    // a glassy break: the end is chipped, no flaps
    const pts = [P(-sw, -0.006)];
    for (let a = -sw; a <= sw + 1e-6; a += sw / 3) pts.push(P(a, rnd() * 0.012));
    pts.push(P(sw, -0.006));
    poly(pts, ANAT.ice, 'rgba(255,255,255,0.8)', 0.003);
    return;
  }
  // a ragged rim over the straight outline
  const rim = [P(-sw - 0.004, -0.007)];
  for (let a = -sw - 0.004; a <= sw + 0.004; a += 0.008) rim.push(P(a, w.cut ? 0.001 : rnd() * 0.009 - 0.001));
  rim.push(P(sw + 0.004, -0.007));
  poly(rim, w.cut ? ANAT.char : ANAT.flesh, w.cut ? ANAT.ember : ANAT.fleshD, 0.0025);
  if (!w.cut) {
    // flaps: a couple of skin, a few of flesh
    const nf = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < nf; i++) {
      const a = (rnd() * 2 - 1) * sw * 0.9, wd = rand2(rnd, 0.006, 0.013), l = rand2(rnd, 0.01, 0.028), lean = (rnd() - 0.5) * 0.014;
      const isSkin = i < 2 && rnd() < 0.7;
      poly([P(a - wd, -0.004), P(a + lean - wd * 0.2, l), P(a + lean + wd * 0.3, l * 0.85), P(a + wd, -0.004)], isSkin ? skin : (i % 2 ? ANAT.fleshL : ANAT.flesh), isSkin ? 'rgba(20,20,24,0.8)' : ANAT.fleshD, 0.0022);
    }
  }
  // the bone: broken off jagged, or sawn flat and charred by a blade of energy
  const [ba, bw] = stumpBone(p, w, F, f);
  const L = w.cut ? 0.004 : 0.016 + rnd() * 0.02;
  const tip = w.cut ? [P(ba - bw / 2, L), P(ba + bw / 2, L)]
    : [P(ba - bw / 2, L * 0.75), P(ba - bw / 4, L), P(ba, L * 0.7), P(ba + bw / 5, L * 0.95), P(ba + bw / 2, L * 0.6)];
  poly([P(ba - bw / 2, -0.012), ...tip, P(ba + bw / 2, -0.012)], w.cut ? '#5a4a3c' : ANAT.bone, ANAT.boneS, 0.003);
  if (!w.cut) {
    const m = P(ba, L * 0.45);
    ctx.fillStyle = ANAT.marrow; ctx.beginPath(); ctx.ellipse(m[0], m[1], bw * 0.22 * (o[0] ? 1.6 : 1), bw * 0.22 * (o[1] ? 1.6 : 1), 0, 0, TAU); ctx.fill();
  }
}

/* ---------------------------------------------------------- per wound */
function drawWound(g, w, p, f) {
  switch (w.type) {
    case 'entry': openWound(g, p, w, f, { core: 0.42 }); break;
    case 'exit': openWound(g, p, w, f, { core: 0.3, deep: w.r > 0.029 }); break;
    case 'cut': openWound(g, p, w, f, { deep: w.r > 0.05 && !w.burnt }); break;
    case 'stab': openWound(g, p, w, f, { core: 0.5 }); break;
    case 'tear': openWound(g, p, w, f, { deep: w.r > 0.038 }); break;
    case 'compound': openWound(g, p, w, f, { deep: true }); break;
    case 'pepper': {
      const rnd = srng(wSeed(w));
      blob(g, w.lx, w.ly, w.r * 1.4, w.r * 1.3, '50,40,44', 0.4);
      for (let i = 0; i < 5; i++) {
        const a = rnd() * TAU, d = w.r * rand2(rnd, 0.2, 0.9), x = w.lx + Math.cos(a) * d, y = w.ly + Math.sin(a) * d, r = w.r * rand2(rnd, 0.16, 0.28);
        g.fillStyle = ANAT.edge; g.beginPath(); g.arc(x, y, r * 1.35, 0, TAU); g.fill();
        g.fillStyle = ANAT.flesh; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        g.fillStyle = ANAT.core; g.beginPath(); g.arc(x, y, r * 0.5, 0, TAU); g.fill();
      }
      break;
    }
    case 'stump': drawStumpFace(g, p, w, f); break;
  }
}

/* ---------------------------------------------------------- model detail */
const DetailSprites = {};
function seam(g, x0, y0, x1, y1) {
  g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 0.0035; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.09)'; g.lineWidth = 0.0025; g.beginPath(); g.moveTo(x0, y0 - 0.003); g.lineTo(x1, y1 - 0.003); g.stroke();
}
function screw(g, x, y, r) {
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.arc(x, y, r * 0.62, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = r * 0.3; g.beginPath(); g.moveTo(x - r * 0.45, y + r * 0.2); g.lineTo(x + r * 0.45, y - r * 0.2); g.stroke();
}
function hinge(g, x, y, r) {
  g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.003; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 0.0025; g.beginPath(); g.arc(x, y, r * 0.78, 2.2, 3.9); g.stroke();
  screw(g, x, y, r * 0.38);
}
function drawDetail(g, n, d, f) {
  const hw = d.hw, hh = d.hh;
  if (n === 'chest') {
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(-hw, hh - 0.024, hw * 2, 0.024);         // collar
    seam(g, -hw, hh - 0.024, hw, hh - 0.024);
    g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 0.0035;                               // chest plate
    g.beginPath(); roundRectPath(g, f > 0 ? -0.01 : -0.15, -0.1, 0.16, 0.17, 0.02); g.stroke();
    for (const [x, y] of [[0.005, -0.085], [0.135, -0.085], [0.005, 0.055], [0.135, 0.055]]) screw(g, f * x, y, 0.008);
    seam(g, -hw, -0.125, hw, -0.125);
    seam(g, -f * (hw - 0.03), -hh + 0.01, -f * (hw - 0.03), hh - 0.03);                    // back seam
  } else if (n === 'abdomen') {
    seam(g, -hw, hh - 0.014, hw, hh - 0.014);
    g.fillStyle = 'rgba(0,0,0,0.17)'; g.fillRect(-hw, -hh, hw * 2, 0.036);                  // belt
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(f * 0.075 - 0.018, -hh + 0.006, 0.036, 0.024);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.003; g.strokeRect(f * 0.075 - 0.018, -hh + 0.006, 0.036, 0.024);
    seam(g, f * 0.04, -hh + 0.05, f * 0.04, hh - 0.04);
  } else if (n === 'head') {
    seam(g, -hw, -hh + 0.016, hw, -hh + 0.016);                                             // neck ring
    seam(g, f * 0.012, -0.072, f * (hw - 0.002), -0.072);                                  // jaw
    seam(g, -hw, 0.088, hw, 0.088);                                                         // cap
    g.fillStyle = 'rgba(255,255,255,0.09)'; g.fillRect(f > 0 ? 0.03 : -0.1, 0.055, 0.07, 0.014);   // brow
    screw(g, -f * 0.015, 0.088, 0.007);
  } else if (n.startsWith('uarm')) {
    seam(g, -hw, hh - 0.05, hw, hh - 0.05);
    hinge(g, 0, hh - 0.034, hw * 0.55);
  } else if (n.startsWith('larm')) {
    hinge(g, 0, hh - 0.03, hw * 0.55);
    seam(g, -hw, -hh + 0.075, hw, -hh + 0.075);                                             // wrist
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.003; g.beginPath();
    for (const x of [-0.35, 0, 0.35]) { g.moveTo(x * hw, -hh); g.lineTo(x * hw, -hh + 0.045); }
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.ellipse(f * hw * 0.62, -hh + 0.05, hw * 0.3, 0.022, 0, 0, TAU); g.fill();   // thumb
  } else if (n.startsWith('thigh')) {
    hinge(g, 0, hh - 0.04, hw * 0.48);
    seam(g, -hw, -hh + 0.05, hw, -hh + 0.05);
  } else if (n.startsWith('shin')) {
    hinge(g, 0, hh - 0.032, hw * 0.5);
    g.fillStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); roundRectPath(g, f > 0 ? hw * 0.1 : -hw, hh - 0.1, hw * 0.9, 0.09, 0.015); g.fill();   // knee pad
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 0.003; g.stroke();
    seam(g, f * hw * 0.45, -hh + 0.04, f * hw * 0.45, hh - 0.11);
    seam(g, -hw, -hh + 0.032, hw, -hh + 0.032);
  } else if (n.startsWith('foot')) {
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(-hw, -hh, hw * 2, 0.014);           // sole
    g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 0.003; g.beginPath();
    for (const x of [0.0, 0.025, 0.05]) { g.moveTo(f * x, hh - 0.004); g.lineTo(f * (x + 0.012), hh - 0.016); }
    g.stroke();
    seam(g, f * (hw - 0.05), -hh + 0.014, f * (hw - 0.05), hh);                             // toe cap
  }
}
/* one sprite per part shape, side and zoom, shared by every dummy */
function drawPartDetail(ctx, p, f) {
  const d = p.d;
  const S = Math.min(768, Math.max(96, Math.round(Cam.z * (R.dpr || 1) * 1.5 / 48) * 48));
  const key = p.n + '|' + f + '|' + S;
  const hw = d.hw + 0.01, hh = d.hh + 0.01;
  let cv = DetailSprites[key];
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = Math.ceil(hw * 2 * S); cv.height = Math.ceil(hh * 2 * S);
    const g = cv.getContext('2d');
    g.setTransform(S, 0, 0, S, hw * S, hh * S);
    drawDetail(g, p.n, d, f);
    DetailSprites[key] = cv;
  }
  ctx.drawImage(cv, -hw, -hh, hw * 2, hh * 2);
}
