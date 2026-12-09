'use strict';
/* ============================================================
   Dummy anatomy: what is under the vinyl, and the model's detail
   - every part has its own bones in the right place (humerus, radius and ulna,
     femur, tibia and fibula, ribs and spine, pelvis, skull); flesh.js uses them
     to decide which destroyed cells show bone
   - the body's shape: a goofy, toy-like dummy (bean head, barrel chest, sausage
     limbs, mitten hands, clown boots), not a person
   - the static detail (seams, ball joints, screws, bellows, knee pads, boots) is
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

/* ---------------------------------------------------------- torn ends */
/* a stump on the end of a part: the edge it sits on, its frame and size */
function stumpFrame(p, w) {
  const d = p.d, ex = d.hw - Math.abs(w.lx), ey = d.hh - Math.abs(w.ly);
  const sw = Math.min(w.sw || w.r * 1.15, (ey <= ex ? d.hw : d.hh));
  if (ey < 0.035 && ey <= ex) { const s = w.ly >= 0 ? 1 : -1; return { E: [w.lx, s * d.hh], o: [0, s], u: [s, 0], sw }; }
  if (ex < 0.035) { const s = w.lx >= 0 ? 1 : -1; return { E: [s * d.hw, w.ly], o: [s, 0], u: [0, -s], sw }; }
  return null;
}
/* ---------------------------------------------------------- the body's shape */
/* A goofy crash-test dummy rather than a person: a big bean of a head on a stubby
   neck, a barrel chest, a bucket pelvis, sausage limbs with ball joints, mitten hands
   and clown boots. No nose, lips or muscles. Shapes are written facing +x and mirrored
   by f, then cached per part and side. They reach a little past the physics box, so
   every part's damage grid is padded to cover them (partExt). */
const PAD_X = 0.035, PAD_Y = 0.07;
const partExt = (d) => [d.hw + PAD_X, d.hh + PAD_Y];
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
    // a sausage: a round cap on each joint, sides swelling a touch front (bf) and back (bb)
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
  if (n === 'head') {                                   // a big bean on a stubby neck
    k.m(-0.034, -0.168); k.l(0.03, -0.168); k.l(0.03, -0.104);
    k.c(0.078, -0.108, 0.11, -0.075, 0.11, -0.005);
    k.c(0.11, 0.085, 0.064, 0.132, 0.0, 0.132);
    k.c(-0.066, 0.132, -0.112, 0.085, -0.112, -0.005);
    k.c(-0.112, -0.07, -0.08, -0.104, -0.034, -0.104);
    k.z();
  } else if (n === 'chest') {                           // barrel with round shoulders
    k.m(-0.125, -0.172); k.l(0.12, -0.172);
    k.c(0.165, -0.165, 0.18, -0.08, 0.178, 0.0);
    k.c(0.176, 0.1, 0.16, 0.158, 0.1, 0.174);
    k.l(-0.1, 0.174);
    k.c(-0.16, 0.158, -0.176, 0.1, -0.176, 0.0);
    k.c(-0.178, -0.08, -0.165, -0.165, -0.125, -0.172);
    k.z();
  } else if (n === 'abdomen') {                         // bucket pelvis
    k.m(-0.122, 0.138); k.l(0.122, 0.138);
    k.c(0.14, 0.08, 0.158, 0.0, 0.156, -0.06);
    k.c(0.152, -0.12, 0.12, -0.146, 0.07, -0.146);
    k.l(-0.07, -0.146);
    k.c(-0.12, -0.146, -0.152, -0.12, -0.156, -0.06);
    k.c(-0.158, 0.0, -0.14, 0.08, -0.122, 0.138);
    k.z();
  } else if (n.startsWith('uarm')) {
    k.limb(0, 0.15, 0.06, 0, -0.158, 0.05, 0.006, 0.006, 0.4);
  } else if (n.startsWith('larm')) {
    k.limb(0, 0.172, 0.052, 0, -0.08, 0.04, 0.004, 0.004, 0.4);
    // a mitten with a stubby thumb (same winding as the arm, so the two join)
    k.m(0.03, -0.07); k.l(-0.036, -0.07);
    k.q(-0.046, -0.07, -0.046, -0.1);
    k.l(-0.046, -0.165);
    k.c(-0.048, -0.204, 0.048, -0.204, 0.046, -0.165);
    k.l(0.044, -0.138);
    k.q(0.062, -0.142, 0.066, -0.12);
    k.c(0.07, -0.098, 0.052, -0.078, 0.03, -0.07);
    k.z();
  } else if (n.startsWith('thigh')) {
    k.limb(0, 0.222, 0.08, 0, -0.208, 0.064, 0.008, 0.008, 0.4);
  } else if (n.startsWith('shin')) {
    k.limb(0, 0.2, 0.064, 0, -0.205, 0.046, 0.004, 0.01, 0.35);
  } else if (n.startsWith('foot')) {                    // clown boot
    k.m(-0.11, -0.044); k.l(0.1, -0.044);
    k.c(0.145, -0.044, 0.158, -0.012, 0.15, 0.012);
    k.c(0.142, 0.046, 0.09, 0.054, 0.045, 0.04);
    k.q(0.012, 0.032, 0.0, 0.074);
    k.l(-0.104, 0.074);
    k.q(-0.124, 0.04, -0.128, 0.0);
    k.q(-0.13, -0.044, -0.11, -0.044);
    k.z();
  } else if (d.r) {
    P.arc(0, 0, d.r, 0, TAU);
  } else {
    roundRectPath(P, -d.hw, -d.hh, d.hw * 2, d.hh * 2, 0.012);
  }
  return P;
}
function partPath(p, f) {
  const key = p.n + '|' + f;
  return PartPaths[key] || (PartPaths[key] = buildPartPath(p.n, p.d, f));
}

