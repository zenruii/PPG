'use strict';
/* ============================================================
   Town: detailed destructible buildings, street furniture and a
   "Town Street" preset. Buildings are static pieces that crack,
   shatter and come loose (and wood ones burn) just like the house.
   ============================================================ */

/* ---------- painters for building pieces (body-local coords) ---------- */
const Paint = {
  plaster: (col, trim) => (ctx, x0, y0, x1, y1, path) => {
    ctx.fillStyle = col; ctx.fill(path);
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    for (let i = 0; i < 18; i++) ctx.fillRect(lerp(x0, x1, hash(i, 3)), lerp(y0, y1, hash(i, 7)), 0.04, 0.02);
    if (trim) { ctx.fillStyle = trim; ctx.fillRect(x0, y1 - 0.06, x1 - x0, 0.06); ctx.fillRect(x0, y0, x1 - x0, 0.05); }
  },
  barn: (ctx, x0, y0, x1, y1, path) => {
    ctx.fillStyle = '#8a2f24'; ctx.fill(path);
    for (let x = Math.floor(x0 / 0.17) * 0.17; x < x1; x += 0.17) {
      line(ctx, x, y0, x, y1, 'rgba(40,10,6,0.55)', 0.012);
      line(ctx, x + 0.06, y0, x + 0.07, y1, 'rgba(255,255,255,0.05)', 0.008);
      for (let y = y0 + 0.2; y < y1; y += 0.9) fillCircle(ctx, x + 0.03, y, 0.008, 'rgba(30,30,30,0.6)');
    }
  },
  shingle: (base) => (ctx, x0, y0, x1, y1, path) => {
    ctx.fillStyle = base; ctx.fill(path);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.012;
    let row = 0;
    for (let y = y0; y < y1; y += 0.16, row++) for (let x = x0 + (row % 2) * 0.12; x < x1; x += 0.24) { ctx.beginPath(); ctx.arc(x, y, 0.12, 0, Math.PI); ctx.stroke(); }
  },
  bunker: (ctx, x0, y0, x1, y1, path) => {
    ctx.fillStyle = '#6b6e70'; ctx.fill(path);
    for (let y = y0 + 0.3; y < y1; y += 0.3) line(ctx, x0, y, x1, y, 'rgba(0,0,0,0.18)', 0.01);
    for (let x = x0 + 0.25; x < x1; x += 0.6) for (let y = y0 + 0.15; y < y1; y += 0.6) fillCircle(ctx, x, y, 0.018, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = 'rgba(70,80,50,0.25)'; for (let i = 0; i < 10; i++) ctx.fillRect(lerp(x0, x1, hash(i, 1)), lerp(y0, y1, hash(i, 2)), 0.3, 0.12);
  },
  canopy: (ctx, x0, y0, x1, y1, path) => {
    ctx.fillStyle = '#e8e8e4'; ctx.fill(path);
    ctx.fillStyle = '#c42b28'; ctx.fillRect(x0, (y0 + y1) / 2 - 0.08, x1 - x0, 0.16);
    ctx.fillStyle = '#f2c230'; ctx.fillRect(x0, (y0 + y1) / 2 - 0.12, x1 - x0, 0.04);
    ctx.save(); ctx.scale(1, -1); ctx.fillStyle = '#fff'; ctx.font = 'bold 0.12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('FUEL  ·  OPEN 24H', (x0 + x1) / 2, -((y0 + y1) / 2) + 0.045); ctx.restore();
  },
  sign: (lines, bg, fg) => (ctx, x0, y0, x1, y1, path) => {
    ctx.fillStyle = bg; ctx.fill(path);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.03; ctx.strokeRect(x0 + 0.05, y0 + 0.05, x1 - x0 - 0.1, y1 - y0 - 0.1);
    ctx.save(); ctx.scale(1, -1); ctx.fillStyle = fg; ctx.textAlign = 'center';
    const h = (y1 - y0) / lines.length;
    lines.forEach((t, i) => { ctx.font = `bold ${h * 0.55}px sans-serif`; ctx.fillText(t, (x0 + x1) / 2, -(y1 - h * (i + 0.72))); });
    ctx.restore();
  },
};
function drawCracks(ctx, x0, y0, x1, y1, k, seed) {
  ctx.strokeStyle = `rgba(20,16,14,${0.35 + k * 0.5})`; ctx.lineWidth = 0.012;
  const n = 1 + Math.floor(k * 4);
  for (let i = 0; i < n; i++) {
    let x = lerp(x0, x1, hash(seed, i)), y = lerp(y0, y1, hash(seed, i + 5));
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) { x += (hash(seed, i * 7 + s) - 0.5) * 0.35; y += (hash(seed, i * 3 + s + 2) - 0.5) * 0.35; ctx.lineTo(x, y); }
    ctx.stroke();
  }
}

/* ---------- building helper: local x is mirrored when flipped ---------- */
function Builder(s, x, f) {
  const MAT = { brick: 'stone', concrete: 'stone', plaster: 'stone', wood: 'wood', barn: 'wood', roof: 'wood', metal: 'metal', glass: 'glass' };
  const self = {
    X: (lx) => x + lx * f,
    box(x0, x1, y0, y1, style, o = {}) {
      const a = x + Math.min(x0 * f, x1 * f), b = x + Math.max(x0 * f, x1 * f);
      const hw = (b - a) / 2, hh = (y1 - y0) / 2;
      const mat = o.mat || MAT[style] || 'stone';
      const pc = s.addPiece({ x: (a + b) / 2, y: (y0 + y1) / 2, mat, hp: o.hp, draw: o.draw }, [{ shape: Sh.box(hw, hh), mat }], style, o.sup || []);
      pc.maxHp = pc.hp; pc.seed = Math.random() * 100;
      if (style === 'barn') pc.b.getUserData().flammable = true;
      return pc;
    },
    poly(pts, style, o = {}) {
      const mat = o.mat || MAT[style] || 'stone';
      const pc = s.addPiece({ x: 0, y: 0, mat, hp: o.hp, draw: o.draw }, [{ shape: Sh.poly(pts.map(([px, py]) => [x + px * f, py])), mat }], style, o.sup || []);
      pc.maxHp = pc.hp; pc.seed = Math.random() * 100;
      if (style === 'barn' || style === 'roof') pc.b.getUserData().flammable = true;
      return pc;
    },
    hingeDoor(itemId, lx, yTop, lintel, h) {
      const door = new Item(ITEM[itemId], self.X(lx), yTop - h / 2, false, 0);
      const j = G.world.createJoint(new PL.RevoluteJoint({ enableLimit: true, lowerAngle: -1.45, upperAngle: 1.45, enableMotor: true, maxMotorTorque: 4, motorSpeed: 0 }, lintel.b, door.body, v2(self.X(lx), yTop - 0.01)));
      door.joints.push(j);
      return door;
    },
  };
  return self;
}

