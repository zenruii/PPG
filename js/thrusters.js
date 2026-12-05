'use strict';
/* ============================================================
   Thrusters and rockets
   - Thruster:       welds onto whatever it is placed or dropped on,
                     F toggles a steady push along the way it points
   - Rocket Booster: welds on the same way; F lights 3.5 s of hard thrust
   - Firework:       a loose rocket, F launches it and it bursts at the top
   All push along their +x axis (the nozzle is at the back), so rotate
   them with Q / E while placing and flip with F.
   ============================================================ */

const contains = (o, p) => { for (let f = o.getFixtureList(); f; f = f.getNext()) if (!f.isSensor() && f.testPoint(p)) return true; return false; };
/* weld a body onto the thing it touches (not the ground) */
function attachTouching(b) {
  if (!b || b._dead) return null;
  for (let je = b.getJointList(); je; je = je.next) if (!je.joint._dead && je.joint.getType && je.joint.getType() === 'weld-joint') return null;
  const ab = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
  // bounds from the shapes at the body's current transform (the broadphase lags a step behind a setTransform)
  for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) { const q = new PL.AABB(); fx.getShape().computeAABB(q, b.getTransform(), 0); ab.x0 = Math.min(ab.x0, q.lowerBound.x); ab.y0 = Math.min(ab.y0, q.lowerBound.y); ab.x1 = Math.max(ab.x1, q.upperBound.x); ab.y1 = Math.max(ab.y1, q.upperBound.y); }
  const cand = new Set();
  G.world.queryAABB(new PL.AABB(v2(ab.x0 - 0.05, ab.y0 - 0.05), v2(ab.x1 + 0.05, ab.y1 + 0.05)), (fx) => { if (!fx.isSensor()) cand.add(fx.getBody()); return true; });
  const c = b.getWorldCenter();
  let best = null, bp = null, bd = 1e9;
  for (const o of cand) {
    if (o === b || o._dead) continue;
    const ou = o.getUserData();
    if (!ou || ou.isGround || !o.isDynamic() || sensorOnly(o)) continue;
    const p = touchPoint(b, o) || touchPoint(o, b) || (contains(o, c) ? c : null);
    if (!p) continue;
    // the heaviest thing touching it (a car's frame before a trim panel or its driver)
    const d = -o.getMass() + (ou.part ? 1e4 : 0);
    if (d < bd) { bd = d; best = o; bp = p; }
  }
  if (!best) return null;
  const w = weldBodies(b, best, bp, 60000);
  Sound.play('metal', 0.4);
  sparks(bp.x, bp.y, 0, 1, 6);
  return w;
}

/* exhaust: flame, smoke and a light behind the nozzle */
function exhaust(it, nx, size, dt) {
  const b = it.body, fw = it.fwd(), n = it.wp(nx, 0), v = b.getLinearVelocity();
  const k = Math.min(1, dt * 60);
  for (let i = 0; i < Math.ceil(2 * size * k); i++) {
    const s = rand(4, 9) * size;
    addP({ type: 'fire', x: n.x - fw.x * 0.04, y: n.y - fw.y * 0.04, vx: v.x - fw.x * s + rand(-0.6, 0.6), vy: v.y - fw.y * s + rand(-0.6, 0.6), life: rand(0.08, 0.2) * (0.7 + size * 0.4), size: rand(0.06, 0.12) * size });
  }
  if (Math.random() < 0.5 * k) smoke(n.x - fw.x * 0.3, n.y - fw.y * 0.3, 1, 0.08 * size, 'rgba(150,150,155,', 1.2, v.x * 0.3 - fw.x * 2, v.y * 0.3 - fw.y * 2);
  G.lights.push({ x: n.x - fw.x * 0.2, y: n.y - fw.y * 0.2, r: 1.6 * Math.sqrt(size), col: '255,170,80', a: 0.4, life: 0.05, max: 0.05 });
}
function push(it, F) {
  const b = it.body, fw = it.fwd();
  b.applyForce(v2(fw.x * F, fw.y * F), b.getWorldCenter(), true);
}
const drawNozzle = (ctx, x, r) => {
  ctx.fillStyle = '#3a3e45'; ctx.beginPath(); ctx.moveTo(x, -r * 0.55); ctx.lineTo(x - r * 0.9, -r); ctx.lineTo(x - r * 0.9, r); ctx.lineTo(x, r * 0.55); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 0.006; ctx.stroke();
};

defItem({
  id: 'thruster', name: 'Thruster', desc: 'Welds onto whatever it is placed or dropped on. F switches a steady push on and off. Rotate with Q / E while placing.', cat: 'misc', mat: 'metal', mass: 6, attach: true,
  fix: [{ box: [0.2, 0.09] }],
  activate(it) { it.st.on = !it.st.on; Sound.play(it.st.on ? 'whoosh' : 'click', 0.5); if (!it.st.on && it.hum) { it.hum.stop(); it.hum = null; } },
  update(it, dt) {
    if (!it.st.on) return;
    push(it, 1600);
    exhaust(it, -0.29, 1, dt);
    if (!it.hum) it.hum = Sound.hum(55, 0.05);
  },
  draw(ctx, it) {
    drawNozzle(ctx, -0.2, 0.09);
    fillRR(ctx, -0.2, -0.09, 0.4, 0.18, 0.03, '#5a616b', C.rim);
    fillRR(ctx, -0.12, -0.09, 0.03, 0.18, 0.004, 'rgba(0,0,0,0.3)');
    fillRR(ctx, 0.08, -0.06, 0.08, 0.12, 0.012, '#2a2d32');
    fillCircle(ctx, 0.12, 0, 0.025, it.st && it.st.on ? '#ff9a3c' : '#4a3a30');
    for (const x of [-0.05, 0.02]) line(ctx, x, -0.09, x, 0.09, 'rgba(0,0,0,0.25)', 0.006);
  },
});

