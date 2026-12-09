'use strict';
/* ============================================================
   Destructible dummies
   Every body part carries a grid of 1 cm cells. Each cell is one of:
     0 skin (the grey vinyl, drawn as before)
     1 flesh (skin torn away)
     2 bone  (flesh torn away where the part's bones run)
     3 gone  (nothing left: the part has a hole or a bite out of it)
   Damage takes cells away where it lands instead of stamping a picture on
   an unchanging part:
   - a bullet bites a notch out of the edge it enters and a bigger one where
     it leaves; heavy rounds blow a channel right through
   - blades cut a gash in from the edge, stabs a narrow slot
   - blasts tear chunks out of the side facing them; crushing blows split the skin
   - a limb that comes off ends in a ragged edge of flesh with bone sticking out
   - a part with most of it destroyed can no longer hold on and falls off
   Gone cells are cut out of the part when it is drawn, so you see through
   the hole to whatever is behind it. Exposed cells are drawn as crisp pixels.
   ============================================================ */
const CELL = 100;                      // cells per metre
const FL_BURNT = 1, FL_ICE = 2;
const BoneMasks = {}, ShapeMasks = {};
const gridSize = (d) => { const [W, H] = partExt(d); return [W, H, Math.ceil(W * 2 * CELL), Math.ceil(H * 2 * CELL)]; };
/* rasterise something drawn in part space onto the part's grid, one byte per cell */
function rasterMask(p, draw, fallback) {
  const [W, H, cols, rows] = gridSize(p.d), m = new Uint8Array(cols * rows);
  try {
    const cv = document.createElement('canvas'); cv.width = cols; cv.height = rows;
    const g = cv.getContext('2d');
    g.setTransform(CELL, 0, 0, CELL, W * CELL, H * CELL);
    draw(g);
    const px = g.getImageData(0, 0, cols, rows).data;
    for (let i = 0; i < cols * rows; i++) m[i] = px[i * 4 + 3] > 110 ? 1 : 0;
  } catch (e) { m.fill(fallback); }
  return m;
}
/* the cells inside the part's outline */
function shapeMask(p, f) {
  const key = p.n + '|' + f;
  return ShapeMasks[key] || (ShapeMasks[key] = rasterMask(p, (g) => { g.fillStyle = '#fff'; g.fill(partPath(p, f)); }, 1));
}
/* the cells where bone runs */
function boneMask(p, f) {
  const key = p.n + '|' + f;
  return BoneMasks[key] || (BoneMasks[key] = rasterMask(p, (g) => {
    if (p.n === 'head') {   // the skull is a shell following the head; inside it is the brain
      g.fillStyle = '#fff'; g.fill(partPath(p, f));
      g.globalCompositeOperation = 'destination-out';
      g.translate(0, 0.02); g.scale(0.8, 0.74); g.fill(partPath(p, f));
    } else drawBones(g, p, f);
  }, 0));
}
const cellNoise = (c, r, s) => { const v = Math.sin(c * 12.9898 + r * 78.233 + s * 37.719) * 43758.5453; return v - Math.floor(v); };

