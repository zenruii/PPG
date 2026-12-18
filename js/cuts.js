'use strict';
/* ============================================================
   Wounds built into the body
   A wound is not a picture stamped on an unchanging part: it changes the part's shape.
   Each cut is a pair of ragged outlines in part space:
     gone   what is blown or torn away; it is erased from the part, outline included,
            so you see through it to whatever is behind
     flesh  the band around it where the vinyl is torn off and the inside shows:
            red flesh, the part's bones where they run, and in the head the skull and brain
   - a bullet punches a small hole where it enters and tears a bigger, ragged one where it
     leaves; rounds too light to break the bone leave it bridging the hole; heavy rounds blow
     a channel right through
   - a powerful round through the head blows the brain out: a crater through the skull, the
     brain showing in it and bits of brain and skull thrown out
   - blades cut a wedge in from the edge, stabs a narrow slot, blasts bite chunks out of the
     side facing them, hard knocks split the vinyl
   - a limb that comes off ends in a ragged edge with the bone sticking out past the flesh;
     energy blades and frozen breaks leave a clean, flat end
   - a part with more than half of it gone can no longer hold on and falls off
   The part is painted into its own image with the cuts applied, and redrawn only when it
   changes, so a crowd of shot-up dummies stays cheap to draw.
   ============================================================ */
const CUTC = {
  flesh: '#a3283a', fleshD: '#6a1221', raw: '#33040a', lip: '#dcc4ba', bone: '#ece3d2', boneS: '#a3957f',
  brain: '#d98d9c', brainD: '#a24f63', char: '#2b1a14', ember: '#ff8a3a', ice: '#a9d6f0', iceL: '#e6f6ff',
};
const MAX_CUTS = 48;