/* ---------- props ---------- */
defItem({ id: 'sofa', name: 'Sofa', desc: 'A worn three-seater.', cat: 'props', mat: 'rubber', mass: 45, z: 11, minY: 0,
  fix: [{ box: [0.85, 0.12, 0, 0.3] }, { box: [0.85, 0.2, 0, 0.72, 0], density: 30 }, { box: [0.12, 0.17, -0.8, 0.45] }, { box: [0.12, 0.17, 0.8, 0.45] }],
  init(it) { it.body.getUserData().flammable = true; },
  draw(ctx) {
    fillRR(ctx, -0.85, 0.52, 1.7, 0.42, 0.08, '#5a6b7a', C.rim);
    fillRR(ctx, -0.92, 0.15, 1.84, 0.35, 0.06, '#4c5d6c', C.rim);
    for (const x of [-0.56, 0, 0.56]) fillRR(ctx, x - 0.27, 0.42, 0.54, 0.14, 0.05, '#64788a', 'rgba(0,0,0,0.3)', 0.008);
    fillRR(ctx, -0.98, 0.15, 0.2, 0.47, 0.06, '#506272', C.rim); fillRR(ctx, 0.78, 0.15, 0.2, 0.47, 0.06, '#506272', C.rim);
    fillRR(ctx, -0.8, 0.0, 0.06, 0.16, 0.01, '#2b2016'); fillRR(ctx, 0.74, 0.0, 0.06, 0.16, 0.01, '#2b2016');
  } });
defItem({ id: 'bed', name: 'Bed', desc: 'Single bed with a pillow.', cat: 'props', mat: 'wood', mass: 40, z: 11, minY: 0,
  fix: [{ box: [1.0, 0.16, 0, 0.32] }, { box: [0.05, 0.4, -0.98, 0.4] }],
  init(it) { breakable(it, 90, 4); },
  draw(ctx) {
    fillRR(ctx, -1.03, 0.0, 0.08, 0.82, 0.02, '#6b4a2e', C.rim);
    fillRR(ctx, -1.0, 0.12, 2.0, 0.2, 0.02, '#6b4a2e', C.rim);
    fillRR(ctx, -0.98, 0.3, 1.96, 0.16, 0.05, '#e9e4da', C.rim);
    fillRR(ctx, -0.35, 0.3, 1.33, 0.19, 0.06, '#4f78a8', 'rgba(0,0,0,0.3)', 0.01);
    fillRR(ctx, -0.92, 0.44, 0.42, 0.13, 0.06, '#f4f1ea', 'rgba(0,0,0,0.25)', 0.008);
    fillRR(ctx, 0.92, 0.0, 0.06, 0.14, 0.01, '#4a3220');
  } });
defItem({ id: 'haybale', name: 'Hay Bale', desc: 'Light, soft and very flammable.', cat: 'props', mat: 'wood', mass: 18, z: 12, minY: 0.3,
  fix: [{ box: [0.5, 0.3, 0, 0] }],
  init(it) { const ud = it.body.getUserData(); ud.flammable = true; breakable(it, 50, 2); },
  draw(ctx) {
    fillRR(ctx, -0.5, -0.3, 1.0, 0.6, 0.06, '#d7b45c', C.rim);
    ctx.strokeStyle = 'rgba(140,100,30,0.6)'; ctx.lineWidth = 0.008;
    for (let i = 0; i < 40; i++) { const x = -0.48 + hash(i, 1) * 0.96, y = -0.28 + hash(i, 2) * 0.56, a = (hash(i, 3) - 0.5) * 0.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 0.08, y + Math.sin(a) * 0.08); ctx.stroke(); }
    line(ctx, -0.2, -0.3, -0.2, 0.3, '#7a5a2a', 0.02); line(ctx, 0.2, -0.3, 0.2, 0.3, '#7a5a2a', 0.02);
  } });
defItem({ id: 'sandbag', name: 'Sandbags', desc: 'Heavy and soaks up bullets.', cat: 'props', mat: 'stone', mass: 45, z: 12, minY: 0.12,
  fix: [{ box: [0.38, 0.12, 0, 0] }],
  init(it) { it.body.getUserData().armor = 30; },
  draw(ctx) {
    fillRR(ctx, -0.38, -0.12, 0.76, 0.24, 0.1, '#a2915f', C.rim);
    line(ctx, -0.3, 0.0, 0.3, 0.02, 'rgba(60,50,30,0.4)', 0.01);
    for (const x of [-0.33, 0.33]) line(ctx, x, -0.1, x, 0.1, 'rgba(60,50,30,0.5)', 0.012);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < 12; i++) ctx.fillRect(-0.34 + hash(i, 4) * 0.68, -0.1 + hash(i, 5) * 0.2, 0.012, 0.012);
  } });
defItem({ id: 'bench', name: 'Park Bench', desc: 'Wooden slats on cast-iron legs.', cat: 'props', mat: 'wood', mass: 30, z: 11, minY: 0,
  fix: [{ box: [0.75, 0.04, 0, 0.44] }, { box: [0.75, 0.12, -0.02, 0.78, 0.0] }, { box: [0.04, 0.22, -0.6, 0.22], mat: 'metal' }, { box: [0.04, 0.22, 0.6, 0.22], mat: 'metal' }],
  init(it) { breakable(it, 70, 3); },
  draw(ctx) {
    for (const x of [-0.6, 0.6]) { fillPoly(ctx, [x - 0.06, 0, x + 0.06, 0, x + 0.03, 0.44, x - 0.03, 0.44], '#2a2c2f', C.rim); fillPoly(ctx, [x - 0.03, 0.44, x + 0.03, 0.44, x - 0.03, 0.92, x - 0.08, 0.92], '#2a2c2f'); }
    for (const y of [0.41, 0.46]) fillRR(ctx, -0.77, y - 0.02, 1.54, 0.04, 0.01, '#8d6440', 'rgba(0,0,0,0.3)', 0.006);
    for (const y of [0.68, 0.78, 0.88]) fillRR(ctx, -0.77, y - 0.03, 1.54, 0.05, 0.01, '#8d6440', 'rgba(0,0,0,0.3)', 0.006);
  } });