/* ---------------------------------------------------------- model detail */
const DetailSprites = {};
/* a seam pressed into the vinyl: a dark groove with a light lip; pts run x,y then (cx,cy,x,y) curves */
function seamPath(g, pts, dark = 0.24) {
  const run = () => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 4) { if (pts.length - i >= 4) g.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]); else g.lineTo(pts[i], pts[i + 1]); } };
  g.lineCap = 'round';
  g.strokeStyle = `rgba(0,0,0,${dark})`; g.lineWidth = 0.0036; run(); g.stroke();
  g.save(); g.translate(0, -0.003);
  g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 0.0024; run(); g.stroke();
  g.restore();
}
function dScrew(g, x, y, r) {
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.arc(x, y, r * 0.62, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = r * 0.3; g.beginPath(); g.moveTo(x - r * 0.45, y + r * 0.2); g.lineTo(x + r * 0.45, y - r * 0.2); g.stroke();
}
/* a ball joint: a shaded disc with a bolt through it */
function hinge(g, x, y, r) {
  const gr = g.createRadialGradient(x - r * 0.3, y + r * 0.3, 0, x, y, r);
  gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.32)'; g.lineWidth = 0.003; g.stroke();
  dScrew(g, x, y, r * 0.36);
}
/* soft, toy-like volume: lit from the upper front, the back and underside in shade */
function bodyShade(g, n, f, W, H) {
  if (n === 'chest' || n === 'abdomen' || n === 'head') {
    const R = n === 'head' ? 0.15 : 0.23;
    const gr = g.createRadialGradient(f * 0.045, n === 'head' ? 0.05 : 0.06, 0.01, f * 0.015, 0, R);
    gr.addColorStop(0, 'rgba(255,255,255,0.2)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.03)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.09)'); gr.addColorStop(1, 'rgba(0,0,0,0.24)');
    g.fillStyle = gr; g.fillRect(-W, -H, W * 2, H * 2);
  } else {
    const w = n.startsWith('foot') ? 0.15 : 0.08;
    const gr = g.createLinearGradient(-f * w, 0, f * w, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.28)'); gr.addColorStop(0.3, 'rgba(0,0,0,0.07)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.04)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.17)'); gr.addColorStop(0.86, 'rgba(255,255,255,0.03)'); gr.addColorStop(1, 'rgba(0,0,0,0.14)');
    g.fillStyle = gr; g.fillRect(-W, -H, W * 2, H * 2);
  }
  const gv = g.createLinearGradient(0, -H, 0, -H + 0.12);
  gv.addColorStop(0, 'rgba(0,0,0,0.14)'); gv.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gv; g.fillRect(-W, -H, W * 2, H * 2);
}
function drawDetail(g, n, f, W, H) {
  const X = (x) => x * f, S = (pts) => pts.map((v, i) => i % 2 ? v : v * f);
  bodyShade(g, n, f, W, H);
  if (n === 'head') {
    seamPath(g, S([-0.034, -0.128, 0.0, -0.132, 0.03, -0.128]));                           // neck rings
    seamPath(g, S([-0.034, -0.148, 0.0, -0.152, 0.03, -0.148]), 0.16);
    seamPath(g, S([-0.11, 0.03, 0.0, 0.11, 0.108, 0.03]), 0.2);                             // helmet line
    seamPath(g, S([0.02, -0.088, 0.07, -0.1, 0.1, -0.07]), 0.18);                           // puppet jaw
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.ellipse(X(0.05), 0.09, 0.026, 0.012, X(-0.4), 0, TAU); g.fill();   // shine
    dScrew(g, X(-0.07), 0.07, 0.007); dScrew(g, X(0.07), 0.07, 0.006);
  } else if (n === 'chest') {
    seamPath(g, S([-0.08, 0.168, 0.0, 0.13, 0.08, 0.168]));                                // collar
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.beginPath(); roundRectPath(g, f > 0 ? 0.0 : -0.13, -0.075, 0.13, 0.17, 0.03); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 0.0035; g.stroke();                   // chest plate
    for (const [x, y] of [[0.018, -0.058], [0.112, -0.058], [0.018, 0.078], [0.112, 0.078]]) dScrew(g, X(x), y, 0.007);
    for (const y of [-0.105, -0.135]) seamPath(g, S([-0.17, y + 0.01, 0.0, y - 0.012, 0.17, y + 0.01]), 0.16);   // rib bands
    seamPath(g, S([-0.12, -0.16, -0.15, 0.0, -0.11, 0.15]), 0.18);                          // back seam
  } else if (n === 'abdomen') {
    for (let i = 0; i < 3; i++) seamPath(g, S([-0.13, 0.115 - i * 0.026, 0.0, 0.105 - i * 0.026, 0.13, 0.115 - i * 0.026]), 0.2);   // rubber bellows
    g.fillStyle = 'rgba(0,0,0,0.17)'; g.fillRect(-W, -0.05, W * 2, 0.034);                  // belt
    seamPath(g, S([-0.16, -0.016, 0.0, -0.02, 0.16, -0.016]), 0.2);
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(X(0.11) - 0.017, -0.047, 0.034, 0.028);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.003; g.strokeRect(X(0.11) - 0.017, -0.047, 0.034, 0.028);
    seamPath(g, S([0.0, -0.146, 0.06, -0.09, 0.15, -0.075]), 0.16);                         // leg seam
  } else if (n.startsWith('uarm')) {
    hinge(g, 0, 0.15, 0.032);
    seamPath(g, S([-0.054, -0.1, 0.0, -0.108, 0.054, -0.1]), 0.2);
  } else if (n.startsWith('larm')) {
    hinge(g, 0, 0.172, 0.027);
    g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(-W, -H, W * 2, H - 0.07);                  // rubber mitten
    seamPath(g, S([-0.046, -0.072, 0.0, -0.078, 0.046, -0.072]), 0.3);                      // cuff
    seamPath(g, S([-0.044, -0.084, 0.0, -0.09, 0.044, -0.084]), 0.18);
    seamPath(g, S([0.036, -0.136, 0.03, -0.112, 0.042, -0.094]), 0.24);                     // thumb
    seamPath(g, S([-0.02, -0.19, -0.012, -0.17, -0.004, -0.15]), 0.16);
  } else if (n.startsWith('thigh')) {
    hinge(g, 0, 0.222, 0.036);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(X(0.03), -0.17, X(0.03), 0.34);     // side stripe
    seamPath(g, S([-0.07, -0.15, 0.0, -0.158, 0.07, -0.15]), 0.2);
  } else if (n.startsWith('shin')) {
    hinge(g, 0, 0.2, 0.03);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.ellipse(X(0.04), 0.13, 0.026, 0.05, 0, 0, TAU); g.fill();   // knee pad
    g.strokeStyle = 'rgba(0,0,0,0.24)'; g.lineWidth = 0.0032; g.stroke();
    dScrew(g, X(0.044), 0.13, 0.006);
    seamPath(g, S([-0.05, -0.16, 0.0, -0.166, 0.05, -0.16]), 0.2);
  } else if (n.startsWith('foot')) {
    g.fillStyle = 'rgba(20,22,26,0.62)'; g.fillRect(-W, -H, W * 2, H * 2);                   // boot
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(-W, -0.046, W * 2, 0.016);            // sole
    g.fillStyle = 'rgba(255,255,255,0.1)'; g.beginPath(); g.ellipse(X(0.11), 0.02, 0.026, 0.012, X(-0.4), 0, TAU); g.fill();   // toe shine
    seamPath(g, S([0.06, -0.03, 0.05, 0.02, 0.09, 0.044]), 0.45);                           // toe cap
    g.strokeStyle = 'rgba(255,255,255,0.34)'; g.lineWidth = 0.0034; g.lineCap = 'round'; g.beginPath();
    for (const x of [0.0, 0.022]) { g.moveTo(X(x - 0.012), 0.052 - x * 0.5); g.lineTo(X(x + 0.012), 0.04 - x * 0.5); }
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(X(-0.052) - 0.052, 0.062, 0.104, 0.012);   // collar
  }
}
/* one sprite per part shape, side and zoom, shared by every dummy */
function drawPartDetail(ctx, p, f) {
  const S = Math.min(768, Math.max(96, Math.round(Cam.z * (R.dpr || 1) * 1.5 / 48) * 48));
  const key = p.n + '|' + f + '|' + S;
  const [W, H] = partExt(p.d);
  let cv = DetailSprites[key];
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = Math.ceil(W * 2 * S); cv.height = Math.ceil(H * 2 * S);
    const g = cv.getContext('2d');
    g.setTransform(S, 0, 0, S, W * S, H * S);   // row 0 is the bottom of the part, as drawImage lays it in y-up space
    g.clip(partPath(p, f));
    drawDetail(g, p.n, f, W, H);
    DetailSprites[key] = cv;
  }
  ctx.drawImage(cv, -W, -H, W * 2, H * 2);
}