/* ---------------------------------------------------------- shapes (arrays of [x, y]) */
function cutBlob(cx, cy, r, jag, seed, n = 14, sx = 1, sy = 1, rot = 0) {
  const rnd = srng(seed), pts = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i + (rnd() - 0.5) * 0.5) / n * TAU, rr = r * (1 - jag + rnd() * jag * 2);
    const x = Math.cos(a) * rr * sx, y = Math.sin(a) * rr * sy;
    pts.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return pts;
}
/* a ragged channel from a to b, w wide either side */
function cutCapsule(ax, ay, bx, by, w, jag, seed) {
  const rnd = srng(seed), dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-6;
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux, m = Math.max(2, Math.ceil(L / 0.012)), pts = [];
  const J = () => w * (1 - jag + rnd() * jag * 2);
  const P = (x, y, dx2, dy2, k) => pts.push([x + dx2 * k, y + dy2 * k]);
  for (let i = 0; i <= m; i++) { const t = i / m * L; P(ax + ux * t, ay + uy * t, nx, ny, J()); }
  for (const th of [0.25, 0.5, 0.75]) { const a = th * Math.PI; P(bx, by, nx * Math.cos(a) + ux * Math.sin(a), ny * Math.cos(a) + uy * Math.sin(a), J()); }
  for (let i = m; i >= 0; i--) { const t = i / m * L; P(ax + ux * t, ay + uy * t, -nx, -ny, J()); }
  for (const th of [0.25, 0.5, 0.75]) { const a = th * Math.PI; P(ax, ay, -nx * Math.cos(a) - ux * Math.sin(a), -ny * Math.cos(a) - uy * Math.sin(a), J()); }
  return pts;
}
/* a wedge cut in from the surface point a along v (unit, inward), W wide at the surface, D deep */
function cutWedge(ax, ay, vx, vy, W, D, jag, seed) {
  const rnd = srng(seed), tx = -vy, ty = vx, pts = [], J = (k) => k * (1 - jag + rnd() * jag * 2);
  const out = 0.03;
  pts.push([ax - vx * out + tx * W / 2, ay - vy * out + ty * W / 2]);
  for (let i = 0; i <= 4; i++) { const k = i / 4, d = D * k, w = W / 2 * (1 - k * 0.9); pts.push([ax + vx * d + tx * J(w), ay + vy * d + ty * J(w)]); }
  for (let i = 4; i >= 0; i--) { const k = i / 4, d = D * k, w = W / 2 * (1 - k * 0.9); pts.push([ax + vx * d - tx * J(w), ay + vy * d - ty * J(w)]); }
  pts.push([ax - vx * out - tx * W / 2, ay - vy * out - ty * W / 2]);
  return pts;
}
/* a torn end: the tear line wanders across the part, everything past it is gone */
function cutTear(F, A, depth, jagAmp, seed, beyond = 0.4) {
  const { E, o, u } = F, rnd = srng(seed), pts = [], m = Math.max(6, Math.ceil(A * 2 / 0.008));
  for (let i = 0; i <= m; i++) {
    const a = -A + i / m * A * 2, t = -depth - (0.5 + 0.5 * Math.sin(a * 60 + seed * 9)) * jagAmp * 0.6 - rnd() * rnd() * jagAmp * 1.4;
    pts.push([E[0] + u[0] * a + o[0] * t, E[1] + u[1] * a + o[1] * t]);
  }
  pts.push([E[0] + u[0] * A + o[0] * beyond, E[1] + u[1] * A + o[1] * beyond]);
  pts.push([E[0] - u[0] * A + o[0] * beyond, E[1] - u[1] * A + o[1] * beyond]);
  return pts;
}
function cutPath(pts) {
  const P = new Path2D();
  P.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) P.lineTo(pts[i][0], pts[i][1]);
  P.closePath();
  return P;
}
function inPoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/* ---------------------------------------------------------- adding cuts */
const CutHit = (() => { try { return document.createElement('canvas').getContext('2d'); } catch (e) { return null; } })();
/* c: { gone, flesh, keepBone, brain, flag: 'burnt'|'ice', stub: { x, y, ox, oy, w } } */
function addCut(ent, p, c, o = {}) {
  if (!p || p.body._dead) return;
  if (!p.cuts) p.cuts = [];
  if (p.cuts.length >= MAX_CUTS && !o.force) return;
  c.gonePath = c.gone ? cutPath(c.gone) : null;
  c.fleshPath = c.flesh ? cutPath(c.flesh) : null;
  p.cuts.push(c);
  p.cutVer = (p.cutVer || 0) + 1;
  if (c.gone && !o.noSever) checkFallOff(ent, p);
}
/* too little left to hold together: it comes away */
function checkFallOff(ent, p) {
  if (!p.joint || p.joint._dead || !p.d.sever || !CutHit) return;
  const [W, H] = partExt(p.d), path = partPath(p, ent.f);
  let all = 0, gone = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 16; j++) {
    const x = -W + (i + 0.5) / 12 * W * 2, y = -H + (j + 0.5) / 16 * H * 2;
    if (!CutHit.isPointInPath(path, x, y)) continue;
    all++;
    if (p.cuts.some((c) => c.gone && inPoly(c.gone, x, y))) gone++;
  }
  p.goneFrac = gone / (all || 1);
  if (p.goneFrac > 0.5) defer(() => { if (!p.body._dead && !p.detached) ent.sever(p); });
}
function mirrorCuts(p) {
  if (!p.cuts) return;
  const M = (pts) => pts && pts.forEach((q) => { q[0] = -q[0]; });
  for (const c of p.cuts) {
    M(c.gone); M(c.flesh);
    if (c.stub) { c.stub.x = -c.stub.x; c.stub.ox = -c.stub.ox; }
    c.gonePath = c.gone ? cutPath(c.gone) : null;
    c.fleshPath = c.flesh ? cutPath(c.flesh) : null;
  }
  p.cutVer = (p.cutVer || 0) + 1;
}

/* a torn end on a part */
function stumpCut(ent, p, w) {
  const F = stumpFrame(p, w), seed = (w.seed || 0.5) * 100;
  const flag = w.ice ? 'ice' : w.cut ? 'burnt' : null, clean = !!(w.ice || w.cut);
  if (!F) {   // a joint torn out of the middle of a part: an open socket with the ball of the bone in it
    const sw = w.sw || w.r * 1.15;
    addCut(ent, p, { flesh: cutBlob(w.lx, w.ly, sw * 1.2, 0.25, seed, 16), socket: [w.lx, w.ly, sw * 0.42], flag }, { force: true, noSever: true });
    return;
  }
  const A = w.parentSide ? (w.sw || 0.05) * 1.15 : 0.4;
  const jag = clean ? 0.004 : 0.022, depth = clean ? 0.004 : 0.008;
  const gone = cutTear(F, A, depth, jag, seed);
  const flesh = cutTear(F, A + 0.004, depth + (clean ? 0.012 : 0.022), jag * 1.2, seed + 3);
  // the main bone, sticking out past the torn flesh (a clean cut leaves it flush)
  let stub = null;
  const [bx, bw] = p.n === 'chest' && F.o[1] > 0 ? [0, 0.035] : boneAt(p, ent.f);
  if (F.o[0] === 0 && (p.kind === 'arm' || p.kind === 'leg' || p.n === 'head' || p.n === 'chest' || p.n === 'abdomen')) {
    stub = { x: bx, y: F.E[1] - F.o[1] * 0.03, ox: 0, oy: F.o[1], w: Math.max(0.014, bw * 0.75), len: clean ? 0.03 : 0.03 + 0.012 + (w.seed || 0.5) * 0.018, clean };
  }
  addCut(ent, p, { gone, flesh, flag, stub }, { force: true, noSever: true });
}