defItem({
  id: 'streetlamp', name: 'Street Lamp', desc: 'A tall lamp post. Shoot the lamp to put it out.', cat: 'props', mat: 'metal', static: true, z: 6, minY: 0,
  fix: [{ box: [0.06, 2.2, 0, 2.2] }, { box: [0.38, 0.03, 0.3, 4.32] }, { box: [0.16, 0.07, 0.62, 4.25] }],
  init(it) {
    it.st.on = true;
    const ud = it.body.getUserData();
    ud.onShot = (b, p) => { const lp = b.getLocalPoint(p); if (it.st.on && Math.abs(lp.x) > 0.35 && lp.y > 4.0) { it.st.on = false; Sound.play('glass', 0.7); debrisBurst(p.x, p.y, 0, -1, 10, 'rgba(255,240,200,0.8)', 2, 0.02); } };
    ud.onBlast = (b, k) => { if (k > 0.3) ud.onShot(b, it.wp(0.62, 4.2)); };
  },
  lightFx(it) {
    if (!it.st.on) return;
    const p = it.wp(0.62, 4.17);
    addLight(p.x, p.y - 1.2, 3.2, '255,210,140', 0.14); addLight(p.x, p.y, 0.5, '255,236,200', 0.7);
  },
  draw(ctx, it) {
    fillRR(ctx, -0.13, 0, 0.26, 0.35, 0.03, '#2f3236', C.rim);
    fillRR(ctx, -0.06, 0.3, 0.12, 4.05, 0.02, '#3a3e43', C.rim);
    line(ctx, -0.02, 0.4, -0.02, 4.3, 'rgba(255,255,255,0.08)', 0.02);
    ctx.strokeStyle = '#3a3e43'; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.moveTo(0, 4.2); ctx.quadraticCurveTo(0.05, 4.34, 0.5, 4.32); ctx.stroke();
    fillPoly(ctx, [0.44, 4.32, 0.8, 4.32, 0.76, 4.2, 0.48, 4.2], '#2f3236', C.rim);
    fillRR(ctx, 0.5, 4.14, 0.24, 0.07, 0.03, it.st && it.st.on === false ? '#4a4a44' : '#fff2cf');
  },
});
defItem({
  id: 'fuelpump', name: 'Fuel Pump', desc: 'Petrol dispenser. Shoot or burn it and it goes up in flames.', cat: 'explosives', mat: 'metal', mass: 120, z: 12, minY: 0,
  fix: [{ box: [0.28, 0.8, 0, 0.8] }],
  init(it) {
    const ud = it.body.getUserData();
    ud.hp = 60; ud.flammable = true;
    const boom = (delay) => {
      if (it.st.boom) return; it.st.boom = true;
      defer(() => { if (it.dead) return; const p = it.body.getPosition(); it.remove(); Combat.explode(p.x, p.y + 0.8, { r: 6, power: 140, dmg: 130, fire: true, shrapnel: 18 }); Combat.addFirePool(p.x, 0.02, 2.2, 14); }, delay);
    };
    ud.onShot = (b, p, dmg) => { ud.hp -= dmg; if (ud.hp <= 0) boom(0.05); else { it.st.leak = (it.st.leak || 0) + 1; if (Math.random() < 0.35) Combat.ignite(b, 4); } };
    ud.onBlast = (b, k) => { if (k > 0.15) boom(rand(0.1, 0.4)); };
    ud.onBreak = () => boom(0.05);
  },
  update(it) {
    const ud = it.body.getUserData();
    if (ud.burning > 0) { ud.hp -= 0.15; if (ud.hp <= 0) ud.onBreak(); }
    if (it.st.leak && Math.random() < 0.3 * Math.min(3, it.st.leak)) { const p = it.wp(0.1, 0.6); addP({ type: 'blood', x: p.x, y: p.y, vx: rand(-0.3, 0.3), vy: 0, life: 2, size: 0.015, color: 'rgba(180,160,90,0.7)' }); }
  },
  draw(ctx, it) {
    fillRR(ctx, -0.32, 0, 0.64, 0.1, 0.02, '#5b5e62');
    fillRR(ctx, -0.28, 0.08, 0.56, 1.52, 0.05, '#e9e7e2', C.rim);
    fillRR(ctx, -0.28, 1.36, 0.56, 0.24, 0.05, '#c42b28');
    fillRR(ctx, -0.2, 0.95, 0.4, 0.3, 0.03, '#1b2024', 'rgba(0,0,0,0.6)', 0.01);
    ctx.save(); ctx.scale(1, -1); ctx.fillStyle = '#7fe08a'; ctx.font = 'bold 0.08px monospace'; ctx.textAlign = 'center'; ctx.fillText('48.20', 0, -1.07); ctx.fillStyle = '#f2c230'; ctx.font = 'bold 0.06px monospace'; ctx.fillText('3.49/L', 0, -1.0); ctx.restore();
    for (let i = 0; i < 3; i++) fillRR(ctx, -0.19 + i * 0.14, 0.78, 0.1, 0.08, 0.02, ['#3a8e4c', '#c9a33a', '#2b2d30'][i]);
    fillRR(ctx, 0.22, 0.5, 0.1, 0.22, 0.02, '#2b2d30');
    ctx.strokeStyle = '#1b1c1e'; ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(0.25, 1.3); ctx.bezierCurveTo(0.6, 1.2, 0.55, 0.3, 0.3, 0.55); ctx.stroke();
    if (it.st && it.st.leak) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; for (let i = 0; i < Math.min(4, it.st.leak); i++) ctx.beginPath(), ctx.arc(-0.1 + i * 0.07, 0.45 + i * 0.13, 0.015, 0, TAU), ctx.fill(); }
  },
});
defItem({ id: 'barndoor', name: 'Barn Door', hidden: true, cat: 'structures', mat: 'wood', mass: 60, z: 6,
  fix: [{ box: [0.06, 1.38, 0, 0] }],
  init(it) { it.body.getUserData().flammable = true; breakable(it, 120, 5); },
  draw(ctx) { fillRR(ctx, -0.06, -1.38, 0.12, 2.76, 0.01, '#8a2f24', C.rim); line(ctx, -0.05, -1.3, 0.05, 1.3, '#f1ece2', 0.02); line(ctx, -0.05, 1.3, 0.05, -1.3, '#f1ece2', 0.02); } });