function fleshGrid(p) {
  if (p.grid) return p.grid;
  const [W, H, cols, rows] = gridSize(p.d);
  return (p.grid = { W, H, cols, rows, s: new Uint8Array(cols * rows), fl: new Uint8Array(cols * rows), dirty: true, ver: 1, cv: null, hole: null, gone: 0 });
}
/* visit every cell near a point; fn(localX, localY, noise) returns the level to raise it to */
function carve(ent, p, x0, y0, x1, y1, fn, o = {}) {
  if (!p || p.body._dead) return;
  const G2 = fleshGrid(p), W = G2.W, H = G2.H, bone = boneMask(p, ent.f), ins = shapeMask(p, ent.f), seed = o.seed != null ? o.seed : Math.random() * 100;
  const c0 = Math.max(0, Math.floor((x0 + W) * CELL)), c1 = Math.min(G2.cols - 1, Math.ceil((x1 + W) * CELL));
  const r0 = Math.max(0, Math.floor((y0 + H) * CELL)), r1 = Math.min(G2.rows - 1, Math.ceil((y1 + H) * CELL));
  let changed = false;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    let lvl = fn(-W + (c + 0.5) / CELL, -H + (r + 0.5) / CELL, cellNoise(c, r, seed));
    if (!lvl) continue;
    const i = r * G2.cols + c, isBone = bone[i];
    // just outside the outline: only a real bite breaks the outline there
    if (!ins[i]) { if (lvl >= 2 && G2.s[i] !== 3) { G2.s[i] = 3; changed = true; } continue; }
    if (lvl === 3 && isBone && !o.bone) lvl = 2;        // bone takes more to destroy: it stays, bared
    if (lvl === 2 && !isBone && !o.force) lvl = 1;
    if (o.flag) G2.fl[i] |= o.flag;
    if (lvl > G2.s[i]) { G2.s[i] = lvl; changed = true; }
  }
  if (!changed) return;
  G2.dirty = true; G2.ver++;
  let gone = 0, all = 0; for (let i = 0; i < G2.s.length; i++) if (ins[i]) { all++; if (G2.s[i] === 3) gone++; }
  G2.gone = gone / (all || 1);
  // too little left to hold together: it comes away
  if (G2.gone > 0.5 && p.joint && !p.joint._dead && p.d.sever && !o.noSever) defer(() => { if (!p.body._dead && !p.detached) ent.sever(p); });
}
function carveCircle(ent, p, lx, ly, rHole, rFlesh, o = {}) {
  const R = Math.max(rHole, rFlesh) * 1.25, mid = (rHole + rFlesh) / 2;
  carve(ent, p, lx - R, ly - R, lx + R, ly + R, (x, y, nz) => {
    const dd = Math.hypot(x - lx, y - ly) * (0.78 + nz * 0.44);
    return dd < rHole ? 3 : dd < mid ? 2 : dd < rFlesh ? 1 : 0;
  }, o);
}
function carveLine(ent, p, ax, ay, bx, by, wHole, wFlesh, o = {}) {
  const R = Math.max(wHole, wFlesh) * 1.3, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9, mid = (wHole + wFlesh) / 2;
  carve(ent, p, Math.min(ax, bx) - R, Math.min(ay, by) - R, Math.max(ax, bx) + R, Math.max(ay, by) + R, (x, y, nz) => {
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1);
    const dd = Math.hypot(x - ax - dx * t, y - ay - dy * t) * (0.75 + nz * 0.5);
    return dd < wHole ? 3 : dd < mid ? 2 : dd < wFlesh ? 1 : 0;
  }, o);
}
/* a torn end: everything past a ragged line goes, a band of flesh behind it, the bone left sticking out */
function carveEnd(ent, p, w) {
  const F = stumpFrame(p, w), seed = (w.seed || 0.5) * 100;
  const flag = w.ice ? FL_ICE : w.cut ? FL_BURNT : 0, clean = w.ice || w.cut;
  if (!F) {   // a joint torn out of the middle of a part: an open socket with the ball of the bone in it
    const sw = w.sw || w.r * 1.15;
    carveCircle(ent, p, w.lx, w.ly, 0, sw * 1.25, { flag, seed, noSever: true });
    carve(ent, p, w.lx - sw, w.ly - sw, w.lx + sw, w.ly + sw, (x, y) => Math.hypot(x - w.lx, y - w.ly) < sw * 0.42 ? 2 : 0, { force: true, seed, noSever: true });
    return;
  }
  const { E, o, u } = F, [W, H] = partExt(p.d);
  const across = w.parentSide ? (w.sw || 0.05) * 1.15 : 9;
  carve(ent, p, -W, -H, W, H, (x, y, nz) => {
    const rx = x - E[0], ry = y - E[1], t = rx * o[0] + ry * o[1], a = rx * u[0] + ry * u[1];
    if (Math.abs(a) > across + nz * 0.01) return 0;
    // the tear line wanders: deeper bites in places, shallow in others
    const jag = clean ? 0.004 + nz * 0.004 : 0.006 + (0.5 + 0.5 * Math.sin(a * 140 + seed)) * 0.016 + nz * 0.012;
    if (t > -jag) return nz > 0.3 || clean ? 3 : 2;   // bone survives the tear and sticks out; a few tatters of flesh hang on
    if (t > -jag - (clean ? 0.012 : 0.022 + nz * 0.01)) return 2;
    return 0;
  }, { flag, seed, noSever: true, bone: clean });
}

