'use strict';
/* ============================================================
   Sandbox building
   - Building parts (walls, slabs, beams, windows, doors, roofs, stairs)
     are ordinary physics props that crack and break into chunks.
   - Parts weld to whatever they touch when placed; the Weld tool joins
     anything to anything. Welds snap under stress, so blasts and impacts
     tear buildings apart piece by piece.
   - Placement snaps parts onto the surface below the cursor.
   - Building parts themselves live in houses.js.
   ============================================================ */

/* ---------- welds ---------- */
if (!G.welds) G.welds = [];
const WELD_F = { stone: 42000, metal: 90000, wood: 16000, glass: 5000, rubber: 8000, plastic: 8000, flesh: 5000 };
function weldStrength(b) {
  const ud = b.getUserData();
  if (!ud || ud.isGround || b.isStatic()) return 1e9;
  return (ud.ent && ud.ent.def && ud.ent.def.weldF) || WELD_F[ud.mat] || 12000;
}
function weldBodies(a, b, p, breakF) {
  if (!a || !b || a === b || a._dead || b._dead) return null;
  for (const w of G.welds) if (!w.j._dead && ((w.a === a && w.b === b) || (w.a === b && w.b === a))) return w;
  const j = G.world.createJoint(new PL.WeldJoint({ frequencyHz: 0, dampingRatio: 0 }, a, b, v2(p.x, p.y)));
  const w = { j, a, b, breakF: breakF || Math.min(weldStrength(a), weldStrength(b)), t0: G.time, f: 0 };
  G.welds.push(w);
  return w;
}
function updateWelds() {
  for (let i = G.welds.length - 1; i >= 0; i--) {
    const w = G.welds[i];
    if (w.j._dead || w.a._dead || w.b._dead) { G.welds.splice(i, 1); continue; }
    if (!w.a.isAwake() && !w.b.isAwake()) continue;
    // a weld fails under sustained load or a violent jolt; the first half second lets a new build settle
    const F = w.j.getReactionForce(1 / DT), f = Math.hypot(F.x, F.y);
    w.f += (f - w.f) * 0.12;
    if (G.time - w.t0 < 0.5) continue;
    if (w.f > w.breakF || f > w.breakF * 3) {
      const p = w.j.getAnchorA();
      killJoint(w.j);
      G.welds.splice(i, 1);
      debrisBurst(p.x, p.y, 0, 1, 5, '#77736c', 2, 0.03);
      smoke(p.x, p.y, 2, 0.12, 'rgba(120,116,110,', 1.2);
      Sound.play('stone', 0.5, 0.05);
    }
  }
}

function unweld(b) {
  for (let i = G.welds.length - 1; i >= 0; i--) {
    const w = G.welds[i];
    if (w.a === b || w.b === b) { killJoint(w.j); G.welds.splice(i, 1); }
  }
}
/* world corners of every polygon fixture on a body */
function bodyPolys(b) {
  const out = [];
  for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) {
    const s = fx.getShape();
    if (s.getType() !== 'polygon') continue;
    const pts = [];
    for (let i = 0; i < s.m_count; i++) pts.push(b.getWorldPoint(s.m_vertices[i]));
    out.push(pts);
  }
  return out;
}
/* point where two bodies touch (sampled along b's outline, pushed slightly outward) */
function touchPoint(b, o, tol = 0.045) {
  let sx = 0, sy = 0, n = 0;
  const ofx = [];
  for (let fx = o.getFixtureList(); fx; fx = fx.getNext()) if (!fx.isSensor()) ofx.push(fx);
  for (const poly of bodyPolys(b)) {
    let cx = 0, cy = 0; for (const p of poly) { cx += p.x; cy += p.y; } cx /= poly.length; cy /= poly.length;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], c = poly[(i + 1) % poly.length];
      let nx = -(c.y - a.y), ny = c.x - a.x; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
      const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
      if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
      for (let t = 0.08; t < 0.95; t += 0.14) {
        const px = lerp(a.x, c.x, t) + nx * tol, py = lerp(a.y, c.y, t) + ny * tol;
        if (ofx.some((f) => f.testPoint(v2(px, py)))) { sx += px - nx * tol; sy += py - ny * tol; n++; }
      }
    }
  }
  return n ? v2(sx / n, sy / n) : null;
}
/* weld a freshly placed part to the parts it touches */
const sensorOnly = (b) => { for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) if (!fx.isSensor()) return false; return true; };
function autoWeld(b, max = 5) {
  if (!b || b._dead) return 0;
  const bs = sensorOnly(b);
  if (bs) max = 1;            // back walls hang off exactly one structural part
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) { const ab = fx.getAABB(0); x0 = Math.min(x0, ab.lowerBound.x); y0 = Math.min(y0, ab.lowerBound.y); x1 = Math.max(x1, ab.upperBound.x); y1 = Math.max(y1, ab.upperBound.y); }
  const cand = new Set();
  G.world.queryAABB(new PL.AABB(v2(x0 - 0.06, y0 - 0.06), v2(x1 + 0.06, y1 + 0.06)), (fx) => { cand.add(fx.getBody()); return true; });
  let n = 0;
  for (const o of cand) {
    if (o === b || n >= max) continue;
    const ou = o.getUserData();
    if (!ou || ou.isGround || !ou.bpart) continue;
    if (!bs && sensorOnly(o)) continue;
    const p = touchPoint(b, o) || touchPoint(o, b);
    if (p) { weldBodies(b, o, p); n++; }
  }
  return n;
}