defItem({ id: 'steeldoor', name: 'Steel Door', hidden: true, cat: 'structures', mat: 'metal', mass: 90, z: 6,
  fix: [{ box: [0.06, 0.95, 0, 0] }],
  draw(ctx) { fillRR(ctx, -0.06, -0.95, 0.12, 1.9, 0.01, '#4f5a4a', C.rim); for (const y of [-0.7, 0, 0.7]) fillCircle(ctx, 0, y, 0.02, '#2a2d28'); } });
defItem({ id: 'acunit', name: 'AC Unit', hidden: true, cat: 'props', mat: 'metal', mass: 50, z: 11, minY: 0.3,
  fix: [{ box: [0.45, 0.3, 0, 0] }],
  draw(ctx) { fillRR(ctx, -0.45, -0.3, 0.9, 0.6, 0.03, '#c9ccc9', C.rim); fillCircle(ctx, 0.12, 0, 0.22, '#7c8288', 'rgba(0,0,0,0.4)', 0.01); for (let i = 0; i < 4; i++) { const a = G.time * 6 + i * TAU / 4; line(ctx, 0.12, 0, 0.12 + Math.cos(a) * 0.2, Math.sin(a) * 0.2, '#3a3e43', 0.02); } for (let y = -0.24; y < 0.25; y += 0.06) line(ctx, -0.4, y, -0.15, y, 'rgba(0,0,0,0.3)', 0.008); } });

/* ---------- buildings ---------- */
function buildTownhouse(x, y, flip) {
  const f = flip ? -1 : 1;
  const s = new Structure('Townhouse');
  const B = Builder(s, x, f);
  const wallA = Paint.plaster('#b6a289', 'rgba(255,255,255,0.18)'), wallB = Paint.plaster('#8f9ea9', 'rgba(255,255,255,0.18)');
  const found = B.box(-3.3, 3.3, 0, 0.2, 'concrete', { hp: 600 });
  const lint = B.box(-3.2, -2.95, 2.3, 3.0, 'brick', { draw: wallA, hp: 200 });
  const rLow = B.box(2.95, 3.2, 0.2, 1.0, 'brick', { draw: wallA, sup: [found], hp: 200 });
  B.box(3.045, 3.105, 1.0, 2.1, 'glass', { sup: [rLow] });
  const rUp = B.box(2.95, 3.2, 2.1, 3.0, 'brick', { draw: wallA, sup: [rLow], hp: 200 });
  const slab = B.box(-3.3, 3.3, 3.0, 3.22, 'concrete', { hp: 320, sup: [lint, rUp] });
  lint.supports = [slab];
  const ul = B.box(-3.2, -2.95, 3.22, 4.1, 'brick', { draw: wallB, sup: [slab], hp: 200 });
  B.box(-3.105, -3.045, 4.1, 5.1, 'glass', { sup: [ul] });
  const uu = B.box(-3.2, -2.95, 5.1, 6.0, 'brick', { draw: wallB, sup: [ul], hp: 200 });
  const ru = B.box(2.95, 3.2, 5.3, 6.0, 'brick', { draw: wallB, hp: 200 });
  const roof = B.box(-3.3, 3.3, 6.0, 6.22, 'concrete', { hp: 320, sup: [uu, ru] });
  ru.supports = [roof];
  const trim = Paint.plaster('#7d6c58');
  B.box(-3.3, -3.1, 6.22, 6.6, 'brick', { draw: trim, sup: [roof] });
  B.box(3.1, 3.3, 6.22, 6.6, 'brick', { draw: trim, sup: [roof] });
  const bal = B.box(3.3, 4.6, 3.0, 3.12, 'concrete', { sup: [slab] });
  B.box(4.52, 4.6, 3.12, 3.98, 'metal', { sup: [bal] });
  B.box(3.3, 4.6, 3.92, 3.98, 'metal', { sup: [bal] });
  B.hingeDoor('door', -3.075, 2.29, lint, 2.1);
  B.hingeDoor('door', 3.075, 5.29, ru, 2.1);
  // furniture
  new Item(ITEM.sofa, B.X(-1.2), 0.2, flip);
  new Item(ITEM.table, B.X(1.2), 0.2, flip);
  new Item(ITEM.chair, B.X(2.2), 0.2, !flip);
  new Item(ITEM.bed, B.X(-1.3), 3.22, flip);
  new Item(ITEM.crate_s, B.X(2.4), 3.47, false);
  new Item(ITEM.acunit, B.X(1.5), 6.52, flip);
  const lamp = new Item(ITEM.lampc, B.X(1.2), 5.2, false);
  makeRope(roof.b, lamp.body, v2(B.X(1.2), 6.0), lamp.body.getWorldPoint(v2(0, 0.08)), 0.7, false);
  const X = B.X, xa = Math.min(X(-2.95), X(2.95)), xb = Math.max(X(-2.95), X(2.95));
  new Backdrop((ctx) => {
    // ground floor: warm wallpaper, kitchen, stairs
    ctx.fillStyle = '#3b2f2a'; ctx.fillRect(xa, 0.2, xb - xa, 2.8);
    ctx.fillStyle = 'rgba(255,220,170,0.05)'; for (let xx = xa; xx < xb; xx += 0.28) ctx.fillRect(xx, 0.2, 0.1, 2.8);
    fillRR(ctx, Math.min(X(0.6), X(2.7)), 0.2, 2.1, 0.85, 0.02, '#5a4b40', 'rgba(0,0,0,0.4)', 0.02);
    ctx.fillStyle = '#c9c4bb'; ctx.fillRect(Math.min(X(0.6), X(2.7)), 1.0, 2.1, 0.05);
    fillRR(ctx, Math.min(X(0.7), X(2.6)), 1.7, 1.9, 0.6, 0.02, '#4e4038', 'rgba(0,0,0,0.4)', 0.02);
    ctx.strokeStyle = '#2a201a'; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.moveTo(X(-2.8), 0.25); ctx.lineTo(X(-0.4), 2.95); ctx.stroke();
    for (let i = 0; i < 9; i++) { const t = i / 9; fillRR(ctx, X(-2.8 + t * 2.4) - 0.14, 0.25 + t * 2.7, 0.28, 0.05, 0.01, '#5d4634'); }
    fillRR(ctx, Math.min(X(-2.4), X(-1.4)), 1.5, 1.0, 0.7, 0.01, '#2b2620', '#8a6a3a', 0.04);
    ctx.fillStyle = '#5d7a8c'; ctx.fillRect(Math.min(X(-2.33), X(-1.47)), 1.57, 0.86, 0.56);
    // upper floor: blue wallpaper, wardrobe, picture
    ctx.fillStyle = '#2c3440'; ctx.fillRect(xa, 3.22, xb - xa, 2.78);
    ctx.fillStyle = 'rgba(200,220,255,0.05)'; for (let yy = 3.3; yy < 6; yy += 0.3) ctx.fillRect(xa, yy, xb - xa, 0.08);
    fillRR(ctx, Math.min(X(1.6), X(2.7)), 3.22, 1.1, 2.0, 0.02, '#4a3a2c', 'rgba(0,0,0,0.5)', 0.02);
    line(ctx, X(2.15), 3.3, X(2.15), 5.15, 'rgba(0,0,0,0.5)', 0.02);
    fillRR(ctx, Math.min(X(-1.9), X(-0.7)), 4.3, 1.2, 0.8, 0.01, '#2b2620', '#c9a14a', 0.04);
    ctx.fillStyle = '#c96a4a'; ctx.beginPath(); ctx.arc(X(-1.3), 4.7, 0.22, 0, TAU); ctx.fill();
    // outside: rooftop antenna
    line(ctx, X(-2.2), 6.22, X(-2.2), 7.4, '#3a3e43', 0.04);
    for (let i = 0; i < 4; i++) line(ctx, X(-2.2) - 0.3 + i * 0.05, 7.0 + i * 0.1, X(-2.2) + 0.3 - i * 0.05, 7.0 + i * 0.1, '#3a3e43', 0.025);
  });
  return s;
}

