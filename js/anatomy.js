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
    g.save(); g.scale(0.93, 0.93); g.fill(partPath(p, f)); g.restore();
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
  // the vinyl splits a little way out from a blown-open or ripped wound
  if (!head && !burnt && (w.type === 'exit' || w.type === 'tear') && w.r > 0.014) {
    const rnd = srng(wSeed(w) + 0.33);
    g.strokeStyle = 'rgba(40,10,14,0.55)'; g.lineWidth = 0.0022; g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rnd() * TAU, l = w.r * rand2(rnd, 1.45, 2.1), bend = (rnd() - 0.5) * 0.5;
      g.moveTo(x + Math.cos(a) * w.r, y + Math.sin(a) * w.r);
      g.lineTo(x + Math.cos(a + bend) * (w.r + l) * 0.6, y + Math.sin(a + bend) * (w.r + l) * 0.6);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
    g.stroke();
  }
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
  // a ragged rim across the end, as wide as the limb is there
  const { lo, hi } = rimExtent(p, w, F, f);
  const rim = [P(lo - 0.004, -0.008)];
  for (let a = lo - 0.004; a <= hi + 0.004; a += 0.008) rim.push(P(a, w.cut ? 0.001 : rnd() * 0.009 - 0.001));
  rim.push(P(hi + 0.004, -0.008));
  poly(rim, w.cut ? ANAT.char : ANAT.flesh, w.cut ? ANAT.ember : ANAT.fleshD, 0.0025);
  if (!w.cut) {
    // flaps: a couple of skin, a few of flesh
    const nf = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < nf; i++) {
      const a = lo + (hi - lo) * (0.08 + rnd() * 0.84), wd = rand2(rnd, 0.006, 0.013), l = rand2(rnd, 0.01, 0.028), lean = (rnd() - 0.5) * 0.014;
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

/* ---------------------------------------------------------- the body's shape */
/* Each part is drawn as a shaped silhouette rather than its physics box: rounded joint
   caps centred on the hinges so limbs bend smoothly, muscles that swell and taper, a
   proper head with a face, neck and jaw, a chest and pelvis in profile, hands with a
   thumb and curled fingers, and shoes. Shapes are written facing +x and mirrored by f,
   then cached per part and side. */
const PartPaths = {};
function shapeKit(P, f) {
  const X = (x) => x * f;
  const k = {
    m: (x, y) => P.moveTo(X(x), y),
    l: (x, y) => P.lineTo(X(x), y),
    q: (cx, cy, x, y) => P.quadraticCurveTo(X(cx), cy, X(x), y),
    c: (c1x, c1y, c2x, c2y, x, y) => P.bezierCurveTo(X(c1x), c1y, X(c2x), c2y, X(x), y),
    arc: (cx, cy, r, a0, a1, ccw) => f > 0 ? P.arc(cx, cy, r, a0, a1, ccw) : P.arc(-cx, cy, r, Math.PI - a0, Math.PI - a1, !ccw),
    z: () => P.closePath(),
    circle: (x, y, r) => { P.moveTo(X(x) + r, y); P.arc(X(x), y, r, 0, TAU, f < 0); P.closePath(); },   // same winding as the rest, so it joins rather than cuts a hole
    // a limb: a rounded cap at each hinge, sides bulging front (bf) and back (bb) at height by along the limb
    limb: (x0, y0, r0, x1, y1, r1, bf = 0, bb = 0, by = 0.5) => {
      const yc = y0 + (y1 - y0) * by;
      k.m(x0 + r0, y0); k.arc(x0, y0, r0, 0, Math.PI, false);
      k.q(Math.min(x0 - r0, x1 - r1) - bb * 2, yc, x1 - r1, y1);
      k.arc(x1, y1, r1, Math.PI, TAU, false);
      k.q(Math.max(x0 + r0, x1 + r1) + bf * 2, yc, x0 + r0, y0);
      k.z();
    },
  };
  return k;
}
function buildPartPath(n, d, f) {
  const P = new Path2D(), k = shapeKit(P, f);
  if (n === 'head') {
    k.m(-0.042, -0.162);                                   // back of the neck
    k.q(-0.046, -0.11, -0.058, -0.088);
    k.c(-0.1, -0.06, -0.106, 0.02, -0.096, 0.06);            // back of the skull
    k.c(-0.08, 0.118, -0.02, 0.124, 0.03, 0.118);            // crown
    k.c(0.07, 0.112, 0.092, 0.09, 0.094, 0.052);             // forehead
    k.q(0.099, 0.042, 0.092, 0.032);                         // brow
    k.q(0.088, 0.016, 0.094, 0.006);                         // eye socket
    k.q(0.114, -0.016, 0.1, -0.024);                         // nose
    k.q(0.093, -0.028, 0.094, -0.036);
    k.q(0.099, -0.05, 0.093, -0.06);                         // lips
    k.q(0.089, -0.066, 0.094, -0.074);
    k.c(0.1, -0.096, 0.092, -0.108, 0.07, -0.11);            // chin
    k.q(0.04, -0.112, 0.032, -0.118);                        // under the jaw
    k.q(0.03, -0.14, 0.036, -0.162);                         // throat
    k.z();
  } else if (n === 'chest') {
    k.m(-0.15, -0.172);
    k.c(-0.168, -0.08, -0.176, 0.0, -0.168, 0.06);           // back, over the shoulder blade
    k.c(-0.162, 0.13, -0.13, 0.16, -0.07, 0.176);            // up to the trapezius
    k.q(-0.02, 0.186, 0.03, 0.178);                          // base of the neck
    k.c(0.08, 0.17, 0.11, 0.15, 0.135, 0.12);                // collarbone
    k.c(0.172, 0.08, 0.178, 0.02, 0.164, -0.03);             // chest
    k.q(0.152, -0.07, 0.136, -0.09);                         // under the chest
    k.q(0.128, -0.13, 0.134, -0.172);                        // ribs to the waist
    k.z();
  } else if (n === 'abdomen') {
    k.m(-0.148, 0.14);
    k.q(-0.128, 0.07, -0.13, 0.02);                          // the small of the back
    k.c(-0.134, -0.03, -0.17, -0.06, -0.158, -0.11);         // seat
    k.q(-0.146, -0.142, -0.1, -0.142);
    k.l(0.07, -0.142);                                        // crotch
    k.c(0.12, -0.14, 0.142, -0.1, 0.146, -0.06);             // hip
    k.c(0.154, 0.0, 0.146, 0.08, 0.134, 0.14);               // belly
    k.z();
  } else if (n.startsWith('uarm')) {
    k.limb(0, 0.145, 0.06, 0, -0.162, 0.041, 0.012, 0.01, 0.3);
  } else if (n.startsWith('larm')) {
    k.limb(0, 0.172, 0.045, 0, -0.084, 0.029, 0.004, 0.016, 0.28);
    // hand: palm, fingers curled toward the front, thumb
    k.m(-0.03, -0.08);
    k.q(-0.04, -0.12, -0.036, -0.152);
    k.c(-0.034, -0.18, -0.004, -0.188, 0.022, -0.18);
    k.q(0.042, -0.172, 0.04, -0.152);
    k.q(0.034, -0.142, 0.026, -0.146);
    k.q(0.036, -0.11, 0.028, -0.08);
    k.z();
    k.limb(0.022, -0.096, 0.014, 0.046, -0.132, 0.01, 0.002, 0.002);
  } else if (n.startsWith('thigh')) {
    k.limb(0, 0.19, 0.078, 0, -0.206, 0.053, 0.024, 0.012, 0.35);
  } else if (n.startsWith('shin')) {
    k.limb(0, 0.198, 0.056, 0.004, -0.198, 0.031, 0.004, 0.03, 0.26);
    k.circle(0.038, 0.19, 0.027);                            // kneecap
  } else if (n.startsWith('foot')) {
    k.m(-0.115, -0.042);
    k.l(0.1, -0.042);
    k.q(0.136, -0.042, 0.134, -0.014);                       // toe
    k.q(0.13, 0.012, 0.096, 0.014);
    k.q(0.04, 0.018, 0.004, 0.034);                          // instep
    k.q(-0.012, 0.05, -0.022, 0.066);
    k.l(-0.094, 0.066);                                       // collar
    k.c(-0.11, 0.05, -0.134, 0.02, -0.132, -0.01);           // heel
    k.q(-0.132, -0.042, -0.115, -0.042);
    k.z();
  } else {
    roundRectPath(P, -d.hw, -d.hh, d.hw * 2, d.hh * 2, 0.012);
  }
  return P;
}
function partPath(p, f) {
  const key = p.n + '|' + f;
  return PartPaths[key] || (PartPaths[key] = buildPartPath(p.n, p.d, f));
}
/* the outline's extent along a torn end, so the rim and flaps fit the limb there */
const HitCtx = (() => { try { return document.createElement('canvas').getContext('2d'); } catch (e) { return null; } })();
function rimExtent(p, w, F, f) {
  if (w._rim && w._rim.f === f) return w._rim;
  const path = partPath(p, f), { E, o, u, sw } = F;
  const inside = (a) => HitCtx ? HitCtx.isPointInPath(path, E[0] + u[0] * a - o[0] * 0.008, E[1] + u[1] * a - o[1] * 0.008) : Math.abs(a) < sw;
  let lo = 0, hi = 0;
  while (lo > -sw && inside(lo - 0.004)) lo -= 0.004;
  while (hi < sw && inside(hi + 0.004)) hi += 0.004;
  if (hi - lo < 0.02) { lo = -sw; hi = sw; }
  return (w._rim = { f, lo, hi });
}

/* ---------------------------------------------------------- model detail */
const DetailSprites = {};
function seamPath(g, pts, dark = 0.24) {
  const run = () => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 4) { if (pts.length - i >= 4) g.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]); else g.lineTo(pts[i], pts[i + 1]); } };
  g.lineCap = 'round';
  g.strokeStyle = `rgba(0,0,0,${dark})`; g.lineWidth = 0.0034; run(); g.stroke();
  g.save(); g.translate(0, -0.0028);
  g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 0.0022; run(); g.stroke();
  g.restore();
}
function dScrew(g, x, y, r) {
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.arc(x, y, r * 0.62, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = r * 0.3; g.beginPath(); g.moveTo(x - r * 0.45, y + r * 0.2); g.lineTo(x + r * 0.45, y - r * 0.2); g.stroke();
}
function hinge(g, x, y, r) {
  const gr = g.createRadialGradient(x - r * 0.3, y + r * 0.3, 0, x, y, r);
  gr.addColorStop(0, 'rgba(255,255,255,0.14)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.2)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.32)'; g.lineWidth = 0.003; g.stroke();
  dScrew(g, x, y, r * 0.36);
}
/* soft volume: light from the upper front, the back and underside in shade */
function bodyShade(g, n, d, f, B) {
  const W = B[0], H = B[1];
  if (n === 'chest' || n === 'abdomen' || n === 'head') {
    const gr = g.createRadialGradient(f * 0.05, n === 'head' ? 0.05 : 0.07, 0.01, f * 0.02, 0, n === 'head' ? 0.16 : 0.24);
    gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.02)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.1)'); gr.addColorStop(1, 'rgba(0,0,0,0.26)');
    g.fillStyle = gr; g.fillRect(-W, -H, W * 2, H * 2);
  } else {
    const gr = g.createLinearGradient(-f * W, 0, f * W, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.3)'); gr.addColorStop(0.3, 'rgba(0,0,0,0.08)'); gr.addColorStop(0.52, 'rgba(255,255,255,0.03)');
    gr.addColorStop(0.68, 'rgba(255,255,255,0.15)'); gr.addColorStop(0.85, 'rgba(255,255,255,0.03)'); gr.addColorStop(1, 'rgba(0,0,0,0.14)');
    g.fillStyle = gr; g.fillRect(-W, -H, W * 2, H * 2);
  }
  // the bottom of every part sits a little in shadow
  const gv = g.createLinearGradient(0, -H, 0, H * 0.2);
  gv.addColorStop(0, 'rgba(0,0,0,0.16)'); gv.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gv; g.fillRect(-W, -H, W * 2, H * 2);
}
function drawDetail(g, n, d, f, B) {
  const X = (x) => x * f, S = (pts) => pts.map((v, i) => i % 2 ? v : v * f);
  bodyShade(g, n, d, f, B);
  if (n === 'head') {
    seamPath(g, S([-0.048, -0.128, 0.0, -0.132, 0.038, -0.128]));                         // neck ring
    seamPath(g, S([-0.044, -0.146, 0.0, -0.15, 0.036, -0.146]), 0.16);
    seamPath(g, S([-0.012, -0.03, 0.0, -0.09, 0.05, -0.104]));                             // jaw
    seamPath(g, S([-0.096, 0.05, -0.02, 0.1, 0.07, 0.096]));                               // skull cap
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.ellipse(X(0.088), 0.06, 0.008, 0.02, X(-0.3), 0, TAU); g.fill();   // forehead shine
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.ellipse(X(0.072), 0.02, 0.018, 0.022, 0, 0, TAU); g.fill();             // eye socket
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.ellipse(X(0.1), -0.014, 0.005, 0.008, 0, 0, TAU); g.fill();       // nose shine
    g.fillStyle = 'rgba(0,0,0,0.1)'; g.beginPath(); g.ellipse(X(0.05), -0.06, 0.02, 0.012, 0, 0, TAU); g.fill();               // cheek
    dScrew(g, X(-0.06), 0.085, 0.007);
  } else if (n === 'chest') {
    seamPath(g, S([0.03, 0.176, 0.0, 0.14, -0.07, 0.15]));                                 // collar
    g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 0.0034; g.beginPath(); roundRectPath(g, f > 0 ? 0.0 : -0.128, -0.06, 0.128, 0.15, 0.024); g.stroke();
    for (const [x, y] of [[0.016, -0.045], [0.112, -0.045], [0.016, 0.074], [0.112, 0.074]]) dScrew(g, X(x), y, 0.007);
    for (const y of [-0.098, -0.128, -0.156]) seamPath(g, S([0.02, y + 0.006, 0.08, y - 0.01, 0.134, y + 0.004]), 0.16);    // rib plates
    seamPath(g, S([-0.12, -0.16, -0.146, 0.0, -0.11, 0.15]));                               // shoulder blade
    seamPath(g, S([-0.1, -0.17, -0.1, -0.12, -0.08, -0.06]), 0.14);
  } else if (n === 'abdomen') {
    for (let i = 0; i < 4; i++) seamPath(g, S([-0.14, 0.11 - i * 0.022, 0.0, 0.104 - i * 0.022, 0.14, 0.11 - i * 0.022]), 0.18);   // rubber lumbar bellows
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(-B[0], -0.06, B[0] * 2, 0.034);           // pelvis band
    seamPath(g, S([-0.16, -0.026, 0.0, -0.03, 0.16, -0.026]), 0.2);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(X(0.1) - 0.016, -0.056, 0.032, 0.026);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.003; g.strokeRect(X(0.1) - 0.016, -0.056, 0.032, 0.026);
    seamPath(g, S([0.03, -0.142, 0.07, -0.1, 0.13, -0.08]), 0.18);                         // groin
    seamPath(g, S([-0.07, -0.142, -0.12, -0.11, -0.15, -0.07]), 0.16);                     // seat
  } else if (n.startsWith('uarm')) {
    hinge(g, 0, 0.145, 0.032);
    seamPath(g, S([-0.05, 0.1, 0.0, 0.07, 0.056, 0.1]), 0.18);                             // deltoid
    seamPath(g, S([-0.044, -0.11, 0.0, -0.116, 0.046, -0.11]), 0.18);
  } else if (n.startsWith('larm')) {
    hinge(g, 0, 0.172, 0.026);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(-B[0], -B[1], B[0] * 2, B[1] - 0.084);     // glove
    seamPath(g, S([-0.03, -0.084, 0.0, -0.09, 0.03, -0.084]));                              // wrist
    seamPath(g, S([-0.036, -0.142, 0.0, -0.148, 0.03, -0.142]), 0.2);                       // knuckles
    g.strokeStyle = 'rgba(0,0,0,0.26)'; g.lineWidth = 0.0026; g.lineCap = 'round'; g.beginPath();
    for (const x of [-0.022, -0.008, 0.006, 0.02]) { g.moveTo(X(x), -0.15); g.quadraticCurveTo(X(x + 0.004), -0.172, X(x + 0.012), -0.178); }
    g.stroke();
    seamPath(g, S([0.024, -0.1, 0.04, -0.12, 0.044, -0.13]), 0.2);                          // thumb crease
  } else if (n.startsWith('thigh')) {
    hinge(g, 0, 0.19, 0.036);
    seamPath(g, S([0.06, 0.12, 0.09, -0.02, 0.05, -0.15]), 0.14);                           // quad
    seamPath(g, S([-0.054, -0.17, 0.0, -0.178, 0.054, -0.17]), 0.18);
  } else if (n.startsWith('shin')) {
    hinge(g, 0, 0.198, 0.027);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(X(0.042), 0.196, 0.016, 0, TAU); g.fill();               // kneecap shine
    seamPath(g, S([0.036, 0.14, 0.04, -0.02, 0.03, -0.15]), 0.16);                          // shin
    seamPath(g, S([-0.04, 0.12, -0.075, 0.03, -0.03, -0.12]), 0.12);                        // calf
    seamPath(g, S([-0.031, -0.172, 0.0, -0.178, 0.033, -0.172]), 0.18);
  } else if (n.startsWith('foot')) {
    g.fillStyle = 'rgba(20,22,26,0.6)'; g.fillRect(-B[0], -B[1], B[0] * 2, B[1] * 2);        // shoe
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(-B[0], -0.044, B[0] * 2, 0.014);      // sole
    g.fillStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.ellipse(X(0.1), 0.0, 0.03, 0.012, 0, 0, TAU); g.fill();   // toe shine
    seamPath(g, S([0.07, -0.03, 0.064, 0.0, 0.086, 0.015]), 0.4);                           // toe cap
    seamPath(g, S([-0.096, -0.03, -0.1, 0.02, -0.086, 0.064]), 0.4);                        // heel counter
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 0.003; g.lineCap = 'round'; g.beginPath();
    for (const x of [-0.008, 0.016, 0.04]) { g.moveTo(X(x - 0.01), 0.038 - x * 0.35); g.lineTo(X(x + 0.012), 0.024 - x * 0.35); }
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(X(-0.058) - 0.034, 0.058, 0.068, 0.008);  // collar
  }
}
/* one sprite per part shape, side and zoom, shared by every dummy */
function drawPartDetail(ctx, p, f) {
  const d = p.d;
  const S = Math.min(768, Math.max(96, Math.round(Cam.z * (R.dpr || 1) * 1.5 / 48) * 48));
  const key = p.n + '|' + f + '|' + S;
  const hw = d.hw + 0.06, hh = d.hh + 0.06;
  let cv = DetailSprites[key];
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = Math.ceil(hw * 2 * S); cv.height = Math.ceil(hh * 2 * S);
    const g = cv.getContext('2d');
    g.setTransform(S, 0, 0, S, hw * S, hh * S);
    g.clip(partPath(p, f));
    drawDetail(g, p.n, d, f, [hw, hh]);
    DetailSprites[key] = cv;
  }
  ctx.drawImage(cv, -hw, -hh, hw * 2, hh * 2);
}
/* clip away what is beyond a torn end, so a severed limb ends where it tore */
function clipTornEnds(ctx, p) {
  let any = false;
  for (const w of p.wounds) {
    if (w.type !== 'stump') continue;
    const F = stumpFrame(p, w);
    if (!F) continue;
    if (!any) { ctx.save(); any = true; }
    const { E, o, u } = F, P = (a, b) => [E[0] + u[0] * a + o[0] * b, E[1] + u[1] * a + o[1] * b];
    const q = [P(-2, 0.001), P(2, 0.001), P(2, -2), P(-2, -2)];
    ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]); ctx.closePath(); ctx.clip();
  }
  return any;
}