/* ---------------------------------------------------------- drawing */
function rebuildGrid(p, f) {
  const G2 = p.grid, { cols, rows, s, fl } = G2, ins = shapeMask(p, f);
  if (!G2.cv) { G2.cv = document.createElement('canvas'); G2.cv.width = cols; G2.cv.height = rows; }
  const g = G2.cv.getContext('2d'), img = g.createImageData(cols, rows), px = img.data;
  // outside the outline only a bite counts (it has broken the outline there)
  const at = (c, r) => { if (c < 0 || r < 0 || c >= cols || r >= rows) return -1; const i = r * cols + c; return ins[i] || s[i] === 3 ? s[i] : -1; };
  const head = p.n === 'head';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, v = s[i];
    if (v === 3 || !ins[i]) continue;
    let nearGone = false, nearSkin = false;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(c + dc, r + dr); if (q === 3) nearGone = true; else if (q === 0) nearSkin = true; }
    const nz = cellNoise(c, r, 3.1), k = 0.88 + nz * 0.24;
    let R = 0, Gc = 0, B = 0, A = 255;
    if (v === 0) { if (!nearGone) continue; R = 29; Gc = 31; B = 35; }                       // the outline follows the bite
    else if (fl[i] & FL_ICE) { R = 170; Gc = 214; B = 238; if (v === 2) { R = 232; Gc = 246; B = 255; } }
    else if (fl[i] & FL_BURNT) { R = 46 * k; Gc = 28 * k; B = 22 * k; if (nearGone || nearSkin) { R = 230; Gc = 120; B = 50; } }
    else if (v === 1) {
      if (head) { R = 150 * k; Gc = 70 * k; B = 84 * k; } else { R = 168 * k; Gc = 42 * k; B = 52 * k; }
      if (nearSkin) { R = 214; Gc = 186; B = 176; }                                          // torn vinyl lip
      else if (nearGone) { R = 86; Gc = 10; B = 18; }                                         // the raw edge
      else if (nz > 0.93) { R = 205; Gc = 92; B = 100; }                                      // a wet glint
    } else { R = 236 * k; Gc = 228 * k; B = 212 * k; if (nearGone) { R = 176; Gc = 164; B = 142; } }
    // canvas rows run top-down; the grid's row 0 is the bottom of the part
    const o = ((rows - 1 - r) * cols + c) * 4;
    px[o] = R; px[o + 1] = Gc; px[o + 2] = B; px[o + 3] = A;
  }
  g.putImageData(img, 0, 0);
  // the cut-out: everything except the gone cells, as row runs
  const P = new Path2D(), Q = new Path2D(), W = G2.W, H = G2.H;
  P.rect(-5, -5, 10, 10);
  let any = false;
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      if (s[r * cols + c] !== 3) { c++; continue; }
      const c0 = c; while (c < cols && s[r * cols + c] === 3) c++;
      P.rect(-W + c0 / CELL, -H + r / CELL, (c - c0) / CELL, 1 / CELL);
      Q.rect(-W + c0 / CELL, -H + r / CELL, (c - c0) / CELL, 1 / CELL);
      any = true;
    }
  }
  G2.hole = any ? P : null;      // everything but the gone cells, to clip to (evenodd)
  G2.goneP = any ? Q : null;     // just the gone cells, to erase
  G2.dirty = false;
}
/* the part's grid, brought up to date; null when nothing has been taken out of it */
function holedGrid(p, f) {
  const G2 = p.grid;
  if (!G2) return null;
  if (G2.dirty) rebuildGrid(p, f);
  return G2.goneP ? G2 : null;
}
/* the exposed flesh and bone, as crisp pixels over the skin (drawn into the part's damage image) */
function drawFleshGrid(ctx, p, f) {
  const G2 = p.grid;
  if (!G2) return;
  if (G2.dirty) rebuildGrid(p, f);
  const sm = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.save(); ctx.scale(1, -1);
  ctx.drawImage(G2.cv, -G2.W, -G2.H, G2.cols / CELL, G2.rows / CELL);
  ctx.restore();
  ctx.imageSmoothingEnabled = sm;
}
function mirrorGrid(p) {
  const G2 = p.grid;
  if (!G2) return;
  const { cols, rows } = G2;
  for (const A of [G2.s, G2.fl]) for (let r = 0; r < rows; r++) A.subarray(r * cols, r * cols + cols).reverse();
  G2.dirty = true; G2.ver++;
}