/* ---------------------------------------------------------- drawing */
function fleshFill(g, c, head) {
  if (c.flag === 'ice') return CUTC.ice;
  if (c.flag === 'burnt') return CUTC.char;
  return head ? '#b85566' : CUTC.flesh;
}
function brainFolds(g, s) {
  g.strokeStyle = CUTC.brainD; g.lineWidth = 0.0035; g.lineCap = 'round';
  const rnd = srng(s);
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const x = -0.08 + rnd() * 0.16, y = -0.06 + rnd() * 0.16, r = 0.01 + rnd() * 0.012;
    g.moveTo(x - r, y); g.quadraticCurveTo(x - r * 0.3, y + r * 1.4, x, y); g.quadraticCurveTo(x + r * 0.4, y - r * 1.3, x + r, y);
  }
  g.stroke();
}
/* the inside of the part, as seen through the cuts */
function drawInside(g, p, f, c) {
  const head = p.n === 'head';
  if (head) {
    // scalp, then the skull shell, then the brain
    g.fillStyle = CUTC.bone; g.fill(partPath(p, f));
    g.save(); g.translate(0, 0.02); g.scale(0.78, 0.71);
    g.fillStyle = c.flag === 'burnt' ? CUTC.char : c.flag === 'ice' ? CUTC.iceL : CUTC.brain; g.fill(partPath(p, f));
    g.restore();
    if (!c.flag) brainFolds(g, 7);
  } else {
    g.fillStyle = c.flag === 'ice' ? CUTC.iceL : CUTC.bone; g.strokeStyle = CUTC.boneS; g.lineWidth = 0.003;
    drawBonesPlain(g, p, f);
  }
}
/* drawBones with the cut colours */
function drawBonesPlain(g, p, f) {
  const fs = g.fillStyle, ss = g.strokeStyle;
  drawBones(g, p, f);
  g.fillStyle = fs; g.strokeStyle = ss;
}
/* paint the cuts into the part's own image (g is in part space, the part already painted) */
function paintCuts(g, p, f, path) {
  const cuts = p.cuts, head = p.n === 'head';
  g.save(); g.clip(path);
  // 1. the torn band: flesh, the bone or skull and brain under it, and the lip of torn vinyl
  for (const c of cuts) {
    if (!c.fleshPath) continue;
    g.fillStyle = fleshFill(g, c, head); g.fill(c.fleshPath);
    g.save(); g.clip(c.fleshPath);
    drawInside(g, p, f, c);
    // the band nearest the skin stays flesh over the bone (in the head: scalp over the skull)
    g.lineWidth = head ? 0.014 : 0.012; g.strokeStyle = fleshFill(g, c, head); g.stroke(c.fleshPath);
    // and the flesh darkens toward the deepest part of the wound
    if (c.gonePath && !c.flag) { g.lineWidth = 0.016; g.strokeStyle = 'rgba(70,6,18,0.4)'; g.stroke(c.gonePath); }
    g.restore();
    if (c.socket) {
      const [x, y, r] = c.socket;
      g.fillStyle = CUTC.fleshD; g.beginPath(); g.arc(x, y, r * 1.5, 0, TAU); g.fill();
      g.fillStyle = CUTC.bone; g.strokeStyle = CUTC.boneS; g.lineWidth = 0.003; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
    }
    g.lineWidth = 0.005; g.lineJoin = 'round';
    g.strokeStyle = c.flag === 'burnt' ? CUTC.ember : c.flag === 'ice' ? '#e8f6ff' : CUTC.lip; g.stroke(c.fleshPath);
    g.lineJoin = 'miter';
  }
  // 2. the raw edge around what is gone
  for (const c of cuts) {
    if (!c.gonePath) continue;
    g.lineWidth = 0.009; g.lineJoin = 'round';
    g.strokeStyle = c.flag === 'burnt' ? CUTC.ember : c.flag === 'ice' ? CUTC.ice : CUTC.raw; g.stroke(c.gonePath);
  }
  g.lineJoin = 'miter';
  g.restore();
  // 3. erase what is gone, outline and all
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  for (const c of cuts) if (c.gonePath) g.fill(c.gonePath);
  g.globalCompositeOperation = 'source-over';
  // 4. bone the round went past bridges the hole; torn ends have their bone sticking out
  for (const c of cuts) {
    if (c.keepBone && c.gonePath && !head) {
      g.save(); g.clip(path); g.clip(c.gonePath);
      g.fillStyle = CUTC.bone; g.strokeStyle = CUTC.boneS; g.lineWidth = 0.003; drawBonesPlain(g, p, f);
      g.restore();
    }
    if (c.stub) drawStub(g, c.stub, c.flag);
  }
}
/* the broken end of a bone poking out of a torn end */
function drawStub(g, s, flag) {
  const { x, y, oy, w, len, clean } = s, rnd = srng(x * 99 + len * 777);
  const top = y + oy * len;
  g.fillStyle = flag === 'burnt' ? '#5a4a3c' : flag === 'ice' ? CUTC.iceL : CUTC.bone; g.strokeStyle = CUTC.boneS; g.lineWidth = 0.003;
  g.beginPath();
  g.moveTo(x - w / 2, y);
  if (clean) { g.lineTo(x - w / 2, top); g.lineTo(x + w / 2, top); }
  else {   // splintered tip
    g.lineTo(x - w / 2, top - oy * 0.012);
    g.lineTo(x - w * 0.2, top + oy * (0.004 + rnd() * 0.01));
    g.lineTo(x, top - oy * 0.006);
    g.lineTo(x + w * 0.25, top + oy * rnd() * 0.012);
    g.lineTo(x + w / 2, top - oy * 0.014);
  }
  g.lineTo(x + w / 2, y);
  g.closePath(); g.fill(); g.stroke();
  // marrow
  g.fillStyle = flag === 'burnt' ? '#2a1a14' : '#7a2129';
  g.beginPath(); g.ellipse(x, top - oy * 0.008, w * 0.18, 0.004, 0, 0, TAU); g.fill();
}

