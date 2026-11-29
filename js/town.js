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
      defer(() => { if (it.dead) return; const p = it.body.getPosition(); it.remove(); Combat.explode(p.x, p.y + 0.8, { r: 6, power: 140, dmg: 130, shrapnel: 18 }); Combat.addFirePool(p.x, 0.02, 2.2, 14); }, delay);
    };
    ud.onShot = (b, p, dmg) => { ud.hp -= dmg; if (ud.hp <= 0) boom(0.05); else { it.st.leak = (it.st.leak || 0) + 1; } };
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