/* ---------------------------------------------------------- where damage lands */
(() => {
  const P = Dummy.prototype;
  const loc = (p, wp) => { const q = p.body.getLocalPoint(wp); return [q.x, q.y]; };
  const locV = (p, wv) => { const q = p.body.getLocalVector(wv); const l = Math.hypot(q.x, q.y) || 1; return [q.x / l, q.y / l]; };

  const bulletHit = P.bulletHit;
  P.bulletHit = function (p, pt, n, dir, dmg, o = {}) {
    const cal = o.caliber || 1, sc = Math.sqrt(cal);
    const a = p.body._dead ? null : loc(p, pt), b = o.exitP && !p.body._dead ? loc(p, o.exitP) : null;
    const r = bulletHit.call(this, p, pt, n, dir, dmg, o);
    if (!a || p.body._dead) return r;
    const heavy = cal >= 2.3, head = p.n === 'head';
    // the entry: a small bite out of the edge
    carveCircle(this, p, a[0], a[1], 0.007 * sc, 0.017 * sc, { bone: heavy });
    if (b) {
      // the exit: bigger and torn outward; a head blows open
      const k = head && cal >= 1.4 ? 1.7 : 1;
      carveCircle(this, p, b[0], b[1], 0.012 * sc * k, 0.026 * sc * k, { bone: cal >= 1.8 });
      // heavy rounds blow a channel right through
      if (heavy) carveLine(this, p, a[0], a[1], b[0], b[1], 0.0042 * cal, 0.009 * cal, { bone: true });
      else if (cal >= 1.4) carveLine(this, p, a[0], a[1], b[0], b[1], 0, 0.006 * cal);
    }
    return r;
  };

  const cutHit = P.cutHit;
  P.cutHit = function (p, pt, dir, dmg, o = {}) {
    if (dmg <= 0 || p.body._dead) return cutHit.call(this, p, pt, dir, dmg, o);
    const a = loc(p, pt), c = [0, 0];
    const r = cutHit.call(this, p, pt, dir, dmg, o);
    if (p.body._dead) return r;
    // a gash in from the edge toward the middle, spreading a little along the swing
    const nx = c[0] - a[0], ny = c[1] - a[1], nl = Math.hypot(nx, ny) || 1;
    const depth = clamp(dmg * 0.0013, 0.012, 0.07), [sx, sy] = locV(p, dir);
    const flag = o.energy ? FL_BURNT : 0;
    carveLine(this, p, a[0], a[1], a[0] + nx / nl * depth, a[1] + ny / nl * depth, 0.0045, 0.012, { flag, bone: dmg > 45 });
    carveLine(this, p, a[0] - sx * 0.012, a[1] - sy * 0.012, a[0] + sx * 0.012, a[1] + sy * 0.012, 0.004, 0.01, { flag });
    return r;
  };

  const stabHit = P.stabHit;
  P.stabHit = function (p, pt, ax, dmg) {
    const a = p.body._dead ? null : loc(p, pt);
    const r = stabHit.call(this, p, pt, ax, dmg);
    if (!a || p.body._dead) return r;
    const [ux, uy] = locV(p, ax), L = clamp(dmg * 0.0012, 0.015, 0.045);
    carveLine(this, p, a[0], a[1], a[0] + ux * L, a[1] + uy * L, 0.0035, 0.01);
    return r;
  };

  const blastHit = P.blastHit;
  P.blastHit = function (p, dmg, k, o) {
    const r = blastHit.call(this, p, dmg, k, o);
    if (p.body._dead || k < 0.15) return r;
    // chunks torn out of the edges, specks of skin stripped around them
    const d = p.d, n = Math.round(k * 4 + Math.random());   // (the box edges sit on or near the outline)
    for (let i = 0; i < n; i++) {
      const side = Math.floor(Math.random() * 4), t = rand(-1, 1);
      const x = side < 2 ? (side ? d.hw : -d.hw) : t * d.hw, y = side < 2 ? t * d.hh : (side === 2 ? d.hh : -d.hh);
      const rh = (0.006 + k * 0.03) * rand(0.6, 1.2);
      carveCircle(this, p, x, y, rh, rh * 1.9, { bone: k > 0.75 });
    }
    for (let i = 0; i < Math.round(k * 6); i++) carveCircle(this, p, rand(-d.hw, d.hw), rand(-d.hh, d.hh), 0, rand(0.004, 0.009));
    return r;
  };

  const impact = P.impact;
  P.impact = function (p, eff, dv, J, other, pt) {
    const r = impact.call(this, p, eff, dv, J, other, pt);
    if (eff > 17 && pt && !p.body._dead && !(p.detached && p.kind !== 'head')) {
      const [x, y] = loc(p, pt);
      carveCircle(this, p, x, y, eff > 26 ? 0.008 : 0, clamp(0.012 + (eff - 17) * 0.002, 0.012, 0.04));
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
      for (let i = q.wounds.length - 1; i >= 0; i--) if (q.wounds[i].type === 'stump' && !q.wounds[i].carved) { q.wounds[i].carved = true; carveEnd(this, q, q.wounds[i]); break; }
    }
    return ok;
  };

  const addFracture = P.addFracture;
  P.addFracture = function (p, sev) {
    const r = addFracture.call(this, p, sev);
    const fr = p.fracture;
    if (fr && fr.compound) carveCircle(this, p, fr.side * p.d.hw, fr.ly, 0.006, 0.022, { noSever: true });
    return r;
  };

  // healing mends the flesh, but a lost limb stays lost
  const heal = P.heal;
  P.heal = function (...a) {
    const r = heal.apply(this, a);
    for (const p of this.partList) {
      if (!p.grid) continue;
      p.grid = null; p.dmgCache = null;
      for (const w of p.wounds) if (w.type === 'stump') carveEnd(this, p, w);
    }
    return r;
  };
})();