defItem({
  id: 'booster', name: 'Rocket Booster', desc: 'A strap-on solid rocket. Welds onto what it touches; F lights it for 3.5 s of hard thrust. One use.', cat: 'misc', mat: 'metal', mass: 9, attach: true,
  fix: [{ box: [0.38, 0.1] }, { poly: [[0.38, 0.1], [0.55, 0], [0.38, -0.1]] }],
  activate(it) {
    if (it.st.lit || it.st.spent) return;
    it.st.lit = true; it.st.fuel = 3.5;
    Sound.play('rocket', 0.9);
  },
  update(it, dt) {
    const s = it.st;
    if (!s.lit) return;
    s.fuel -= dt;
    if (s.fuel <= 0) { s.lit = false; s.spent = true; if (it.hum) { it.hum.stop(); it.hum = null; } smoke(it.wp(-0.4, 0).x, it.wp(-0.4, 0).y, 6, 0.2, 'rgba(120,120,125,', 2); return; }
    push(it, 3600);
    exhaust(it, -0.48, 1.8, dt);
    if (!it.hum) it.hum = Sound.hum(42, 0.08);
    G.shake = Math.max(G.shake, 0.08);
  },
  draw(ctx, it) {
    const s = it.st || {};
    drawNozzle(ctx, -0.38, 0.1);
    fillRR(ctx, -0.38, -0.1, 0.76, 0.2, 0.03, s.spent ? '#6a6d72' : '#e6e3dc', C.rim);
    ctx.fillStyle = s.spent ? '#55585c' : '#c9262f'; ctx.beginPath(); ctx.moveTo(0.38, 0.1); ctx.lineTo(0.55, 0); ctx.lineTo(0.38, -0.1); ctx.closePath(); ctx.fill();
    for (const x of [-0.2, 0.05, 0.25]) line(ctx, x, -0.1, x, 0.1, 'rgba(0,0,0,0.18)', 0.008);
    if (!s.spent) { fillRR(ctx, -0.1, -0.035, 0.2, 0.07, 0.01, '#1d1f22'); ctx.fillStyle = '#f2c230'; ctx.fillRect(-0.08, -0.012, 0.16, 0.024); }
  },
});

defItem({
  id: 'firework', name: 'Firework Rocket', desc: 'F launches it along its stick. It climbs for a second, then bursts in a shower of sparks.', cat: 'misc', mat: 'plastic', mass: 0.5, bullet: true,
  fix: [{ box: [0.16, 0.03] }, { poly: [[0.16, 0.03], [0.24, 0], [0.16, -0.03]] }, { box: [0.22, 0.008, -0.36, 0], mat: 'wood' }],
  activate(it) {
    if (it.st.lit || it.st.done) return;
    it.st.lit = true; it.st.fuel = 1.2; it.st.col = pick(['255,90,90', '120,220,255', '255,220,90', '160,255,140', '230,140,255']);
    Sound.play('whoosh', 0.7);
  },
  update(it, dt) {
    const s = it.st;
    if (!s.lit) return;
    s.fuel -= dt;
    push(it, 13);
    // fins keep it flying straight: turn the nose into the direction of travel
    const b = it.body, v = b.getLinearVelocity(), sp = Math.hypot(v.x, v.y);
    if (sp > 2) { const fw = it.fwd(); const cr = fw.x * v.y - fw.y * v.x; b.applyTorque(cr / sp * 1.2 - b.getAngularVelocity() * 0.05, true); }
    exhaust(it, -0.17, 0.45, dt);
    if (s.fuel > 0) return;
    s.lit = false; s.done = true;
    const p = b.getPosition();
    defer(() => {
      if (it.dead) return;
      it.remove();
      Combat.explode(p.x, p.y, { r: 1.2, power: 8, dmg: 12, shrapnel: 0 });
      for (let i = 0; i < 70; i++) { const a = rand(0, TAU), sp2 = rand(3, 9); addP({ type: 'glow', x: p.x, y: p.y, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, life: rand(0.6, 1.4), size: rand(0.04, 0.08), col: s.col }); }
      G.lights.push({ x: p.x, y: p.y, r: 9, col: s.col, a: 0.7, life: 0.5, max: 0.5 });
      Sound.play('bang', 0.6);
    });
  },
  draw(ctx, it) {
    line(ctx, -0.58, 0, -0.14, 0, '#9a6c45', 0.014);
    fillRR(ctx, -0.16, -0.03, 0.32, 0.06, 0.008, '#c9262f', C.rim);
    for (const x of [-0.08, 0.02, 0.1]) line(ctx, x, -0.03, x, 0.03, 'rgba(255,255,255,0.5)', 0.008);
    ctx.fillStyle = '#e6e3dc'; ctx.beginPath(); ctx.moveTo(0.16, 0.03); ctx.lineTo(0.24, 0); ctx.lineTo(0.16, -0.03); ctx.closePath(); ctx.fill();
  },
});