function buildGasStation(x, y, flip) {
  const f = flip ? -1 : 1;
  const s = new Structure('Gas Station');
  const B = Builder(s, x, f);
  const shopWall = Paint.plaster('#d6d2c8', 'rgba(196,43,40,0.9)');
  // shop
  const floor = B.box(0.9, 6.1, 0, 0.15, 'concrete', { hp: 500 });
  B.box(0.98, 1.04, 0.15, 1.4, 'glass', { sup: [floor] });
  B.box(0.98, 1.04, 1.4, 2.6, 'glass', { sup: [floor] });
  const frame = B.box(0.9, 1.12, 2.6, 3.0, 'brick', { draw: shopWall });
  const back = B.box(5.85, 6.1, 0.15, 3.0, 'brick', { draw: shopWall, sup: [floor], hp: 220 });
  const roof = B.box(0.8, 6.2, 3.0, 3.22, 'concrete', { hp: 300, sup: [back] });
  frame.supports = [roof];
  B.box(1.5, 5.5, 3.22, 3.9, 'metal', { draw: Paint.sign(['MINI MART'], '#1f4e8c', '#ffffff'), sup: [roof] });
  // canopy and pumps
  const p1 = B.box(-6.2, -6.0, 0, 4.3, 'metal', { hp: 260 });
  const p2 = B.box(-1.8, -1.6, 0, 4.3, 'metal', { hp: 260 });
  B.box(-7.3, -0.5, 4.3, 4.75, 'metal', { draw: Paint.canopy, sup: [p1, p2], hp: 260 });
  B.box(-5.3, -2.5, 0, 0.16, 'concrete', { hp: 400 });
  new Item(ITEM.fuelpump, B.X(-4.6), 0.16, flip);
  new Item(ITEM.fuelpump, B.X(-3.2), 0.16, flip);
  // price board
  const pole = B.box(-9.25, -9.05, 0, 5.0, 'metal', { hp: 220 });
  B.box(-9.9, -8.4, 5.0, 6.5, 'metal', { draw: Paint.sign(['FUEL', 'REG 3.49', 'DSL 3.89'], '#c42b28', '#ffffff'), sup: [pole] });
  // props around the forecourt
  for (let i = 0; i < 3; i++) new Item(ITEM.tire, B.X(7.0), 0.36 + i * 0.5, false);
  spawnItem('barrel', B.X(7.9), 0.45);
  new Item(ITEM.crate_s, B.X(5.2), 0.4, false);
  const X = B.X;
  new Backdrop((ctx) => {
    const xa = Math.min(X(1.04), X(5.85)), xb = Math.max(X(1.04), X(5.85));
    ctx.fillStyle = '#2d3436'; ctx.fillRect(xa, 0.15, xb - xa, 2.85);
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; for (let xx = xa; xx < xb; xx += 0.3) ctx.fillRect(xx, 0.15, 0.02, 0.3);
    // shelves with goods
    const cols = ['#d94a3d', '#f2c230', '#3d8ed9', '#5fd38a', '#f08a3c', '#e7e2d6'];
    for (const sx of [2.0, 3.3]) {
      const a = Math.min(X(sx), X(sx + 1.0));
      fillRR(ctx, a, 0.15, 1.0, 1.9, 0.01, '#4a4f55', 'rgba(0,0,0,0.5)', 0.015);
      for (let r = 0; r < 4; r++) { ctx.fillStyle = '#6b7078'; ctx.fillRect(a, 0.3 + r * 0.45, 1.0, 0.03); for (let k = 0; k < 7; k++) { ctx.fillStyle = cols[(k + r * 2 + sx * 3) % cols.length]; ctx.fillRect(a + 0.05 + k * 0.135, 0.33 + r * 0.45, 0.09, 0.12 + (k % 3) * 0.05); } }
    }
    // drinks fridge with glow
    const fa = Math.min(X(4.6), X(5.75));
    fillRR(ctx, fa, 0.15, 1.15, 2.3, 0.02, '#20262b', 'rgba(255,255,255,0.15)', 0.02);
    ctx.fillStyle = 'rgba(160,220,255,0.18)'; ctx.fillRect(fa + 0.06, 0.25, 1.03, 2.1);
    for (let r = 0; r < 5; r++) for (let k = 0; k < 6; k++) { ctx.fillStyle = cols[(k * 2 + r) % cols.length]; ctx.fillRect(fa + 0.12 + k * 0.16, 0.35 + r * 0.4, 0.08, 0.2); }
    addLight(fa + 0.57, 1.3, 1.6, '170,220,255', 0.12);
    // counter + neon sign in the window
    fillRR(ctx, Math.min(X(1.2), X(1.9)), 0.15, 0.7, 1.0, 0.02, '#6b4a2e', 'rgba(0,0,0,0.4)', 0.015);
    ctx.save(); ctx.translate(X(1.6), 2.2); ctx.scale(1, -1); ctx.fillStyle = '#ff5a8a'; ctx.font = 'bold 0.28px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('OPEN', 0, 0); ctx.restore();
    addLight(X(1.6), 2.3, 1.0, '255,90,140', 0.3);
    // canopy downlights
    for (const lx of [-6.6, -5.2, -3.9, -2.6, -1.1]) { fillRR(ctx, X(lx) - 0.2, 4.24, 0.4, 0.06, 0.02, '#fffbe8'); addLight(X(lx), 3.6, 2.2, '255,246,220', 0.12); }
    // forecourt markings
    ctx.fillStyle = 'rgba(242,194,48,0.6)'; ctx.fillRect(Math.min(X(-7.2), X(-0.6)), 0.0, 6.6, 0.02);
  });
  return s;
}

