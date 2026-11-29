'use strict';
/* ============================================================
   Sandbox building
   - Building parts (walls, slabs, beams, windows, doors, roofs, stairs)
     are ordinary physics props that crack and break into chunks.
   - Parts weld to whatever they touch when placed; the Weld tool joins
     anything to anything. Welds snap under stress, so blasts and impacts
     tear buildings apart piece by piece.
   - Placement snaps parts onto the surface below the cursor.
   - The preset buildings are assembled from these same parts.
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
function autoWeld(b, max = 5) {
  if (!b || b._dead) return 0;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) { const ab = fx.getAABB(0); x0 = Math.min(x0, ab.lowerBound.x); y0 = Math.min(y0, ab.lowerBound.y); x1 = Math.max(x1, ab.upperBound.x); y1 = Math.max(y1, ab.upperBound.y); }
  const cand = new Set();
  G.world.queryAABB(new PL.AABB(v2(x0 - 0.06, y0 - 0.06), v2(x1 + 0.06, y1 + 0.06)), (fx) => { cand.add(fx.getBody()); return true; });
  let n = 0;
  for (const o of cand) {
    if (o === b || n >= max) continue;
    const ou = o.getUserData();
    if (!ou || ou.isGround || !ou.bpart) continue;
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
      const bb = it.def.bb || fixBounds(it.def.fix), lp = b.getLocalPoint(v2(ex.x, ex.y));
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
const PART = (d) => defItem(Object.assign({ cat: 'parts', part: true, snap: true, z: 9, bullet: false, ad: 0.2, ld: 0.05 }, d));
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

PART({ id: 'wall_brick', name: 'Brick Wall', desc: '1 m brick wall section. Breaks into loose bricks.', mat: 'stone', mass: 110,
  fix: [{ box: [0.13, 0.5, 0, 0] }], init(it) { partBreaks(it, 150, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['brickbit', (i % 2 ? 0.01 : -0.01), -0.44 + i * 0.125, 0]), { dust: '#8a4a36', blastMul: 4 }); },
  draw(ctx, it) { brickTex(ctx, -0.13, -0.5, 0.13, 0.5, '#8f4a35', '#3b2a24'); frame(ctx, -0.13, -0.5, 0.13, 0.5); partCracks(ctx, it, -0.13, -0.5, 0.13, 0.5); } });
PART({ id: 'window', name: 'Window', desc: '1 m framed window. Shoot it and the glass shatters.', mat: 'glass', mass: 30, weldF: 30000,
  fix: [{ box: [0.08, 0.5, 0, 0] }],
  init(it) { const ud = it.body.getUserData(); ud.bpart = true; ud.onShot = () => shatterGlass(it, it.body, 6); ud.onBlast = ud.onShot; ud.onImpact = (b, dv) => { if (dv > 4) shatterGlass(it, b, 6); }; },
  draw(ctx) {
    fillRR(ctx, -0.08, -0.5, 0.16, 1.0, 0.01, '#d9d2c4', C.rim);
    ctx.fillStyle = 'rgba(150,200,235,0.45)'; ctx.fillRect(-0.04, -0.44, 0.08, 0.88);
    line(ctx, -0.08, 0, 0.08, 0, '#d9d2c4', 0.03);
    line(ctx, -0.02, 0.35, 0.02, 0.15, 'rgba(255,255,255,0.7)', 0.008); line(ctx, -0.02, -0.12, 0.02, -0.25, 'rgba(255,255,255,0.5)', 0.008);
  } });
PART({ id: 'door2', name: 'Door', desc: '2 m wooden door. Pin its top edge to hang it, or weld it shut.', mat: 'wood', mass: 25, part: false, snap: true, z: 8,
  fix: [{ box: [0.05, 1.0, 0, 0] }], init(it) { it.body.getUserData().flammable = true; breakable(it, 70, 3); },
  draw(ctx) { fillRR(ctx, -0.05, -1.0, 0.1, 2.0, 0.01, '#7a5232', C.rim); fillRR(ctx, -0.035, 0.08, 0.07, 0.8, 0.01, '#664328'); fillRR(ctx, -0.035, -0.9, 0.07, 0.8, 0.01, '#664328'); fillCircle(ctx, 0.0, -0.05, 0.022, C.brass); } });
PART({ id: 'wall_concrete', name: 'Concrete Wall', desc: '1.5 m reinforced concrete wall. Tough; breaks into rubble.', mat: 'stone', mass: 240,
  fix: [{ box: [0.14, 0.75, 0, 0] }], init(it) { partBreaks(it, 340, [['rubble', 0, 0.5], ['rubble', 0, 0.15], ['rubble', 0, -0.2], ['rubble', 0, -0.55]], { blastMul: 3.5 }); },
  draw(ctx, it) { conc(ctx, -0.14, -0.75, 0.14, 0.75); frame(ctx, -0.14, -0.75, 0.14, 0.75); partCracks(ctx, it, -0.14, -0.75, 0.14, 0.75); } });
PART({ id: 'block_concrete', name: 'Concrete Block', desc: '0.5 m concrete cap block.', mat: 'stone', mass: 80,
  fix: [{ box: [0.14, 0.25, 0, 0] }], init(it) { partBreaks(it, 200, [['rubble', 0, 0.1], ['rubble', 0, -0.12]], { blastMul: 3.5 }); },
  draw(ctx, it) { conc(ctx, -0.14, -0.25, 0.14, 0.25); frame(ctx, -0.14, -0.25, 0.14, 0.25); partCracks(ctx, it, -0.14, -0.25, 0.14, 0.25); } });
PART({ id: 'wall_wood', name: 'Wooden Wall', desc: '1.2 m board wall. Burns.', mat: 'wood', mass: 30,
  fix: [{ box: [0.07, 0.6, 0, 0] }], init(it) { it.body.getUserData().flammable = true; partBreaks(it, 80, [['plankbit', 0, 0.3, 1.57], ['plankbit', 0, -0.3, 1.57]], { dust: '#8a6440', smoke: 'rgba(150,130,100,', blastMul: 5 }); },
  draw(ctx, it) { boards(ctx, -0.07, -0.6, 0.07, 0.6, '#8a3a2a', false); frame(ctx, -0.07, -0.6, 0.07, 0.6); partCracks(ctx, it, -0.07, -0.6, 0.07, 0.6); } });
PART({ id: 'barndoor2', name: 'Barn Door', desc: '2.4 m barn door. Pin its top edge to hang it.', mat: 'wood', mass: 50, part: false, z: 8,
  fix: [{ box: [0.06, 1.2, 0, 0] }], init(it) { it.body.getUserData().flammable = true; breakable(it, 110, 4); },
  draw(ctx) { fillRR(ctx, -0.06, -1.2, 0.12, 2.4, 0.01, '#8a2f24', C.rim); line(ctx, -0.05, -1.12, 0.05, 1.12, '#f1ece2', 0.02); line(ctx, -0.05, 1.12, 0.05, -1.12, '#f1ece2', 0.02); fillRR(ctx, -0.06, -1.2, 0.12, 0.05, 0, '#f1ece2'); fillRR(ctx, -0.06, 1.15, 0.12, 0.05, 0, '#f1ece2'); } });
PART({ id: 'slab', name: 'Concrete Slab', desc: '2 m floor or roof slab.', mat: 'stone', mass: 200,
  fix: [{ box: [1.0, 0.1, 0, 0] }], init(it) { partBreaks(it, 300, [['rubble', -0.7, 0], ['rubble', -0.23, 0], ['rubble', 0.23, 0], ['rubble', 0.7, 0]], { blastMul: 3.5 }); },
  draw(ctx, it) { conc(ctx, -1.0, -0.1, 1.0, 0.1, '#73767a'); frame(ctx, -1.0, -0.1, 1.0, 0.1); partCracks(ctx, it, -1.0, -0.1, 1.0, 0.1); } });
PART({ id: 'floor_wood', name: 'Wooden Floor', desc: '2 m plank floor. Burns.', mat: 'wood', mass: 32,
  fix: [{ box: [1.0, 0.06, 0, 0] }], init(it) { it.body.getUserData().flammable = true; partBreaks(it, 90, [['plankbit', -0.6, 0], ['plankbit', 0, 0], ['plankbit', 0.6, 0]], { dust: '#8a6440', smoke: 'rgba(150,130,100,', blastMul: 5 }); },
  draw(ctx, it) { boards(ctx, -1.0, -0.06, 1.0, 0.06, '#8d6440', true); frame(ctx, -1.0, -0.06, 1.0, 0.06); partCracks(ctx, it, -1.0, -0.06, 1.0, 0.06); } });
PART({ id: 'roofpanel', name: 'Roof Panel', desc: '2.4 m shingled roof panel. Rotate with Q/E. Burns.', mat: 'wood', mass: 36,
  fix: [{ box: [1.2, 0.06, 0, 0] }], init(it) { it.body.getUserData().flammable = true; partBreaks(it, 90, [['plankbit', -0.7, 0], ['plankbit', 0, 0], ['plankbit', 0.7, 0]], { dust: '#4b3f3a', blastMul: 5 }); },
  draw(ctx, it) {
    fillRR(ctx, -1.2, -0.06, 2.4, 0.12, 0.01, '#3f4148', C.rim);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.008;
    for (let x = -1.2; x < 1.2; x += 0.16) { ctx.beginPath(); ctx.arc(x + 0.08, 0.06, 0.08, Math.PI, 0); ctx.stroke(); }
    fillRR(ctx, -1.2, -0.06, 2.4, 0.03, 0, '#5a3f2c'); partCracks(ctx, it, -1.2, -0.06, 1.2, 0.06);
  } });
PART({ id: 'girder', name: 'Steel Beam', desc: '2.5 m I-beam. Very strong welds.', mat: 'metal', mass: 140,
  fix: [{ box: [1.25, 0.08, 0, 0] }], init(it) { partBreaks(it, 450, [['beamhalf', -0.62, 0], ['beamhalf', 0.62, 0]], { shotMul: 0.08, blastMul: 3.5, dust: '#666' }); },
  draw(ctx, it) {
    fillRR(ctx, -1.25, -0.08, 2.5, 0.16, 0.005, '#7a6452', C.rim);
    fillRR(ctx, -1.25, -0.045, 2.5, 0.09, 0, '#5f4d3f');
    for (let x = -1.0; x < 1.1; x += 0.5) fillCircle(ctx, x, 0, 0.025, '#2b2420');
    for (let x = -1.2; x < 1.25; x += 0.25) fillCircle(ctx, x, 0.065, 0.007, '#2b2420');
    partCracks(ctx, it, -1.25, -0.08, 1.25, 0.08);
  } });
PART({ id: 'column', name: 'Steel Column', desc: '2.5 m steel column.', mat: 'metal', mass: 140,
  fix: [{ box: [0.08, 1.25, 0, 0] }], init(it) { partBreaks(it, 450, [['beamhalf', 0, -0.62, 1.57], ['beamhalf', 0, 0.62, 1.57]], { shotMul: 0.08, blastMul: 3.5, dust: '#666' }); },
  draw(ctx, it) {
    fillRR(ctx, -0.08, -1.25, 0.16, 2.5, 0.005, '#7a6452', C.rim);
    fillRR(ctx, -0.045, -1.25, 0.09, 2.5, 0, '#5f4d3f');
    for (let y = -1.0; y < 1.1; y += 0.5) fillCircle(ctx, 0, y, 0.025, '#2b2420');
    fillRR(ctx, -0.11, -1.25, 0.22, 0.04, 0, '#4a3c31'); fillRR(ctx, -0.11, 1.21, 0.22, 0.04, 0, '#4a3c31');
    partCracks(ctx, it, -0.08, -1.25, 0.08, 1.25);
  } });
PART({ id: 'stairs', name: 'Stairs', desc: 'A 1.2 m concrete stair flight. Flip with F.', mat: 'stone', mass: 260, minY: 0,
  fix: [{ poly: [[-0.6, 0], [0.6, 0], [0.6, 0.9]] }], init(it) { partBreaks(it, 320, [['rubble', 0.3, 0.2], ['rubble', -0.1, 0.1], ['rubble', 0.45, 0.55]], { blastMul: 3.5 }); },
  draw(ctx, it) {
    fillPoly(ctx, [-0.6, 0, 0.6, 0, 0.6, 0.9], '#6f7276', C.rim);
    ctx.fillStyle = '#86898d';
    for (let i = 0; i < 6; i++) { const x = -0.6 + i * 0.2, y = (i + 1) * 0.15; ctx.fillRect(x, y - 0.02, 0.2, 0.02); }
    partCracks(ctx, it, -0.6, 0, 0.6, 0.9);
  } });
PART({ id: 'signboard', name: 'Sign Board', desc: 'A 2 m lit sign. Welds onto whatever it touches.', mat: 'metal', mass: 40,
  fix: [{ box: [1.0, 0.3, 0, 0] }],
  init(it) { partBreaks(it, 120, [['beamhalf', 0, 0]], { shotMul: 0.3 }); it.st.text = it.st.text || ['OPEN']; },
  lightFx(it) { const c = it.body.getPosition(); addLight(c.x, c.y, 1.8, '255,240,210', 0.12); },
  draw(ctx, it) {
    const t = (it.st && it.st.text) || ['OPEN'], bg = (it.st && it.st.bg) || '#1f4e8c';
    fillRR(ctx, -1.0, -0.3, 2.0, 0.6, 0.03, bg, C.rim);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.02; ctx.strokeRect(-0.95, -0.25, 1.9, 0.5);
    ctx.save(); ctx.scale(1, -1); ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    const h = 0.5 / t.length;
    t.forEach((s, i) => {
      let fs = h * 0.62; ctx.font = `bold ${fs}px sans-serif`;
      const w = ctx.measureText(s).width; if (w > 1.8) { fs *= 1.8 / w; ctx.font = `bold ${fs}px sans-serif`; }
      ctx.fillText(s, 0, -0.25 + h * (i + 0.5) + fs * 0.35);
    });
    ctx.restore();
  } });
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

/* ---------- presets assembled from parts ---------- */
function Kit(x, flip) {
  const f = flip ? -1 : 1, parts = [];
  return {
    f, X: (lx) => x + lx * f,
    put(id, lx, y, ang = 0, st) {
      const it = new Item(ITEM[id], x + lx * f, y, false, ang * f);
      if (st) Object.assign(it.st, st);
      parts.push(it);
      return it;
    },
    hinge(door, lx, yTop, to) {
      const j = G.world.createJoint(new PL.RevoluteJoint({ enableLimit: true, lowerAngle: -1.45, upperAngle: 1.45, enableMotor: true, maxMotorTorque: 5, motorSpeed: 0 }, to.body, door.body, v2(x + lx * f, yTop)));
      door.joints.push(j);
    },
    hang(lx, y, to, len) {
      const lamp = new Item(ITEM.lampc, x + lx * f, y - len - 0.08, false);
      makeRope(to.body, lamp.body, v2(x + lx * f, y), lamp.body.getWorldPoint(v2(0, 0.08)), len, false);
      return lamp;
    },
    roof(halfW, eaveY, over = 0.35) {
      // two 2.4 m panels per side meeting at the ridge; the lower panel rests on the wall-top corner
      const L = 2.4, reach = halfW + over;
      const ang = Math.acos(clamp(reach / (2 * L), 0.2, 0.98));
      const ca = Math.cos(ang), sa = Math.sin(ang), off = 0.06 / ca;
      const eaveX = -reach, yAtEave = eaveY + off - over * Math.tan(ang);
      for (const side of [1, -1]) {
        for (let k = 0; k < 2; k++) {
          const cx = eaveX + ca * L * (k + 0.5), cy = yAtEave + sa * L * (k + 0.5);
          this.put('roofpanel', cx * side, cy, ang * side);
        }
      }
    },
    weldAll() { for (const it of parts) if (it.def.part && !it.dead) autoWeld(it.body, 6); return parts; },
  };
}

