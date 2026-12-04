'use strict';
/* ============================================================
   Arsenal, part two: weapons in the spirit of sci-fi and action
   classics (all original designs and names).
   ============================================================ */

/* ---------- lightning arcs (drawn by the renderer each frame) ---------- */
const Arcs = [];
function arcFx(x1, y1, x2, y2, col = '170,210,255', life = 0.1, w = 0.022) {
  if (Arcs.length > 160) Arcs.shift();
  Arcs.push({ x1, y1, x2, y2, col, life, max: life, w });
}
function drawArcs(ctx, dt) {
  if (!Arcs.length) return;
  ctx.globalCompositeOperation = THEME.blend;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let i = Arcs.length - 1; i >= 0; i--) {
    const a = Arcs[i];
    a.life -= dt;
    if (a.life <= 0) { Arcs.splice(i, 1); continue; }
    const k = a.life / a.max;
    const dx = a.x2 - a.x1, dy = a.y2 - a.y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const n = Math.max(4, Math.min(14, Math.round(L / 0.25)));
    const pts = [];
    for (let s = 0; s <= n; s++) {
      const t = s / n, j = s === 0 || s === n ? 0 : (Math.random() - 0.5) * Math.min(0.35, L * 0.18);
      pts.push([a.x1 + dx * t + nx * j, a.y1 + dy * t + ny * j]);
    }
    for (const [w, col] of [[a.w * 3.5, `rgba(${a.col},${0.3 * k})`], [a.w, `rgba(${a.col},${0.9 * k})`], [a.w * 0.4, `rgba(255,255,255,${k})`]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); pts.forEach(([x, y], s) => (s ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    }
  }
  ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
  ctx.globalCompositeOperation = 'source-over';
}
function zapDummy(d, part, pt, dmg, tase) {
  if (!d || d.dead) return;
  d.hurt(part, dmg, 'energy');
  if (tase) d.tase(tase, pt);
  if (pt) d.addBurn(part, pt, 1.4, 0.025);
  d.log('Electrocuted · ' + part.label);
}

/* ---------- Freeze Ray: hold to spray a freezing beam ---------- */
defItem({
  id: 'freezeray', name: 'Freeze Ray', desc: 'Hold to fire a freezing beam. Frozen dummies turn to statues, and a hard knock shatters their limbs.', cat: 'scifi', mat: 'metal', mass: 3.2, bullet: true,
  fix: [{ box: [0.26, 0.06, 0.02, 0.03] }, { box: [0.12, 0.03, 0.36, 0.04] }, { box: [0.03, 0.07, -0.1, -0.08] }],
  activate(it) { it.st.on = 0.1; },
  hold(it) { it.st.on = 0.1; },
  update(it, dt) {
    if (!(it.st.on > 0)) { if (it.hum) { it.hum.stop(); it.hum = null; } return; }
    it.st.on -= dt;
    if (!it.hum) it.hum = Sound.hum(220, 0.03);
    const m = it.wp(0.5, 0.04), f = it.fwd();
    const far = v2(m.x + f.x * 9, m.y + f.y * 9);
    const h = rayFirst(m, far, (fx) => fx.getBody() !== it.body);
    const end = h ? h.p : far;
    G.beams.push({ x1: m.x, y1: m.y, x2: end.x, y2: end.y, life: 0.04, max: 0.04, col: '160,225,255', w: 0.045 });
    if (Math.random() < 0.8) addP({ type: 'smoke', x: lerp(m.x, end.x, Math.random()), y: lerp(m.y, end.y, Math.random()), vx: rand(-0.3, 0.3), vy: rand(-0.2, 0.3), life: 0.9, size: 0.07, col: 'rgba(210,240,255,' });
    if (h) {
      const ud = h.body.getUserData();
      if (ud.part) ud.ent.chill(dt * 0.85);
      if (ud.burning) ud.burning = Math.max(0, ud.burning - dt * 6);
      if (Math.random() < 0.4) debrisBurst(h.p.x, h.p.y, h.n.x, h.n.y, 1, 'rgba(220,245,255,0.9)', 1.5, 0.02);
      if (h.body.isDynamic()) { const v = h.body.getLinearVelocity(); h.body.setLinearVelocity(v2(v.x * 0.995, v.y)); }
    }
    addLight(m.x, m.y, 0.6, '160,225,255', 0.5);
  },
  draw(ctx, it) {
    fillRR(ctx, -0.13, -0.15, 0.05, 0.12, 0.012, '#2b3038', C.rim);
    fillRR(ctx, -0.26, -0.03, 0.56, 0.12, 0.05, '#dfe6ec', C.rim);
    fillRR(ctx, -0.2, 0.09, 0.3, 0.07, 0.03, '#8fd3ff', 'rgba(0,0,0,0.3)', 0.008);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(-0.17, 0.12, 0.08, 0.015);
    for (let i = 0; i < 4; i++) fillRR(ctx, 0.3 + i * 0.045, -0.01, 0.025, 0.1, 0.008, '#7bb8e0', C.rim);
    fillRR(ctx, 0.47, 0.0, 0.04, 0.08, 0.01, '#2b3038');
    fillCircle(ctx, 0.0, 0.03, 0.025, it.st && it.st.on > 0 ? '#e8f8ff' : '#5f9fca');
  },
});

/* ---------- Tesla Gun: chain lightning ---------- */
defItem({
  id: 'teslagun', name: 'Tesla Gun', desc: 'Hold to throw lightning that jumps from target to target and makes them convulse.', cat: 'scifi', mat: 'metal', mass: 4, bullet: true,
  fix: [{ box: [0.24, 0.07, 0.0, 0.03] }, { box: [0.1, 0.04, 0.32, 0.04] }, { box: [0.03, 0.07, -0.1, -0.09] }],
  activate(it) { it.st.on = 0.1; },
  hold(it) { it.st.on = 0.1; },
  update(it, dt) {
    if (!(it.st.on > 0)) { if (it.hum) { it.hum.stop(); it.hum = null; } return; }
    it.st.on -= dt;
    if (!it.hum) it.hum = Sound.hum(110, 0.04);
    it.st.zt = (it.st.zt || 0) - dt;
    const m = it.wp(0.44, 0.04);
    addLight(m.x, m.y, 0.9, '170,210,255', 0.6);
    if (it.st.zt > 0) return;
    it.st.zt = 0.08;
    const f = it.fwd(), a0 = Math.atan2(f.y, f.x);
    let best = null, bd = 7.5;
    for (const d of G.dummies) {
      if (d.dead) continue;
      const c = d.parts.chest.body.getPosition();
      const dx = c.x - m.x, dy = c.y - m.y, dd = Math.hypot(dx, dy);
      if (dd > bd || Math.abs(angNorm(Math.atan2(dy, dx) - a0)) > 0.5) continue;
      const h = rayFirst(m, c, (fx) => fx.getBody() !== it.body);
      if (h && entOf(h.body) === d) { best = { d, p: h.p, part: h.body.getUserData().part }; bd = dd; }
    }
    Sound.play('zap', 0.4, 0.05);
    if (!best) {
      const a = a0 + rand(-0.5, 0.5), L = rand(0.6, 2.2);
      const end = v2(m.x + Math.cos(a) * L, m.y + Math.sin(a) * L);
      const h = rayFirst(m, end, (fx) => fx.getBody() !== it.body);
      arcFx(m.x, m.y, h ? h.p.x : end.x, h ? h.p.y : end.y);
      if (h) sparks(h.p.x, h.p.y, h.n.x, h.n.y, 3, '#bfe4ff', 3);
      return;
    }
    arcFx(m.x, m.y, best.p.x, best.p.y);
    zapDummy(best.d, best.part, best.p, 3, 0.7);
    // chain to up to three more dummies nearby
    const hit = new Set([best.d]);
    let from = best.d.parts.chest.body.getPosition();
    for (let k = 0; k < 3; k++) {
      let nxt = null, nd = 3.2;
      for (const d of G.dummies) {
        if (hit.has(d) || d.dead) continue;
        const c = d.parts.chest.body.getPosition(), dd = Math.hypot(c.x - from.x, c.y - from.y);
        if (dd < nd) { nd = dd; nxt = d; }
      }
      if (!nxt) break;
      const c = nxt.parts.chest.body.getPosition();
      arcFx(from.x, from.y, c.x, c.y);
      zapDummy(nxt, nxt.parts.chest, c, 2.5, 0.7);
      hit.add(nxt); from = c;
    }
  },
  draw(ctx, it) {
    fillRR(ctx, -0.125, -0.16, 0.05, 0.12, 0.012, '#4a3526', C.rim);
    fillRR(ctx, -0.24, -0.04, 0.48, 0.14, 0.03, '#7a5a36', C.rim);
    for (let i = 0; i < 6; i++) fillRR(ctx, -0.2 + i * 0.07, -0.05, 0.03, 0.16, 0.008, C.brass);
    fillRR(ctx, 0.22, 0.0, 0.2, 0.08, 0.02, '#3a3e44', C.rim);
    for (let i = 0; i < 3; i++) { ctx.strokeStyle = '#c87533'; ctx.lineWidth = 0.012; ctx.beginPath(); ctx.ellipse(0.27 + i * 0.05, 0.04, 0.012, 0.055, 0, 0, TAU); ctx.stroke(); }
    fillCircle(ctx, 0.44, 0.04, 0.035, '#9aa2ac', C.rim);
    fillCircle(ctx, 0.44, 0.04, 0.018, it.st && it.st.on > 0 ? '#e8f4ff' : '#8fb7e0');
    fillCircle(ctx, -0.05, 0.13, 0.04, 'rgba(150,200,255,0.55)', '#c9a14a', 0.01);
  },
});

/* ---------- Plasma Cutter: a horizontal line of cutting bolts ---------- */
defItem({
  id: 'cutter', name: 'Plasma Cutter', desc: 'Mining tool that fires a short line of plasma. Slices limbs off cleanly.', cat: 'scifi', mat: 'metal', mass: 2.4, bullet: true,
  fix: [{ box: [0.2, 0.07, 0.04, 0.0] }, { box: [0.03, 0.06, -0.06, -0.11] }],
  activate(it) {
    if (it.cool > 0) return;
    it.cool = 0.55;
    const f = it.fwd(), n = it.body.getWorldVector(v2(0, it.sy));
    for (const o of [-0.1, 0, 0.1]) {
      const m = it.wp(0.26, o);
      Combat.addProjectile({ x: m.x, y: m.y, vx: f.x * 38, vy: f.y * 38, life: 1.2, dmg: 30, cut: 30, knock: 3, size: 0.03, col: '110,190,255', src: it.body, label: 'Plasma cut', trail: 0.12 });
    }
    it.body.applyLinearImpulse(v2(-f.x * 1.2, -f.y * 1.2), it.body.getWorldCenter(), true);
    Sound.play('plasma', 0.8); Sound.play('energy_hit', 0.3);
    const c = it.wp(0.26, 0); G.lights.push({ x: c.x, y: c.y, r: 1.3, col: '110,190,255', a: 0.6, life: 0.08, max: 0.08 });
    it.st.shot = G.time;
  },
  draw(ctx, it) {
    fillRR(ctx, -0.085, -0.17, 0.05, 0.12, 0.012, '#2b2d30', C.rim);
    fillRR(ctx, -0.16, -0.07, 0.4, 0.14, 0.03, '#c8872f', C.rim);
    fillRR(ctx, -0.16, -0.07, 0.4, 0.04, 0.02, '#8a5a1e');
    for (const y of [-0.1, 0, 0.1]) { fillRR(ctx, 0.22, y - 0.018, 0.05, 0.036, 0.008, '#3a3e44', C.rim); fillCircle(ctx, 0.27, y, 0.012, G.time - (it.st.shot || -9) < 0.1 ? '#e6f4ff' : '#6fb6ff'); }
    fillRR(ctx, -0.12, 0.07, 0.24, 0.05, 0.015, '#3a3e44');
    for (let i = 0; i < 3; i++) fillRR(ctx, -0.1 + i * 0.03, 0.08, 0.015, 0.03, 0.004, i < 2 ? '#6fb6ff' : '#2b2d30');
  },
});

/* ---------- Ray Gun: retro green blaster ---------- */
defItem({
  id: 'raygun', name: 'Ray Gun', desc: 'Retro space-age blaster. Green bolts burst on impact.', cat: 'scifi', mat: 'metal', mass: 1.1, bullet: true,
  fix: [{ box: [0.13, 0.05, 0.03, 0.03] }, { poly: [[-0.06, 0.0], [0.0, 0.0], [-0.04, -0.11], [-0.09, -0.1]] }],
  activate(it) {
    if (it.cool > 0) return;
    it.cool = 0.35;
    const f = it.fwd(), m = it.wp(0.22, 0.03);
    Combat.addProjectile({ x: m.x, y: m.y, vx: f.x * 28, vy: f.y * 28, life: 2, dmg: 26, knock: 5, size: 0.08, col: '120,255,130', src: it.body, label: 'Ray burn', splash: { r: 1.3, power: 22, dmg: 25 }, trail: 0.3 });
    Sound.play('plasma', 0.7); Sound.play('zap', 0.4);
    G.lights.push({ x: m.x, y: m.y, r: 1.4, col: '120,255,130', a: 0.6, life: 0.08, max: 0.08 });
  },
  draw(ctx) {
    fillPoly(ctx, [-0.06, 0.0, 0.0, 0.0, -0.04, -0.11, -0.09, -0.1], '#b0201f', C.rim);
    ctx.beginPath(); ctx.ellipse(-0.02, 0.035, 0.1, 0.055, 0, 0, TAU); ctx.fillStyle = '#c9d1d8'; ctx.fill(); ctx.strokeStyle = C.rim; ctx.lineWidth = 0.008; ctx.stroke();
    for (const x of [0.06, 0.1, 0.14]) { ctx.beginPath(); ctx.ellipse(x, 0.035, 0.012, 0.05 - (x - 0.06) * 0.25, 0, 0, TAU); ctx.fillStyle = '#e1b84a'; ctx.fill(); }
    fillRR(ctx, 0.06, 0.02, 0.15, 0.03, 0.01, '#9aa2ac');
    fillCircle(ctx, 0.215, 0.035, 0.018, '#7dff8a');
    fillPoly(ctx, [-0.12, 0.035, -0.17, 0.09, -0.14, 0.035], '#b0201f'); fillPoly(ctx, [-0.12, 0.035, -0.17, -0.02, -0.14, 0.035], '#b0201f');
    fillCircle(ctx, -0.03, 0.05, 0.02, 'rgba(125,255,138,0.7)');
  },
});

/* ---------- Plasma Cannon: charge, then a slow orb of doom ---------- */
class PlasmaOrb extends Entity {
  constructor(x, y, vx, vy, src) { super('orb'); this.name = 'Plasma Orb'; this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.src = src; this.t = 0; this.zap = 0; this.z = 60; }
  update(dt) {
    this.t += dt;
    const ox = this.x, oy = this.y;
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (Math.random() < 0.6) addP({ type: 'glow', x: ox, y: oy, vx: rand(-0.5, 0.5), vy: rand(-0.5, 0.5), life: 0.5, size: 0.15, col: '120,255,140' });
    this.zap -= dt;
    if (this.zap <= 0) {
      this.zap = 0.12;
      for (const d of G.dummies) {
        if (d.dead) continue;
        const c = d.parts.chest.body.getPosition();
        if (Math.hypot(c.x - this.x, c.y - this.y) < 4) { arcFx(this.x, this.y, c.x, c.y, '130,255,150', 0.1, 0.03); zapDummy(d, d.parts.chest, c, 7, 0.5); }
      }
      Sound.play('zap', 0.5, 0.05);
    }
    const h = rayFirst(v2(ox, oy), v2(this.x, this.y), (fx) => fx.getBody() !== this.src && !fx.getBody().getUserData().part);
    if (h || this.t > 6) {
      const p = h ? h.p : v2(this.x, this.y);
      this.remove();
      Combat.explode(p.x, p.y, { r: 5.5, power: 110, dmg: 150 });
      for (let i = 0; i < 40; i++) addP({ type: 'glow', x: p.x, y: p.y, vx: rand(-8, 8), vy: rand(-8, 8), life: rand(0.3, 0.9), size: rand(0.1, 0.25), col: '120,255,140' });
      G.lights.push({ x: p.x, y: p.y, r: 9, col: '120,255,140', a: 1, life: 0.4, max: 0.4 });
    }
  }
  draw(ctx) {
    ctx.globalCompositeOperation = THEME.blend;
    glow(ctx, this.x, this.y, 1.1, '90,255,120', 0.6);
    glow(ctx, this.x, this.y, 0.45, '220,255,220', 0.9);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(200,255,200,0.7)'; ctx.lineWidth = 0.02;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(this.x, this.y, 0.3, 0.12, G.time * 4 + i * 1.05, 0, TAU); ctx.stroke(); }
    addLight(this.x, this.y, 3.5, '90,255,120', 0.4);
  }
}
defItem({
  id: 'plasmacannon', name: 'Plasma Cannon', desc: 'Charges for a second, then launches a slow orb that zaps everything nearby before it detonates.', cat: 'scifi', mat: 'metal', mass: 12, bullet: true,
  fix: [{ box: [0.4, 0.12, 0.05, 0.03] }, { box: [0.14, 0.08, 0.55, 0.03] }, { box: [0.035, 0.08, -0.1, -0.15] }],
  activate(it) {
    if (it.cool > 0 || it.st.charging) return;
    it.st.charging = G.time;
    Sound.play('charge', 1);
    defer(() => {
      if (it.dead) return;
      it.st.charging = 0; it.cool = 3;
      const f = it.fwd(), m = it.wp(0.75, 0.03);
      new PlasmaOrb(m.x + f.x * 0.3, m.y + f.y * 0.3, f.x * 9, f.y * 9, it.body);
      it.body.applyLinearImpulse(v2(-f.x * 25, -f.y * 25), m, true);
      G.shake = Math.max(G.shake, 0.5);
      Sound.play('rail', 1); Sound.play('small_explosion', 0.5);
    }, 1.0);
  },
  lightFx(it) {
    const c = it.wp(0.1, 0.03);
    const k = it.st.charging ? Math.min(1, (G.time - it.st.charging)) : 0.2;
    addLight(c.x, c.y, 0.5 + k, '90,255,120', 0.3 + k * 0.5);
  },
  draw(ctx, it) {
    const k = it.st && it.st.charging ? Math.min(1, G.time - it.st.charging) : 0;
    fillRR(ctx, -0.135, -0.23, 0.07, 0.16, 0.015, '#2b2d30', C.rim);
    fillRR(ctx, -0.36, -0.09, 0.82, 0.24, 0.05, '#3b4048', C.rim);
    fillRR(ctx, -0.36, -0.09, 0.82, 0.06, 0.03, '#2c3036');
    fillRR(ctx, -0.25, 0.1, 0.5, 0.1, 0.03, '#2c3036', C.rim);
    for (let i = 0; i < 5; i++) fillRR(ctx, -0.2 + i * 0.1, -0.06, 0.05, 0.18, 0.01, `rgba(${90 + k * 140},255,${120 + k * 100},${0.5 + k * 0.5})`);
    fillRR(ctx, 0.42, -0.06, 0.28, 0.18, 0.04, '#4a5058', C.rim);
    fillCircle(ctx, 0.7, 0.03, 0.07, '#1b1d20', C.rim);
    fillCircle(ctx, 0.7, 0.03, 0.045, `rgba(120,255,140,${0.4 + k * 0.6})`);
    for (const [x, y] of [[-0.32, 0.1], [0.4, 0.1], [-0.32, -0.06], [0.4, -0.06]]) fillCircle(ctx, x, y, 0.012, '#8a9099');
  },
});

/* ---------- Twin Laser Staff ---------- */
energyBlade('laserstaff', 'Twin Laser Staff', 'A laser blade at both ends of a long hilt. Activate to ignite.', '255,70,60',
  [[0.16, 0, 1.0, 0], [-0.16, 0, -1.0, 0]],
  (ctx) => {
    fillRR(ctx, -0.2, -0.022, 0.4, 0.044, 0.01, '#3a3d42', C.rim);
    for (let i = 0; i < 6; i++) fillRR(ctx, -0.15 + i * 0.05, -0.025, 0.015, 0.05, 0.004, '#9aa1aa');
    fillRR(ctx, 0.15, -0.03, 0.05, 0.06, 0.008, '#5b616a', C.rim); fillRR(ctx, -0.2, -0.03, 0.05, 0.06, 0.008, '#5b616a', C.rim);
    fillRR(ctx, -0.01, 0.018, 0.02, 0.014, 0.003, '#d33');
  },
  (ctx, e) => {
    ctx.lineCap = 'round';
    for (const s of [1, -1]) {
      line(ctx, s * 0.2, 0, s * (0.2 + 0.8 * e), 0, 'rgba(255,50,40,0.45)', 0.07);
      line(ctx, s * 0.2, 0, s * (0.2 + 0.8 * e), 0, 'rgba(255,90,70,0.8)', 0.04);
      line(ctx, s * 0.2, 0, s * (0.2 + 0.8 * e), 0, 'rgba(255,235,230,1)', 0.018);
    }
    ctx.lineCap = 'butt';
  });
ITEM.laserstaff.bb = [-1.02, -0.06, 1.02, 0.06];
ITEM.laserstaff.fix = [{ box: [0.2, 0.022, 0, 0] }];

/* ---------- Chainsword ---------- */
defItem({
  id: 'chainsword', name: 'Chainsword', desc: 'A sword with a motorised chain edge. Activate to rev it up.', cat: 'melee', mat: 'metal', mass: 4.2, bullet: true,
  fix: [{ box: [0.12, 0.025, -0.13, 0] }, { box: [0.03, 0.09, 0.0, 0.0] }, { box: [0.4, 0.05, 0.43, 0.0], ud: { saw: true } }],
  init(it) { it.st.on = false; it.st.chain = 0; },
  activate(it) { it.st.on = !it.st.on; Sound.play(it.st.on ? 'energy_on' : 'energy_off', 0.5); if (it.st.on && !it.hum) it.hum = Sound.hum(52, 0.07); if (!it.st.on && it.hum) { it.hum.stop(); it.hum = null; } },
  update(it, dt) {
    if (!it.st.on) { it.st.inside = null; return; }
    it.st.chain += dt * 10;
    bladeCut(it, [[0.06, 0.055, 0.82, 0.055], [0.06, 0, 0.86, 0], [0.06, -0.055, 0.82, -0.055], [0.85, 0.035, 0.85, -0.035]], 'saw', dt, 80);
    it.body.applyForceToCenter(v2(rand(-10, 10), rand(-10, 10)), true);
  },
  draw(ctx, it) {
    fillRR(ctx, -0.26, -0.026, 0.26, 0.052, 0.012, '#2a2a2e', C.rim);
    for (let i = 0; i < 6; i++) line(ctx, -0.24 + i * 0.04, -0.026, -0.23 + i * 0.04, 0.026, 'rgba(201,161,74,0.6)', 0.006);
    fillCircle(ctx, -0.27, 0, 0.032, C.brass, C.rim);
    fillRR(ctx, -0.035, -0.1, 0.07, 0.2, 0.02, '#8f2b24', C.rim);
    fillRR(ctx, 0.03, -0.05, 0.82, 0.1, 0.04, '#5a6069', C.rim);
    fillRR(ctx, 0.06, -0.025, 0.7, 0.05, 0.02, '#3a3e44');
    const off = ((it.st.chain || 0) % 1) * 0.035;
    ctx.fillStyle = '#c9ced4';
    for (let x = 0.05 + off; x < 0.84; x += 0.035) { fillPoly(ctx, [x, 0.05, x + 0.02, 0.05, x + 0.012, 0.07], '#c9ced4'); fillPoly(ctx, [x, -0.05, x + 0.02, -0.05, x + 0.012, -0.07], '#c9ced4'); }
    fillPoly(ctx, [0.85, 0.05, 0.9, 0.0, 0.85, -0.05], '#c9ced4', C.rim);
  },
});

/* ---------- Thunder Hammer: lightning shockwave on a hard hit ---------- */
defItem({
  id: 'thunderhammer', name: 'Thunder Hammer', desc: 'A heavy warhammer with charged coils. A hard hit releases a lightning shockwave.', cat: 'melee', mat: 'metal', mass: 7, bullet: true, blunt: 3.4,
  fix: [{ box: [0.42, 0.024, 0, 0], density: 25 }, { box: [0.11, 0.15, 0.5, 0], density: 220 }],
  init(it) {
    it.body.getUserData().onImpact = (b, dv) => {
      if (dv < 4.5 || G.time - (it.st.last || -9) < 1.2) return;
      it.st.last = G.time;
      const c = it.wp(0.5, 0);
      G.lights.push({ x: c.x, y: c.y, r: 5, col: '150,200,255', a: 1, life: 0.3, max: 0.3 });
      addP({ type: 'ring', x: c.x, y: c.y, life: 0.35, size: 2.8 });
      for (let i = 0; i < 7; i++) { const a = rand(0, TAU), L = rand(0.8, 2.4); arcFx(c.x, c.y, c.x + Math.cos(a) * L, Math.max(0, c.y + Math.sin(a) * L), '150,200,255', 0.2, 0.03); }
      Sound.play('small_explosion', 0.7); Sound.play('zap', 1); Sound.play('rail', 0.4);
      G.shake = Math.max(G.shake, 0.45);
      for (const ob of queryBodies(c.x, c.y, 2.6)) {
        if (ob === b || !ob.isDynamic()) continue;
        const q = ob.getWorldCenter(), dx = q.x - c.x, dy = q.y - c.y, dd = Math.hypot(dx, dy) || 1;
        if (dd > 2.6) continue;
        const k = 1 - dd / 2.6, imp = 26 * k * Math.pow(ob.getMass(), 0.6);
        ob.applyLinearImpulse(v2(dx / dd * imp, dy / dd * imp + imp * 0.3), q, true);
        const ud = ob.getUserData();
        if (ud.part && ud.part.n === 'chest') zapDummy(ud.ent, ud.part, q, 12 * k + 4, 1.6);
      }
    };
  },
  lightFx(it) { const c = it.wp(0.5, 0); addLight(c.x, c.y, 0.45, '150,200,255', 0.35 + 0.15 * Math.sin(G.time * 7)); },
  draw(ctx) {
    fillRR(ctx, -0.42, -0.024, 0.84, 0.048, 0.015, '#3a2a20', C.rim);
    for (let i = 0; i < 8; i++) line(ctx, -0.4 + i * 0.03, -0.024, -0.39 + i * 0.03, 0.024, 'rgba(201,161,74,0.55)', 0.007);
    fillCircle(ctx, -0.43, 0, 0.035, C.brass, C.rim);
    fillRR(ctx, 0.38, -0.155, 0.24, 0.31, 0.04, '#4a5058', C.rim);
    fillRR(ctx, 0.36, -0.17, 0.28, 0.05, 0.02, C.brass, C.rim); fillRR(ctx, 0.36, 0.12, 0.28, 0.05, 0.02, C.brass, C.rim);
    for (let i = 0; i < 3; i++) fillRR(ctx, 0.41 + i * 0.07, -0.1, 0.035, 0.2, 0.01, 'rgba(150,200,255,0.85)');
    fillPoly(ctx, [0.62, -0.1, 0.68, -0.06, 0.68, 0.06, 0.62, 0.1], '#5d636b', C.rim);
  },
});

/* ---------- Shuriken ---------- */
defItem({
  id: 'shuriken', name: 'Shuriken', desc: 'A four-point throwing star. Throw it spinning and it sticks.', cat: 'melee', mat: 'metal', mass: 0.12, bullet: true,
  fix: [{ circle: [0.03, 0, 0] }, ...[0, 1, 2, 3].map((i) => {
    const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), nx = -s, ny = c;
    return { poly: [[c * 0.02 + nx * 0.025, s * 0.02 + ny * 0.025], [c * 0.11, s * 0.11], [c * 0.02 - nx * 0.025, s * 0.02 - ny * 0.025]], ud: { sharp: 'tip', ax: c, ay: s, stab: 3, thr: 2.6, depth: 0.05, friction: 140, breakF: 3000 } };
  })],
  draw(ctx) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 0.035 : 0.11; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fillStyle = '#5a6068'; ctx.fill(); ctx.strokeStyle = C.rim; ctx.lineWidth = 0.006; ctx.stroke();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; line(ctx, Math.cos(a) * 0.03, Math.sin(a) * 0.03, Math.cos(a) * 0.1, Math.sin(a) * 0.1, 'rgba(255,255,255,0.4)', 0.004); }
    fillCircle(ctx, 0, 0, 0.014, '#15171a');
  },
});