function buildBarn(x, y, flip) {
  const f = flip ? -1 : 1;
  const s = new Structure('Barn');
  const B = Builder(s, x, f);
  const found = B.box(-4.1, 4.1, 0, 0.15, 'concrete', { hp: 500 });
  const header = B.box(-4.0, -3.75, 3.0, 3.6, 'barn', { draw: Paint.barn, hp: 160 });
  const rLow = B.box(3.75, 4.0, 0.15, 1.8, 'barn', { draw: Paint.barn, sup: [found], hp: 160 });
  B.box(3.845, 3.905, 1.8, 2.6, 'glass', { sup: [rLow] });
  const rUp = B.box(3.75, 4.0, 2.6, 3.6, 'barn', { draw: Paint.barn, sup: [rLow], hp: 160 });
  const loft = B.box(-0.8, 3.75, 3.6, 3.75, 'wood', { sup: [rUp], hp: 160 });
  const post = B.box(-0.9, -0.75, 0.15, 3.6, 'wood', { sup: [found], hp: 140 });
  loft.supports = [rUp, post];
  const shingle = Paint.shingle('#4b3f3a');
  const rl1 = B.poly([[-4.35, 3.55], [-4.1, 3.55], [-3.05, 5.45], [-3.3, 5.6]], 'roof', { draw: shingle, sup: [header], hp: 150 });
  const rl2 = B.poly([[-3.3, 5.6], [-3.05, 5.45], [0, 6.3], [0, 6.55]], 'roof', { draw: shingle, sup: [rl1], hp: 150 });
  const rr1 = B.poly([[4.35, 3.55], [4.1, 3.55], [3.05, 5.45], [3.3, 5.6]], 'roof', { draw: shingle, sup: [rUp], hp: 150 });
  B.poly([[3.3, 5.6], [3.05, 5.45], [0, 6.3], [0, 6.55]], 'roof', { draw: shingle, sup: [rr1], hp: 150 });
  header.supports = [rl1];
  B.hingeDoor('barndoor', -3.875, 2.99, header, 2.76);
  for (const [lx, ly] of [[0.6, 4.05], [1.7, 4.05], [1.15, 4.65], [2.9, 4.05]]) new Item(ITEM.haybale, B.X(lx), ly, false);
  new Item(ITEM.haybale, B.X(2.6), 0.45, false); new Item(ITEM.haybale, B.X(2.6), 1.06, false);
  spawnItem('pitchfork', B.X(1.4), 0.2, flip, Math.PI / 2 - 0.25);
  const lantern = new Item(ITEM.lampc, B.X(-2.2), 2.4, false);
  makeRope(header.b, lantern.body, v2(B.X(-2.2), 3.55), lantern.body.getWorldPoint(v2(0, 0.08)), 1.05, false);
  const X = B.X;
  new Backdrop((ctx) => {
    const xa = Math.min(X(-3.75), X(3.75)), xb = Math.max(X(-3.75), X(3.75));
    ctx.fillStyle = '#3a221b'; ctx.fillRect(xa, 0.15, xb - xa, 3.45);
    for (let xx = xa; xx < xb; xx += 0.17) line(ctx, xx, 0.15, xx, 3.6, 'rgba(0,0,0,0.35)', 0.01);
    ctx.fillStyle = '#2e1b16'; polyPath(ctx, [X(-4.1), 3.6, X(-3.1), 5.5, X(0), 6.35, X(3.1), 5.5, X(4.1), 3.6]); ctx.fill();
    ctx.strokeStyle = '#4a2e24'; ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.moveTo(X(-3.1), 3.65); ctx.lineTo(X(3.1), 5.4); ctx.moveTo(X(3.1), 3.65); ctx.lineTo(X(-3.1), 5.4); ctx.stroke();
    ctx.fillStyle = '#1b1210'; ctx.beginPath(); ctx.arc(X(0), 5.0, 0.35, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#6b6058'; ctx.lineWidth = 0.03;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(X(-1.6 + i * 0.25), 2.6); ctx.lineTo(X(-1.6 + i * 0.25), 1.9); ctx.stroke(); }
    line(ctx, X(-1.75), 2.62, X(-0.75), 2.62, '#5a4636', 0.06);
    ctx.fillStyle = 'rgba(215,180,92,0.6)'; for (let i = 0; i < 40; i++) ctx.fillRect(X(-3.6 + hash(i, 9) * 7), 0.15, 0.08, 0.02);
    // outside: gable trim and a weathervane
    line(ctx, X(0), 6.55, X(0), 7.3, '#2a2a2a', 0.04);
    fillPoly(ctx, [X(-0.3), 7.2, X(0.35), 7.2, X(0.25), 7.32, X(-0.3), 7.32], '#2a2a2a');
  });
  return s;
}

function buildBunker(x, y, flip) {
  const f = flip ? -1 : 1;
  const s = new Structure('Bunker');
  const B = Builder(s, x, f);
  const floor = B.box(-3.0, 3.0, 0, 0.3, 'concrete', { draw: Paint.bunker, hp: 900 });
  const lint = B.box(-3.0, -2.4, 2.2, 2.6, 'concrete', { draw: Paint.bunker, hp: 700 });
  const fl = B.box(2.4, 3.0, 0.3, 1.45, 'concrete', { draw: Paint.bunker, sup: [floor], hp: 900 });
  const fu = B.box(2.4, 3.0, 1.7, 2.6, 'concrete', { draw: Paint.bunker, hp: 900 });
  const roof = B.box(-3.3, 3.3, 2.6, 3.3, 'concrete', { draw: Paint.bunker, sup: [lint, fu], hp: 1100 });
  lint.supports = [roof]; fu.supports = [roof];
  B.hingeDoor('steeldoor', -2.7, 2.19, lint, 1.9);
  for (const [lx, ly] of [[3.6, 0.12], [4.35, 0.12], [3.95, 0.36], [3.6, 0.6], [4.35, 0.6], [3.95, 0.84]]) new Item(ITEM.sandbag, B.X(lx), ly, false);
  new Item(ITEM.mcrate, B.X(-1.6), 0.66, false);
  const lamp = new Item(ITEM.lampc, B.X(0.2), 1.75, false);
  makeRope(roof.b, lamp.body, v2(B.X(0.2), 2.6), lamp.body.getWorldPoint(v2(0, 0.08)), 0.6, false);
  const X = B.X;
  new Backdrop((ctx) => {
    // earth mound piled over the roof and sides
    ctx.fillStyle = '#2e2a20';
    ctx.beginPath(); ctx.moveTo(X(-6), 0); ctx.quadraticCurveTo(X(-4.5), 3.6, X(-1), 3.9); ctx.lineTo(X(1.5), 3.9); ctx.quadraticCurveTo(X(4.2), 3.6, X(5.5), 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a4a2a'; for (let i = 0; i < 26; i++) { const t = hash(i, 4); ctx.fillRect(X(-5 + t * 10) - 0.05, 3.2 + hash(i, 6) * 0.6, 0.04, 0.18); }
    ctx.fillStyle = '#2b2d2e'; ctx.fillRect(Math.min(X(-2.4), X(2.4)), 0.3, 4.8, 1.9);
    for (let i = 0; i < 4; i++) fillRR(ctx, Math.min(X(-2.2 + i * 0.5), X(-1.9 + i * 0.5)), 0.3, 0.3, 0.5, 0.02, '#556048');
    ctx.save(); ctx.translate(X(0), 1.6); ctx.scale(1, -1); ctx.fillStyle = 'rgba(230,220,190,0.55)'; ctx.font = 'bold 0.22px monospace'; ctx.textAlign = 'center'; ctx.fillText('B-07', 0, 0); ctx.restore();
  });
  return s;
}

/* pitchfork: three tines that all impale */
defItem({
  id: 'pitchfork', name: 'Pitchfork', desc: 'Three long tines. Skewers on a thrust.', cat: 'melee', mat: 'wood', mass: 2.0, bullet: true,
  fix: [{ box: [0.75, 0.018, 0, 0] }, { box: [0.025, 0.09, 0.78, 0], mat: 'metal' },
    ...[-0.075, 0, 0.075].map((y) => ({ poly: [[0.8, y + 0.011], [1.12, y + 0.004], [1.18, y], [1.12, y - 0.004], [0.8, y - 0.011]], mat: 'metal', ud: { sharp: 'tip', stab: 4, thr: 3, depth: 0.32, friction: 320, breakF: 9000 } }))],
  draw(ctx) {
    fillRR(ctx, -0.75, -0.018, 1.5, 0.036, 0.016, '#9a7148', C.rim);
    grainPoly(ctx, rectPts(-0.75, -0.018, 1.5, 0.036), 'rgba(60,35,15,0.3)', 0.01);
    fillRR(ctx, 0.74, -0.095, 0.07, 0.19, 0.02, '#5c636b', C.rim);
    for (const y of [-0.075, 0, 0.075]) fillPoly(ctx, [0.8, y + 0.011, 1.12, y + 0.004, 1.18, y, 1.12, y - 0.004, 0.8, y - 0.011], '#8f979f', C.rim);
  },
});

/* the street preset */
function buildTownStreet(x, y, flip) {
  const f = flip ? -1 : 1;
  const parts = [];
  parts.push(buildTownhouse(x - 16 * f, 0, flip));
  new Item(ITEM.streetlamp, x - 10.8 * f, 0, flip);
  new Item(ITEM.bench, x - 9.4 * f, 0.02, flip);
  parts.push(buildHouse(x - 3 * f, 0, flip));
  new Item(ITEM.streetlamp, x + 2.4 * f, 0, !flip);
  parts.push(buildGasStation(x + 13 * f, 0, flip));
  for (const lx of [-12.5, -8, 1, 4.6]) new Dummy(x + lx * f, 0, Math.random() < 0.5 ? 1 : -1);
  return parts[0];
}

/* ---------- catalog entries ---------- */
const bldIcon = (fn) => (ctx) => fn(ctx);
defItem({ id: 'townhouse', name: 'Townhouse', desc: 'Two storeys, balcony, furnished rooms, breakable windows.', cat: 'structures', ground: true,
  spawn: (x, y, f) => buildTownhouse(x, 0, f), bb: [-3.4, 0, 4.7, 7.5],
  ghost(ctx) { ctx.strokeStyle = 'rgba(242,194,48,0.7)'; ctx.lineWidth = 0.04; ctx.strokeRect(-3.3, 0, 6.6, 6.6); ctx.strokeRect(3.3, 3.0, 1.3, 1.0); },
  icon: bldIcon((ctx) => { fillRR(ctx, -3.3, 0, 6.6, 3.1, 0.05, '#b6a289'); fillRR(ctx, -3.3, 3.1, 6.6, 3.1, 0.05, '#8f9ea9'); fillRR(ctx, -3.3, 6.0, 6.6, 0.6, 0.05, '#7d6c58'); fillRR(ctx, 3.3, 3.0, 1.3, 0.9, 0.05, '#555'); for (const [x, y] of [[-2, 1.2], [1.2, 1.2], [-2, 4.3], [1.2, 4.3]]) fillRR(ctx, x, y, 1.0, 1.0, 0.05, '#6c93ad'); fillRR(ctx, -0.4, 0, 0.9, 2.1, 0.05, '#6b4a2e'); }) });
defItem({ id: 'gasstation', name: 'Gas Station', desc: 'Canopy, explosive fuel pumps, a mini mart with a glass front and a price sign.', cat: 'structures', ground: true,
  spawn: (x, y, f) => buildGasStation(x, 0, f), bb: [-10, 0, 8.4, 6.6],
  ghost(ctx) { ctx.strokeStyle = 'rgba(242,194,48,0.7)'; ctx.lineWidth = 0.05; ctx.strokeRect(0.9, 0, 5.2, 3.9); ctx.strokeRect(-7.3, 4.3, 6.8, 0.45); ctx.strokeRect(-9.9, 5, 1.5, 1.5); },
  icon: bldIcon((ctx) => { fillRR(ctx, 0.9, 0, 5.2, 3.2, 0.05, '#d6d2c8'); fillRR(ctx, 1.5, 3.2, 4, 0.7, 0.05, '#1f4e8c'); fillRR(ctx, 1.0, 0.2, 0.1, 2.4, 0.02, '#8fc3e0'); fillRR(ctx, -7.3, 4.3, 6.8, 0.45, 0.05, '#e8e8e4'); fillRR(ctx, -7.3, 4.45, 6.8, 0.16, 0.02, '#c42b28'); fillRR(ctx, -6.2, 0, 0.2, 4.3, 0.02, '#888'); fillRR(ctx, -1.8, 0, 0.2, 4.3, 0.02, '#888'); for (const x of [-4.9, -3.5]) fillRR(ctx, x, 0, 0.56, 1.6, 0.05, '#e9e7e2'); fillRR(ctx, -9.25, 0, 0.2, 5, 0.02, '#888'); fillRR(ctx, -9.9, 5, 1.5, 1.5, 0.05, '#c42b28'); }) });
defItem({ id: 'barn', name: 'Barn', desc: 'Red wooden barn with a hayloft. Burns down if you light it.', cat: 'structures', ground: true,
  spawn: (x, y, f) => buildBarn(x, 0, f), bb: [-4.4, 0, 4.4, 7.4],
  ghost(ctx) { ctx.strokeStyle = 'rgba(242,194,48,0.7)'; ctx.lineWidth = 0.04; ctx.strokeRect(-4, 0, 8, 3.6); ctx.beginPath(); ctx.moveTo(-4.3, 3.6); ctx.lineTo(-3.1, 5.5); ctx.lineTo(0, 6.4); ctx.lineTo(3.1, 5.5); ctx.lineTo(4.3, 3.6); ctx.stroke(); },
  icon: bldIcon((ctx) => { fillRR(ctx, -4, 0, 8, 3.7, 0.05, '#8a2f24'); fillPoly(ctx, [-4.35, 3.55, -3.1, 5.5, 0, 6.45, 3.1, 5.5, 4.35, 3.55], '#4b3f3a'); fillPoly(ctx, [-3.6, 3.6, -3.1, 5.0, 0, 5.8, 3.1, 5.0, 3.6, 3.6], '#8a2f24'); fillRR(ctx, -3.9, 0.1, 1.3, 2.8, 0.03, '#8a2f24', '#f1ece2', 0.12); fillRR(ctx, -0.6, 4.2, 1.2, 1.0, 0.03, '#2e1b16'); }) });
defItem({ id: 'bunker', name: 'Bunker', desc: 'Reinforced concrete pillbox with a firing slit, steel door and sandbags.', cat: 'structures', ground: true,
  spawn: (x, y, f) => buildBunker(x, 0, f), bb: [-6, 0, 5.6, 4],
  ghost(ctx) { ctx.strokeStyle = 'rgba(242,194,48,0.7)'; ctx.lineWidth = 0.05; ctx.strokeRect(-3.3, 0, 6.6, 3.3); },
  icon: bldIcon((ctx) => { ctx.fillStyle = '#3a3324'; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(-4.5, 3.6, -1, 3.9); ctx.lineTo(1.5, 3.9); ctx.quadraticCurveTo(4.2, 3.6, 5.5, 0); ctx.fill(); fillRR(ctx, -3.3, 0, 6.6, 3.3, 0.05, '#6b6e70'); fillRR(ctx, 2.3, 1.45, 0.8, 0.25, 0.02, '#111'); fillRR(ctx, -2.9, 0.3, 0.4, 1.9, 0.02, '#4f5a4a'); for (const [x, yy] of [[3.6, 0.12], [4.35, 0.12], [3.95, 0.36]]) fillRR(ctx, x - 0.38, yy - 0.12, 0.76, 0.24, 0.1, '#a2915f'); }) });
defItem({ id: 'townstreet', name: 'Town Street', desc: 'A whole street: townhouse, house, gas station, lamps, a bench and some locals.', cat: 'structures', ground: true,
  spawn: (x, y, f) => buildTownStreet(x, 0, f), bb: [-19.5, 0, 22, 7.5],
  ghost(ctx) { ctx.strokeStyle = 'rgba(242,194,48,0.7)'; ctx.lineWidth = 0.08; ctx.strokeRect(-19.3, 0, 6.6, 6.6); ctx.strokeRect(-6.5, 0, 7, 3.2); ctx.strokeRect(3.9, 0, 15.2, 6.5); },
  icon: bldIcon((ctx) => { fillRR(ctx, -19.3, 0, 6.6, 6.6, 0.1, '#b6a289'); fillRR(ctx, -6.5, 0, 7, 3.2, 0.1, '#4b4440'); fillPoly(ctx, [-6.9, 3.1, -3, 5, 0.9, 3.1], '#383c44'); fillRR(ctx, 13.9, 0, 5.2, 3.9, 0.1, '#d6d2c8'); fillRR(ctx, 5.7, 4.3, 6.8, 0.45, 0.1, '#e8e8e4'); fillRR(ctx, 6.8, 0, 0.2, 4.3, 0.05, '#888'); fillRR(ctx, 11.2, 0, 0.2, 4.3, 0.05, '#888'); for (const x of [-10.8, 2.4]) fillRR(ctx, x - 0.06, 0, 0.12, 4.4, 0.02, '#3a3e43'); }) });