/* row of n slabs centred on lx, top at y */
function slabs(K, lx, n, y) { for (let i = 0; i < n; i++) K.put('slab', lx + (i - (n - 1) / 2) * 2.0, y + 0.1); }
/* brick column from y up: list of 'b' (brick) / 'w' (window) modules; returns the top piece */
function brickCol(K, lx, y, mods) {
  let top = null;
  for (const m of mods) { top = K.put(m === 'w' ? 'window' : 'wall_brick', lx, y + 0.5); y += 1.0; }
  return top;
}

function buildHouse(x, y, flip) {
  const K = Kit(x, flip);
  slabs(K, 0, 3, 0);
  const door = K.put('door2', -2.87, 1.2);
  const lintel = brickCol(K, -2.87, 2.2, ['b']);
  brickCol(K, 2.87, 0.2, ['b', 'w', 'b']);
  slabs(K, 0, 3, 3.2);
  K.roof(3.0, 3.4);
  K.weldAll();
  K.hinge(door, -2.87, 2.2, lintel);
  K.put('table', 0.8, 0.2); K.put('chair', -0.2, 0.2); K.put('crate_s', 2.3, 0.45);
  K.hang(0.8, 3.2, lintel, 0.8);
  return K;
}
function buildTownhouse(x, y, flip) {
  const K = Kit(x, flip);
  slabs(K, 0, 3, 0);
  const door = K.put('door2', -2.87, 1.2);
  const lintel = brickCol(K, -2.87, 2.2, ['b']);
  brickCol(K, 2.87, 0.2, ['b', 'w', 'b']);
  slabs(K, 0, 3, 3.2);
  K.put('slab', 4.0, 3.3);
  K.put('wall_wood', 4.93, 4.0);
  brickCol(K, -2.87, 3.4, ['b', 'w', 'b']);
  brickCol(K, 2.87, 3.4, ['b', 'w', 'b']);
  slabs(K, 0, 3, 6.4);
  brickCol(K, -2.87, 6.6, ['b']); brickCol(K, 2.87, 6.6, ['b']);
  K.weldAll();
  K.hinge(door, -2.87, 2.2, lintel);
  K.put('sofa', -1.0, 0.2); K.put('table', 1.3, 0.2); K.put('chair', 2.2, 0.2, 0);
  K.put('bed', -1.2, 3.4); K.put('crate_s', 2.2, 3.65);
  K.put('acunit', 1.2, 6.92);
  return K;
}
function buildBarn(x, y, flip) {
  const K = Kit(x, flip);
  slabs(K, 0, 4, 0);
  const bd = K.put('barndoor2', -3.93, 1.4);
  const above = K.put('wall_wood', -3.93, 3.2);
  for (let i = 0; i < 3; i++) K.put('wall_wood', 3.93, 0.8 + i * 1.2);
  for (let i = 0; i < 3; i++) K.put('wall_wood', -0.2, 0.8 + i * 1.2);
  for (const lx of [-3, -1, 1, 3]) K.put('floor_wood', lx, 3.86);
  K.roof(4.0, 3.92, 0.3);
  K.weldAll();
  K.hinge(bd, -3.93, 2.6, above);
  for (const [lx, ly] of [[0.9, 4.22], [2.0, 4.22], [1.45, 4.82], [3.1, 4.22]]) K.put('haybale', lx, ly);
  K.put('haybale', 2.6, 0.5); K.put('haybale', 2.6, 1.1);
  spawnItem('pitchfork', K.X(1.4), 0.4, flip, Math.PI / 2 - 0.25);
  K.hang(-2.0, 3.8, above, 1.0);
  return K;
}
function buildBunker(x, y, flip) {
  const K = Kit(x, flip);
  slabs(K, 0, 3, 0);
  K.put('wall_concrete', -2.86, 0.95); K.put('wall_concrete', -2.86, 2.45);
  K.put('wall_concrete', 2.86, 0.95);
  K.put('block_concrete', 2.86, 2.95);
  slabs(K, 0, 3, 3.2);
  slabs(K, 0, 3, 3.4);
  K.weldAll();
  for (const [lx, ly] of [[3.7, 0.12], [4.45, 0.12], [4.05, 0.36], [3.7, 0.6], [4.45, 0.6], [4.05, 0.84]]) K.put('sandbag', lx, ly);
  K.put('mcrate', -1.8, 0.56);
  return K;
}
function buildGasStation(x, y, flip) {
  const K = Kit(x, flip);
  // forecourt canopy on steel columns
  for (const lx of [-6.15, -1.65]) { K.put('column', lx, 1.25); K.put('column', lx, 3.75); }
  for (const lx of [-6.4, -3.9, -1.4]) K.put('girder', lx, 5.08);
  K.put('signboard', -3.9, 5.46, 0, { text: ['FUEL · OPEN 24H'], bg: '#c42b28' });
  K.put('slab', -3.9, 0.1);
  // mini mart
  slabs(K, 3.5, 3, 0);
  brickCol(K, 0.63, 0.2, ['w', 'w', 'b']);
  brickCol(K, 6.37, 0.2, ['b', 'b', 'b']);
  slabs(K, 3.5, 3, 3.2);
  K.put('signboard', 3.5, 3.7, 0, { text: ['MINI MART'] });
  // price sign
  K.put('column', -9.0, 1.25); K.put('column', -9.0, 3.75);
  K.put('signboard', -9.0, 5.3, 0, { text: ['REG 3.49', 'DSL 3.89'], bg: '#c42b28' });
  K.weldAll();
  K.put('fuelpump', -4.6, 0.2); K.put('fuelpump', -3.2, 0.2);
  K.put('crate_s', 5.6, 0.45); K.put('table', 2.6, 0.2);
  for (let i = 0; i < 3; i++) K.put('tire', 7.3, 0.36 + i * 0.5);
  return K;
}
function buildTower(x, y, flip) {
  const K = Kit(x, flip);
  for (const lx of [-1.17, 1.17]) { K.put('column', lx, 1.25); K.put('column', lx, 3.75); }
  K.put('girder', 0, 5.08);
  K.put('floor_wood', 0, 5.22);
  for (const lx of [-1.17, 1.17]) { K.put('column', lx, 6.41); K.put('column', lx, 8.91); }
  K.put('girder', 0, 10.24);
  K.put('floor_wood', 0, 10.38);
  K.put('wall_wood', 0.93, 11.04);
  K.weldAll();
  return K;
}
function buildTownStreet(x, y, flip) {
  const f = flip ? -1 : 1;
  buildTownhouse(x - 16 * f, 0, flip);
  new Item(ITEM.streetlamp, x - 10.6 * f, 0, flip);
  new Item(ITEM.bench, x - 9.2 * f, 0.02, flip);
  buildHouse(x - 3 * f, 0, flip);
  new Item(ITEM.streetlamp, x + 2.6 * f, 0, !flip);
  buildGasStation(x + 14 * f, 0, flip);
  for (const lx of [-12.5, -8, 1, 4.8]) new Dummy(x + lx * f, 0, Math.random() < 0.5 ? 1 : -1);
}