/* ---------- Flare Gun ---------- */
defItem({
  id: 'flare', name: 'Flare', hidden: true, cat: 'guns', mat: 'metal', mass: 0.2, bullet: true, life: 14, noSheen: true,
  fix: [{ box: [0.04, 0.015, 0, 0] }],
  init(it) {
    it.body.getUserData().onTouch = (b, ob) => {
      if (G.time - (it.st.lastIg || -9) < 0.4) return;
      it.st.lastIg = G.time;
      const u = ob.getUserData();
      if (u && u.part) { u.ent.ignitePart(u.part, 7); u.ent.hurt(u.part, 8, 'burn'); u.ent.addBurn(u.part, b.getPosition(), 2.2, 0.03); }
      else Combat.ignite(ob, 5);
    };
  },
  update(it, dt) {
    const p = it.body.getPosition(), k = Math.max(0, 1 - (G.time - it.born) / 14);
    if (Math.random() < 0.9 * k) addP({ type: 'spark', x: p.x, y: p.y, vx: rand(-1.5, 1.5), vy: rand(0, 2.5), life: rand(0.2, 0.5), size: 0.012, color: '#ff6a4a' });
    if (Math.random() < 0.4 * k) smoke(p.x, p.y, 1, 0.1, 'rgba(210,120,120,', 2, 0, 0.6);
  },
  lightFx(it) { const p = it.body.getPosition(), k = Math.max(0, 1 - (G.time - it.born) / 14); addLight(p.x, p.y, 4 * k + 0.3, '255,80,60', 0.35 * k + Math.random() * 0.1); addLight(p.x, p.y, 0.3, '255,230,220', k); },
  draw(ctx) { fillRR(ctx, -0.04, -0.015, 0.08, 0.03, 0.01, '#c33a2e'); },
});
defItem({
  id: 'flaregun', name: 'Flare Gun', desc: 'Fires a blazing flare that lights up the void and sets anything it touches on fire.', cat: 'guns', mat: 'plastic', mass: 0.8, bullet: true,
  fix: [{ box: [0.13, 0.035, 0.06, 0.035] }, { poly: [[-0.06, 0.01], [0.0, 0.01], [-0.03, -0.1], [-0.08, -0.095]] }],
  activate(it) {
    if (it.cool > 0) return;
    it.cool = 1.2;
    const f = it.fwd(), m = it.wp(0.2, 0.04), v = it.body.getLinearVelocity();
    const fl = new Item(ITEM.flare, m.x + f.x * 0.05, m.y + f.y * 0.05, false, Math.atan2(f.y, f.x));
    fl.body.setLinearVelocity(v2(v.x + f.x * 24, v.y + f.y * 24));
    G.noCollide.set(pairKey(fl.body, it.body), G.time + 0.3);
    Sound.play('pistol', 0.5); Sound.play('fire', 0.5);
    smoke(m.x, m.y, 4, 0.1, 'rgba(220,140,140,', 1.2, f.x, f.y);
    let n = 0; for (const e of G.entities) if (e.def === ITEM.flare) n++;
    if (n > 12) { const old = G.entities.find((e) => e.def === ITEM.flare); if (old) old.remove(); }
  },
  draw(ctx) {
    fillPoly(ctx, [-0.06, 0.01, 0.0, 0.01, -0.03, -0.1, -0.082, -0.095], '#e0621f', C.rim);
    fillRR(ctx, -0.07, 0.0, 0.26, 0.07, 0.02, '#ef7a24', C.rim);
    fillRR(ctx, 0.12, 0.005, 0.08, 0.06, 0.012, '#d25e16', C.rim);
    fillCircle(ctx, 0.2, 0.035, 0.022, '#2b2d30');
    fillRR(ctx, -0.09, 0.04, 0.04, 0.035, 0.01, '#2b2d30');
  },
});