/* ---------- breaking parts into chunks ---------- */
function partBreaks(it, hp, frags, o = {}) {
  const ud = it.body.getUserData();
  ud.hp = hp; ud.maxHp = hp; ud.bpart = true;
  ud.onShot = (b, p, dmg) => { ud.hp -= dmg * (o.shotMul != null ? o.shotMul : 0.35); if (ud.hp <= 0) ud.onBreak(b); };
  ud.onBlast = (b, k, ex) => {
    let dmg;
    if (ex) {
      // measured from the nearest point of the part, so long beams and walls feel a blast at their foot
      const bb = it.bb || it.def.bb || fixBounds(it.def.fix), lp = b.getLocalPoint(v2(ex.x, ex.y));
      const qx = clamp(lp.x, bb[0], bb[2]), qy = clamp(lp.y * it.sy, bb[1], bb[3]);
      const dn = Math.hypot(lp.x - qx, lp.y * it.sy - qy), fn = Math.max(0, 1 - dn / ex.R);
      dmg = fn * fn * ex.occl * ex.power * (o.blastMul != null ? o.blastMul : 4);
    } else dmg = k * 300;
    ud.hp -= dmg;
    if (ud.hp <= 0) ud.onBreak(b);
    else if (dmg > ud.maxHp * 0.45) unweld(b);
  };
  ud.onImpact = (b, dv) => { if (dv > 8) { ud.hp -= (dv - 8) * (o.impactMul != null ? o.impactMul : 14); if (ud.hp <= 0) ud.onBreak(b); } };
  ud.onBreak = () => {
    if (it.st.broken) return;
    it.st.broken = true;
    defer(() => {
      if (it.dead) return;
      const b = it.body, p = b.getPosition(), a = b.getAngle(), v = b.getLinearVelocity(), w = b.getAngularVelocity();
      const burning = ud.burning > 0;
      it.remove();
      Sound.play(MAT[ud.mat] ? MAT[ud.mat].sound : 'stone', 1);
      debrisBurst(p.x, p.y, 0, 1, 16, o.dust || '#7a7670', 4, 0.05);
      smoke(p.x, p.y, 6, 0.25, o.smoke || 'rgba(120,116,110,', 2.2);
      const c = Math.cos(a), s = Math.sin(a);
      for (const [id, lx, ly, la] of frags) {
        const fr = new Item(ITEM[id], p.x + lx * c - ly * s, p.y + lx * s + ly * c, false, a + (la || 0));
        fr.body.setLinearVelocity(v2(v.x + rand(-1.2, 1.2) - w * (lx * s + ly * c), v.y + rand(-0.5, 1.5) + w * (lx * c - ly * s)));
        fr.body.setAngularVelocity(w + rand(-2, 2));
        if (burning) Combat.ignite(fr.body, 4);
      }
      capDebris();
    });
  };
}
function capDebris() {
  const list = G.entities.filter((e) => e.def && e.def.debris);
  for (let i = 0; i < list.length - 90; i++) list[i].remove();
}
function partCracks(ctx, it, x0, y0, x1, y1) {
  const ud = it.body && it.body.getUserData();
  if (!ud || !ud.maxHp || ud.hp >= ud.maxHp * 0.8) return;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
  drawCracks(ctx, x0, y0, x1, y1, 1 - ud.hp / ud.maxHp, (it.id % 50) + 1);
  ctx.restore();
}