/* ---------- catalog entries for the presets ---------- */
const outline = (rects) => (ctx, flip) => { ctx.save(); if (flip) ctx.scale(-1, 1); ctx.strokeStyle = 'rgba(242,194,48,0.7)'; ctx.lineWidth = 0.05; for (const r of rects) ctx.strokeRect(r[0], r[1], r[2], r[3]); ctx.restore(); };
const PRESETS = [
  ['house', 'House', 'Brick house built from parts: walls, a window, a hinged door, slabs and a pitched roof.', buildHouse, [-3.4, 0, 3.4, 5.6], [[-3, 0, 6, 3.4]],
    (ctx) => { fillRR(ctx, -3, 0, 6, 3.4, 0.05, '#8f4a35'); fillRR(ctx, -3, 3.2, 6, 0.2, 0, '#73767a'); fillPoly(ctx, [-3.4, 3.3, 0, 5.5, 3.4, 3.3], '#3f4148'); fillRR(ctx, -2.95, 0.2, 0.2, 2.0, 0.02, '#7a5232'); fillRR(ctx, 2.8, 1.2, 0.16, 1.0, 0.02, '#9cc6e0'); }],
  ['townhouse', 'Townhouse', 'Two storeys with windows on both floors and a balcony. All parts, all breakable.', buildTownhouse, [-3.2, 0, 5.1, 7.7], [[-3, 0, 6, 7.6], [3, 3.2, 2, 1.4]],
    (ctx) => { fillRR(ctx, -3, 0, 6, 7.6, 0.05, '#8f4a35'); for (const y of [3.2, 6.4]) fillRR(ctx, -3, y, 6, 0.2, 0, '#73767a'); fillRR(ctx, 3, 3.2, 2, 0.2, 0, '#73767a'); for (const [x, y] of [[2.8, 1.2], [2.8, 4.4], [-2.96, 4.4]]) fillRR(ctx, x, y, 0.16, 1.0, 0.02, '#9cc6e0'); fillRR(ctx, -2.95, 0.2, 0.2, 2.0, 0.02, '#7a5232'); }],
  ['barn', 'Barn', 'Wooden barn with a hayloft and a hinged barn door. Burns.', buildBarn, [-4.4, 0, 4.4, 6.6], [[-4, 0, 8, 3.9]],
    (ctx) => { fillRR(ctx, -4, 0, 8, 3.7, 0.05, '#8a3a2a'); fillPoly(ctx, [-4.35, 3.6, 0, 6.2, 4.35, 3.6], '#3f4148'); fillRR(ctx, -4, 0, 0.14, 2.4, 0.02, '#f1ece2'); fillRR(ctx, -0.3, 3.6, 4.2, 0.12, 0, '#8d6440'); }],
  ['bunker', 'Bunker', 'Concrete pillbox with a firing slit and sandbags. Takes a lot to crack.', buildBunker, [-3.2, 0, 4.9, 3.7], [[-3, 0, 6, 3.6]],
    (ctx) => { fillRR(ctx, -3, 0, 6, 3.4, 0.05, '#7a7d80'); fillRR(ctx, 2.6, 1.5, 0.5, 0.5, 0, '#111'); for (const [x, yy] of [[3.7, 0.12], [4.45, 0.12], [4.05, 0.36]]) fillRR(ctx, x - 0.38, yy - 0.12, 0.76, 0.24, 0.1, '#a2915f'); }],
  ['gasstation', 'Gas Station', 'Steel canopy, explosive fuel pumps, a mini mart with glass windows and a price sign.', buildGasStation, [-10, 0, 7.7, 5.8], [[-7.7, 0, 7.6, 5.4], [0.5, 0, 6, 4.0], [-10, 0, 2, 5.6]],
    (ctx) => { for (const x of [-6.15, -1.65]) fillRR(ctx, x - 0.08, 0, 0.16, 5, 0, '#7a6452'); fillRR(ctx, -7.65, 5, 7.5, 0.16, 0, '#7a6452'); fillRR(ctx, -4.9, 5.16, 2, 0.6, 0.03, '#c42b28'); fillRR(ctx, 0.5, 0, 6, 3.4, 0.05, '#8f4a35'); fillRR(ctx, 0.55, 0.2, 0.16, 2.0, 0.02, '#9cc6e0'); fillRR(ctx, 2.5, 3.4, 2, 0.6, 0.03, '#1f4e8c'); for (const x of [-4.9, -3.5]) fillRR(ctx, x, 0.2, 0.56, 1.6, 0.05, '#e9e7e2'); fillRR(ctx, -9.08, 0, 0.16, 5, 0, '#7a6452'); fillRR(ctx, -10, 5, 2, 0.6, 0.03, '#c42b28'); }],
  ['tower', 'Watchtower', 'Two levels of steel columns and beams with plank floors. Good for fall testing.', buildTower, [-1.4, 0, 1.4, 11.7], [[-1.25, 0, 2.5, 11.6]],
    (ctx) => { for (const x of [-1.17, 1.17]) fillRR(ctx, x - 0.08, 0, 0.16, 10.2, 0, '#7a6452'); for (const y of [5.0, 10.16]) fillRR(ctx, -1.25, y, 2.5, 0.3, 0, '#8d6440'); fillRR(ctx, 0.86, 10.44, 0.14, 1.2, 0, '#8a3a2a'); }],
  ['townstreet', 'Town Street', 'A whole street of part-built buildings, lamps, a bench and some locals.', buildTownStreet, [-19.5, 0, 22, 8], [[-19, 0, 6, 7.6], [-6.4, 0, 6.8, 3.4], [6.3, 0, 15.5, 5.4]],
    (ctx) => { fillRR(ctx, -19, 0, 6, 7.6, 0.1, '#8f4a35'); fillRR(ctx, -6, 0, 6, 3.4, 0.1, '#8f4a35'); fillPoly(ctx, [-6.4, 3.3, -3, 5.5, 0.4, 3.3], '#3f4148'); fillRR(ctx, 14.5, 0, 6, 3.4, 0.1, '#8f4a35'); fillRR(ctx, 6.3, 5, 7.5, 0.2, 0, '#7a6452'); for (const x of [7.85, 12.35]) fillRR(ctx, x - 0.08, 0, 0.16, 5, 0, '#7a6452'); }],
];
for (const [id, name, desc, fn, bb, rects, icon] of PRESETS) {
  defItem({ id, name, desc, cat: 'structures', ground: true, spawn: (x, y, f) => fn(x, 0, f), bb, ghost: outline(rects), icon });
}