/* ---------- Compound Bow: hold to draw, release to loose ---------- */
defItem({
  id: 'arrow', name: 'Arrow', hidden: true, mat: 'wood', mass: 0.1, bullet: true, life: 90, cat: 'guns', noSheen: true,
  fix: [{ box: [0.33, 0.008, -0.03, 0] }, { poly: [[0.3, 0.016], [0.37, 0], [0.3, -0.016]], mat: 'metal', ud: { sharp: 'tip', stab: 6, thr: 2.2, depth: 0.3, friction: 700, breakF: 2600, barbed: true } }],
  update(it) { const b = it.body, v = b.getLinearVelocity(); if (v.length() > 6 && !(b.getUserData().impales || []).length) { const err = angNorm(Math.atan2(v.y, v.x) - b.getAngle()); b.setAngularVelocity(b.getAngularVelocity() * 0.6 + err * 9); } },
  draw(ctx) {
    line(ctx, -0.36, 0, 0.31, 0, '#2b2d30', 0.012);
    fillPoly(ctx, [0.3, 0.017, 0.375, 0, 0.3, -0.017], C.steel, C.rim);
    for (const s of [1, -1]) fillPoly(ctx, [-0.36, 0, -0.27, 0, -0.31, s * 0.035, -0.38, s * 0.035], '#f2c230');
  },
});
defItem({
  id: 'bow', name: 'Compound Bow', desc: 'Hold Use to draw, release to loose. A full draw flies fast and flat.', cat: 'guns', mat: 'metal', mass: 1.8, bullet: true,
  fix: [{ box: [0.03, 0.42, 0.0, 0.0] }, { box: [0.06, 0.04, -0.02, 0.0] }],
  activate(it) { if (it.cool > 0) return; it.st.drawing = true; it.st.drawT = 0; },
  hold(it, dt) { if (it.st.drawing) it.st.drawT = Math.min(1, it.st.drawT + dt / 0.9); },
  release(it) {
    if (!it.st.drawing) return;
    it.st.drawing = false;
    const k = Math.max(0.15, it.st.drawT || 0);
    it.st.drawT = 0; it.cool = 0.5;
    const f = it.fwd(), m = it.wp(0.1, 0), v = it.body.getLinearVelocity();
    const ar = new Item(ITEM.arrow, m.x + f.x * 0.25, m.y + f.y * 0.25, false, Math.atan2(f.y, f.x));
    ar.body.setLinearVelocity(v2(v.x + f.x * (14 + 46 * k), v.y + f.y * (14 + 46 * k)));
    G.noCollide.set(pairKey(ar.body, it.body), G.time + 0.3);
    Sound.play('crossbow', 0.5 + k * 0.5);
    let n = 0; for (const e of G.entities) if (e.def === ITEM.arrow) n++;
    if (n > 40) { const old = G.entities.find((e) => e.def === ITEM.arrow); if (old) old.remove(); }
  },
  draw(ctx, it) {
    const k = (it.st && it.st.drawT) || 0;
    ctx.strokeStyle = '#2f3338'; ctx.lineWidth = 0.035; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.0, 0.07); ctx.quadraticCurveTo(0.1, 0.25, 0.02, 0.42); ctx.moveTo(0.0, -0.07); ctx.quadraticCurveTo(0.1, -0.25, 0.02, -0.42); ctx.stroke();
    ctx.lineCap = 'butt';
    for (const s of [1, -1]) fillCircle(ctx, 0.02, s * 0.42, 0.035, '#4a5058', C.rim);
    fillRR(ctx, -0.04, -0.08, 0.06, 0.16, 0.015, '#556048', C.rim);
    const sx = -0.03 - 0.32 * k;
    ctx.strokeStyle = '#d8d0bd'; ctx.lineWidth = 0.005;
    ctx.beginPath(); ctx.moveTo(0.02, 0.42); ctx.lineTo(sx, 0); ctx.lineTo(0.02, -0.42); ctx.stroke();
    if (it.st && it.st.drawing) { line(ctx, sx, 0, sx + 0.7, 0, '#2b2d30', 0.012); fillPoly(ctx, [sx + 0.67, 0.017, sx + 0.745, 0, sx + 0.67, -0.017], C.steel); }
  },
});