/* ---------- chunks ---------- */
defItem({ id: 'rubble', name: 'Rubble', hidden: true, debris: true, cat: 'props', mat: 'stone', mass: 22, z: 12, life: 90, blunt: 1.4,
  fix: [{ poly: [[-0.16, -0.1], [0.14, -0.12], [0.17, 0.06], [0.0, 0.13], [-0.15, 0.07]] }],
  draw(ctx) { fillPoly(ctx, [-0.16, -0.1, 0.14, -0.12, 0.17, 0.06, 0.0, 0.13, -0.15, 0.07], '#6d7074', C.rim); line(ctx, -0.1, 0.0, 0.08, 0.04, 'rgba(0,0,0,0.25)', 0.008); line(ctx, 0.05, -0.09, 0.12, 0.05, '#7a4b30', 0.012); } });
defItem({ id: 'beamhalf', name: 'Bent Beam', hidden: true, debris: true, cat: 'props', mat: 'metal', mass: 60, z: 12, life: 120,
  fix: [{ box: [0.6, 0.08, 0, 0] }],
  draw(ctx) { fillRR(ctx, -0.6, -0.08, 1.2, 0.16, 0.01, '#6b5a4a', C.rim); fillRR(ctx, -0.6, -0.03, 1.2, 0.06, 0, '#55483c'); fillPoly(ctx, [0.55, -0.08, 0.6, -0.08, 0.62, 0.0, 0.6, 0.08, 0.55, 0.08, 0.58, 0], '#2b2420'); } });
defItem(Object.assign({}, ITEM.brick, { id: 'brickbit', hidden: true, debris: true, life: 90, bullet: false }));
ITEM.plankbit.debris = true;
ITEM.shard.debris = true;

/* ---------- building parts ---------- */
const conc = (ctx, x0, y0, x1, y1, col = '#7a7d80') => {
  ctx.fillStyle = col; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let y = y0 + 0.25; y < y1 - 0.01; y += 0.25) line(ctx, x0, y, x1, y, 'rgba(0,0,0,0.14)', 0.008);
  for (let x = x0 + 0.12; x < x1; x += 0.5) for (let y = y0 + 0.12; y < y1; y += 0.5) fillCircle(ctx, x, y, 0.014, 'rgba(0,0,0,0.25)');
  ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 0.01; ctx.strokeRect(x0 + 0.01, y0 + 0.01, x1 - x0 - 0.02, y1 - y0 - 0.02);
};
const boards = (ctx, x0, y0, x1, y1, col, vertical) => {
  ctx.fillStyle = col; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  if (vertical) for (let x = x0 + 0.07; x < x1; x += 0.07) line(ctx, x, y0, x, y1, 'rgba(30,15,8,0.45)', 0.008);
  else for (let y = y0 + 0.06; y < y1; y += 0.06) line(ctx, x0, y, x1, y, 'rgba(30,15,8,0.45)', 0.008);
  grainPoly(ctx, rectPts(x0, y0, x1 - x0, y1 - y0), 'rgba(40,20,8,0.25)', 0.03);
  for (const x of [x0 + 0.03, x1 - 0.03]) for (const y of [y0 + 0.03, y1 - 0.03]) fillCircle(ctx, x, y, 0.008, 'rgba(20,20,20,0.6)');
};
const frame = (ctx, x0, y0, x1, y1) => { ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.014; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); };

for (const id of ['glass', 'sandbag', 'haybale']) if (ITEM[id]) ITEM[id].cat = 'parts';

/* ---------- placement: rest parts on the surface below the cursor ---------- */
function snapPlace(d, x, y, flip, ang) {
  const a = (flip ? Math.PI : 0) + ang;
  const bb = d.bb || fixBounds(d.fix);
  const c = Math.cos(a), s = Math.sin(a), sy = flip ? -1 : 1;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [px, py0] of [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]]) {
    const py = py0 * sy, rx = px * c - py * s, ry = px * s + py * c;
    minX = Math.min(minX, rx); maxX = Math.max(maxX, rx); minY = Math.min(minY, ry); maxY = Math.max(maxY, ry);
  }
  x = Math.round(x / 0.05) * 0.05;
  let support = -1e9;
  const top = y + maxY + 0.02;
  for (let t = 0.04; t < 1; t += 0.08) {
    const rx = x + lerp(minX, maxX, t);
    const h = rayFirst(v2(rx, top), v2(rx, top - 40), (fx) => { const u = fx.getBody().getUserData(); return !(u && u.mat === 'flesh'); });
    if (h) support = Math.max(support, h.p.y);
  }
  if (support < -1e8) return { x, y };
  return { x, y: support - minY + 0.004 };
}