/* ---------------------------------------------------------- where damage lands */
(() => {
  const P = Dummy.prototype;
  const loc = (p, wp) => { const q = p.body.getLocalPoint(wp); return [q.x, q.y]; };
  const locV = (p, wv) => { const q = p.body.getLocalVector(wv); const l = Math.hypot(q.x, q.y) || 1; return [q.x / l, q.y / l]; };
  const S = () => Math.random() * 1000;

  const bulletHit = P.bulletHit;
  P.bulletHit = function (p, pt, n, dir, dmg, o = {}) {
    const cal = o.caliber || 1, sc = Math.sqrt(cal);
    const a = p.body._dead ? null : loc(p, pt), b = o.exitP && !p.body._dead ? loc(p, o.exitP) : null;
    const r = bulletHit.call(this, p, pt, n, dir, dmg, o);
    if (!a || p.body._dead) return r;
    const heavy = cal >= 2.3, head = p.n === 'head';
    const breaks = heavy || cal >= 1.8 || p.broken;
    // the entry: a small round hole
    const re = 0.0075 * sc;
    addCut(this, p, { gone: cutBlob(a[0], a[1], re, 0.2, S(), 10), flesh: cutBlob(a[0], a[1], re * 2.1, 0.25, S(), 12), keepBone: !breaks });
    if (b) {
      if (head && (cal >= 1.3 || dmg >= 26)) blowBrain(this, p, a, b, cal, o);
      else {
        // the exit: bigger and torn outward
        const rx = 0.012 * sc * (heavy ? 1.5 : 1);
        const [ux, uy] = locV(p, dir);
        addCut(this, p, { gone: cutBlob(b[0] - ux * rx * 0.3, b[1] - uy * rx * 0.3, rx, 0.45, S(), 13, 1.15, 0.9, Math.atan2(uy, ux)),
          flesh: cutBlob(b[0] - ux * rx * 0.5, b[1] - uy * rx * 0.5, rx * 2, 0.35, S(), 15), keepBone: !breaks });
      }
      // heavy rounds blow a channel right through
      if (heavy) addCut(this, p, { gone: cutCapsule(a[0], a[1], b[0], b[1], 0.0045 * cal, 0.35, S()), flesh: cutCapsule(a[0], a[1], b[0], b[1], 0.01 * cal, 0.3, S()) });
      else if (cal >= 1.4) addCut(this, p, { flesh: cutCapsule(a[0], a[1], b[0], b[1], 0.0055 * cal, 0.35, S()) });
    }
    return r;
  };

  /* a round through the head that blows the brain out of the far side */
  function blowBrain(ent, p, a, b, cal, o) {
    const [ux, uy] = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(ux, uy) || 1, dx = ux / L, dy = uy / L;
    // anti-materiel rounds take the whole head apart
    if (cal >= 2.7 && p.joint && !p.joint._dead) { explodeHead(ent, p, b, [dx, dy], cal, o); return; }
    const R = clamp(0.026 + 0.014 * cal, 0.035, 0.068);
    const cx = b[0] - dx * R * 0.35, cy = b[1] - dy * R * 0.35;
    addCut(ent, p, { gone: cutBlob(cx, cy, R, 0.32, S(), 16, 1.1, 0.95, Math.atan2(dy, dx)), flesh: cutBlob(cx - dx * R * 0.4, cy - dy * R * 0.4, R * 1.75, 0.3, S(), 18) });
    if (cal >= 2.3) addCut(ent, p, { gone: cutCapsule(a[0], a[1], b[0], b[1], 0.012 * cal, 0.35, S()), flesh: cutCapsule(a[0], a[1], b[0], b[1], 0.024 * cal, 0.3, S()) }, { noSever: true });
    brainBits(ent, p, b, [dx, dy], cal, o, Math.round(6 + cal * 4));
    if (!ent.brainOut) { ent.brainOut = true; ent.log('Brain blown out'); }
    ent.brain = Math.min(ent.brain, -60);
    if (ent.alive) ent.die('Brain blown out');
  }
  /* the head comes apart: what is left of the neck stays on the shoulders */
  function explodeHead(ent, p, b, d, cal, o) {
    brainBits(ent, p, b, d, cal, o, 26);
    const c = p.body.getPosition();
    gore(c.x, c.y, d[0], d[1] + 0.3, 10, 4);
    debrisBurst(c.x, c.y, d[0], d[1], 10, '#ece3d2', 4.5, 0.03);
    bloodMist(c.x, c.y, d[0], d[1], 14, 3, 2);
    ent.brainOut = true; ent.log('Head blown apart');
    ent.brain = Math.min(ent.brain, -100);
    if (ent.alive) ent.die('Head blown apart');
    defer(() => { if (p.body._dead) return; ent.sever(p); killBody(p.body); });
  }
  function brainBits(ent, p, b, d, cal, o, n) {
    const [dx, dy] = d;
    const w = o.exitP || p.body.getWorldPoint(v2(b[0], b[1])), wd = p.body.getWorldVector(v2(dx, dy));
    for (let i = 0; i < n; i++) {
      const an = Math.atan2(wd.y, wd.x) + rand(-0.5, 0.5), s = rand(2, 6) * Math.min(2, cal);
      addP({ type: 'debris', x: w.x, y: w.y, vx: Math.cos(an) * s, vy: Math.sin(an) * s + 0.8, life: rand(2.5, 5), size: rand(0.014, 0.034),
        color: i % 3 === 2 ? pick(['#ece3d2', '#d8cdb8']) : pick(['#d98d9c', '#c97585', '#e2a2ae', '#b5606f']), rot: rand(0, TAU), w: rand(-14, 14), bloody: true });
    }
    bloodSpray(w.x, w.y, wd.x, wd.y, Math.round(10 * cal), 4.5, 0.4, 1.3);
  }

  const cutHit = P.cutHit;
  P.cutHit = function (p, pt, dir, dmg, o = {}) {
    if (dmg <= 0 || p.body._dead) return cutHit.call(this, p, pt, dir, dmg, o);
    const a = loc(p, pt);
    const r = cutHit.call(this, p, pt, dir, dmg, o);
    if (p.body._dead) return r;
    // a wedge in from the edge toward the middle
    let vx = -a[0], vy = -a[1]; const vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl;
    const D = clamp(dmg * 0.0014, 0.014, 0.075), W = clamp(0.01 + dmg * 0.0003, 0.012, 0.03);
    const flag = o.energy ? 'burnt' : null;
    addCut(this, p, { gone: cutWedge(a[0], a[1], vx, vy, W * (o.energy ? 0.5 : 1), D, 0.25, S()), flesh: cutWedge(a[0], a[1], vx, vy, W * 2.4, D * 1.25, 0.3, S()), flag, keepBone: dmg < 45 });
    return r;
  };

  const stabHit = P.stabHit;
  P.stabHit = function (p, pt, ax, dmg) {
    const a = p.body._dead ? null : loc(p, pt);
    const r = stabHit.call(this, p, pt, ax, dmg);
    if (!a || p.body._dead) return r;
    const [ux, uy] = locV(p, ax), L = clamp(dmg * 0.0012, 0.015, 0.045);
    addCut(this, p, { gone: cutCapsule(a[0], a[1], a[0] + ux * L, a[1] + uy * L, 0.0035, 0.2, S()), flesh: cutCapsule(a[0], a[1], a[0] + ux * L, a[1] + uy * L, 0.009, 0.25, S()), keepBone: true });
    return r;
  };

  const blastHit = P.blastHit;
  P.blastHit = function (p, dmg, k, o) {
    const r = blastHit.call(this, p, dmg, k, o);
    if (p.body._dead || k < 0.15) return r;
    // chunks torn out of the edges, with the vinyl stripped around them
    const d = p.d, n = Math.round(k * 3 + Math.random());
    for (let i = 0; i < n; i++) {
      const side = Math.floor(Math.random() * 4), t = rand(-1, 1);
      const x = side < 2 ? (side ? d.hw : -d.hw) : t * d.hw, y = side < 2 ? t * d.hh : (side === 2 ? d.hh : -d.hh);
      const rh = (0.008 + k * 0.03) * rand(0.6, 1.2);
      addCut(this, p, { gone: cutBlob(x, y, rh, 0.5, S(), 14), flesh: cutBlob(x, y, rh * 1.8, 0.4, S(), 16), keepBone: k < 0.75 });
    }
    for (let i = 0; i < Math.round(k * 3); i++) addCut(this, p, { flesh: cutBlob(rand(-d.hw, d.hw), rand(-d.hh, d.hh), rand(0.006, 0.014), 0.4, S(), 9) });
    if (p.n === 'head' && k > 0.85 && !this.brainOut) blowBrain(this, p, [0, 0], [rand(-1, 1) * d.hw, d.hh * 0.6], 2, {});
    return r;
  };

  const impact = P.impact;
  P.impact = function (p, eff, dv, J, other, pt) {
    const r = impact.call(this, p, eff, dv, J, other, pt);
    if (eff > 17 && pt && !p.body._dead && !(p.detached && p.kind !== 'head')) {
      // the vinyl splits; a hard enough blow tears a piece out
      const [x, y] = loc(p, pt), R = clamp(0.012 + (eff - 17) * 0.002, 0.012, 0.04);
      addCut(this, p, { gone: eff > 26 ? cutBlob(x, y, R * 0.45, 0.5, S(), 10) : null, flesh: cutBlob(x, y, R, 0.45, S(), 12, 1.4, 0.6, rand(0, TAU)), keepBone: true });
    }
    return r;
  };

  const sever = P.sever;
  P.sever = function (p, o = {}) {
    const par = p.parent;
    const ok = sever.call(this, p, o);
    if (!ok) return ok;
    // both torn ends get ragged
    for (const q of [par, p]) {
      if (!q || q.body._dead) continue;
      for (let i = q.wounds.length - 1; i >= 0; i--) if (q.wounds[i].type === 'stump' && !q.wounds[i].carved) { q.wounds[i].carved = true; stumpCut(this, q, q.wounds[i]); break; }
    }
    return ok;
  };

  const addFracture = P.addFracture;
  P.addFracture = function (p, sev) {
    const r = addFracture.call(this, p, sev);
    const fr = p.fracture;
    if (fr && fr.compound) { const x = fr.side * p.d.hw; addCut(this, p, { flesh: cutBlob(x, fr.ly, 0.024, 0.35, S(), 12, 0.8, 1.3), gone: cutBlob(x, fr.ly, 0.007, 0.4, S(), 8) }, { noSever: true }); }
    return r;
  };

  // healing closes the wounds, but a lost limb stays lost
  const heal = P.heal;
  P.heal = function (...a) {
    const r = heal.apply(this, a);
    this.brainOut = false;
    for (const p of this.partList) {
      if (!p.cuts) continue;
      p.cuts = null; p.holedImg = null; p.cutVer = (p.cutVer || 0) + 1;
      for (const w of p.wounds) if (w.type === 'stump') stumpCut(this, p, w);
    }
    return r;
  };
})();
