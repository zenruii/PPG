'use strict';
/* ============================================================
   Arsenal expansion: new weapons and extra detail on existing models
   ============================================================ */

/* ---------- drawing helpers for detail ---------- */
function grainPoly(ctx, pts, col = 'rgba(38,20,8,0.32)', step = 0.018) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  ctx.save();
  polyPath(ctx, pts); ctx.clip();
  ctx.strokeStyle = col; ctx.lineWidth = 0.0035;
  let k = 0;
  for (let y = y0 + step * 0.5; y < y1; y += step, k++) {
    ctx.beginPath(); ctx.moveTo(x0, y);
    const seg = (x1 - x0) / 4;
    for (let i = 1; i <= 4; i++) ctx.quadraticCurveTo(x0 + seg * (i - 0.5), y + Math.sin(k * 2.3 + i) * step * 0.35, x0 + seg * i, y + Math.sin(k * 1.7 + i * 0.6) * step * 0.2);
    ctx.stroke();
  }
  // a knot
  ctx.strokeStyle = col; ctx.beginPath(); ctx.ellipse(lerp(x0, x1, 0.62), lerp(y0, y1, 0.45), (x1 - x0) * 0.04, (y1 - y0) * 0.16, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}
const rectPts = (x, y, w, h) => [x, y, x + w, y, x + w, y + h, x, y + h];
function screw(ctx, x, y, r = 0.008) {
  fillCircle(ctx, x, y, r, '#8c939c', 'rgba(0,0,0,0.6)', 0.002);
  line(ctx, x - r * 0.7, y - r * 0.3, x + r * 0.7, y + r * 0.3, 'rgba(0,0,0,0.6)', 0.002);
}
function notches(ctx, x0, x1, y, h, step = 0.018, col = 'rgba(0,0,0,0.45)') {
  for (let x = x0; x < x1; x += step) { ctx.fillStyle = col; ctx.fillRect(x, y, step * 0.45, h); }
}
function detail(id, fn) {
  const d = ITEM[id];
  if (!d) return;
  const orig = d.draw;
  d.draw = function (ctx, it) { orig.call(this, ctx, it); fn(ctx, it); };
}

/* ---------- detail for existing models ---------- */
detail('pistol', (ctx) => {
  screw(ctx, -0.035, 0.012, 0.006); screw(ctx, 0.12, 0.012, 0.006);
  line(ctx, 0.09, 0.032, 0.19, 0.032, 'rgba(255,255,255,0.18)', 0.003);
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(-0.06, 0.071, 0.012, 0.012);
});
detail('revolver', (ctx) => {
  grainPoly(ctx, [-0.07, 0.03, -0.02, 0.0, -0.058, -0.122, -0.122, -0.104], 'rgba(20,10,4,0.4)', 0.014);
  screw(ctx, -0.06, -0.06, 0.007);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 0.003;
  ctx.beginPath(); ctx.moveTo(-0.05, 0.05); ctx.bezierCurveTo(-0.03, 0.065, 0.0, 0.035, 0.03, 0.055); ctx.stroke();
});
detail('smg', (ctx) => { screw(ctx, -0.13, 0.02); screw(ctx, 0.17, 0.02); fillRR(ctx, 0.13, 0.072, 0.03, 0.018, 0.004, '#2a2d31'); notches(ctx, -0.14, 0.18, 0.003, 0.006, 0.03, 'rgba(255,255,255,0.06)'); });
detail('rifle', (ctx) => {
  notches(ctx, -0.15, 0.19, 0.1, 0.012, 0.022);
  screw(ctx, -0.2, 0.02); screw(ctx, 0.18, 0.02); screw(ctx, -0.45, 0.04, 0.007);
  ctx.strokeStyle = '#2a2c30'; ctx.lineWidth = 0.007;
  ctx.beginPath(); ctx.arc(-0.5, -0.05, 0.014, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(0.47, 0.0, 0.014, 0, TAU); ctx.stroke();
});
detail('shotgun', (ctx) => {
  grainPoly(ctx, [-0.17, 0.08, -0.62, 0.055, -0.64, -0.035, -0.55, -0.03, -0.17, 0.005]);
  ctx.strokeStyle = 'rgba(210,190,140,0.35)'; ctx.lineWidth = 0.003;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-0.07 + i * 0.05, 0.045, 0.016, 0.2, Math.PI * 1.5); ctx.stroke(); }
  screw(ctx, -0.15, 0.02); screw(ctx, 0.04, 0.02);
  ctx.strokeStyle = '#2a2c30'; ctx.lineWidth = 0.007; ctx.beginPath(); ctx.arc(-0.5, -0.045, 0.014, 0, TAU); ctx.stroke();
});
detail('sniper', (ctx) => { notches(ctx, -0.22, 0.2, 0.087, 0.01, 0.02); screw(ctx, -0.22, 0.02); screw(ctx, 0.2, 0.02); line(ctx, -0.14, 0.16, 0.14, 0.16, 'rgba(255,255,255,0.1)', 0.006); });
detail('minigun', (ctx) => { for (let i = 0; i < 5; i++) { screw(ctx, -0.22 + i * 0.1, 0.11, 0.008); screw(ctx, -0.22 + i * 0.1, -0.07, 0.008); } });
detail('crossbow', (ctx) => { grainPoly(ctx, [-0.38, 0.05, 0.26, 0.05, 0.26, -0.005, -0.18, -0.01, -0.38, -0.05]); screw(ctx, 0.15, 0.025); screw(ctx, -0.25, 0.01); });
detail('sword', (ctx) => { fillCircle(ctx, 0.006, 0.06, 0.009, '#e3c169'); fillCircle(ctx, 0.006, -0.06, 0.009, '#e3c169'); line(ctx, 0.05, 0.012, 0.75, 0.01, 'rgba(255,255,255,0.35)', 0.003); });
detail('knife', (ctx) => { fillCircle(ctx, -0.08, 0, 0.006, '#9aa2ac'); fillCircle(ctx, -0.035, 0, 0.006, '#9aa2ac'); line(ctx, 0.03, -0.012, 0.15, -0.01, 'rgba(255,255,255,0.5)', 0.003); });
detail('katana', (ctx) => { fillCircle(ctx, -0.001, 0.025, 0.006, '#111'); fillCircle(ctx, -0.001, -0.025, 0.006, '#111'); });
detail('bat', (ctx) => { grainPoly(ctx, [-0.26, 0.022, 0.0, 0.025, 0.45, 0.038, 0.47, 0, 0.45, -0.038, 0.0, -0.025, -0.26, -0.022], 'rgba(90,60,30,0.3)', 0.014); });
detail('axe', (ctx) => { grainPoly(ctx, rectPts(-0.26, -0.022, 0.58, 0.044), 'rgba(60,15,8,0.35)', 0.012); line(ctx, 0.3, 0.19, 0.47, 0.19, 'rgba(255,255,255,0.6)', 0.004); });
detail('spear', (ctx) => { grainPoly(ctx, rectPts(-1.0, -0.02, 1.9, 0.04), 'rgba(60,40,20,0.3)', 0.012); });
detail('hammer', (ctx) => { grainPoly(ctx, rectPts(-0.25, -0.021, 0.68, 0.042), 'rgba(110,80,40,0.35)', 0.012); fillRR(ctx, 0.435, -0.115, 0.13, 0.012, 0.004, 'rgba(255,255,255,0.15)'); });
detail('crate', (ctx) => grainPoly(ctx, rectPts(-0.4, -0.4, 0.8, 0.8), 'rgba(60,35,15,0.25)', 0.05));
detail('crate_s', (ctx) => grainPoly(ctx, rectPts(-0.25, -0.25, 0.5, 0.5), 'rgba(60,35,15,0.25)', 0.04));
detail('plank', (ctx) => grainPoly(ctx, rectPts(-1.2, -0.06, 2.4, 0.12), 'rgba(60,35,15,0.25)', 0.025));
for (const id of ['lamp', 'lampc', 'glass', 'shard', 'esword', 'saber', 'bolt', 'rocket']) if (ITEM[id]) ITEM[id].noSheen = true;

/* ---------- new melee ---------- */
defItem({
  id: 'machete', name: 'Machete', desc: 'Long, broad jungle blade. Chops through limbs.', cat: 'melee', mat: 'metal', mass: 0.9, bullet: true,
  fix: [{ box: [0.07, 0.019, -0.07, 0], mat: 'plastic' }, { poly: [[0.0, 0.025], [0.48, 0.03], [0.56, 0.0], [0.5, -0.045], [0.0, -0.02]], ud: { sharp: 'edge', ny: -1, cut: 4.0, thr: 3.6 } },
    { poly: [[0.48, 0.03], [0.6, 0.012], [0.53, -0.035]], ud: { sharp: 'tip', stab: 3, thr: 4, depth: 0.25, friction: 300 } }],
  draw(ctx) {
    fillRR(ctx, -0.145, -0.021, 0.15, 0.042, 0.012, '#2b2b2e', C.rim);
    for (const x of [-0.11, -0.06, -0.015]) fillCircle(ctx, x, 0, 0.007, '#b7bdc4');
    fillPoly(ctx, [0.0, 0.026, 0.48, 0.031, 0.6, 0.012, 0.52, -0.046, 0.0, -0.021], '#aab2bb', C.rim);
    fillPoly(ctx, [0.02, -0.006, 0.5, -0.02, 0.52, -0.046, 0.0, -0.021], '#d7dde3');
    line(ctx, 0.02, 0.02, 0.46, 0.025, 'rgba(0,0,0,0.25)', 0.006);
    ctx.fillStyle = 'rgba(120,70,40,0.35)'; ctx.beginPath(); ctx.ellipse(0.3, 0.0, 0.05, 0.012, 0.2, 0, TAU); ctx.fill();
  },
});
defItem({
  id: 'mace', name: 'Flanged Mace', desc: 'Iron flanges on a haft. Crushes bone through armour.', cat: 'melee', mat: 'metal', mass: 2.4, bullet: true, blunt: 3.0,
  fix: [{ box: [0.3, 0.02, -0.05, 0], mat: 'wood', density: 20 }, { poly: [[0.2, 0.075], [0.4, 0.075], [0.42, 0.0], [0.4, -0.075], [0.2, -0.075]], density: 200 }],
  draw(ctx) {
    fillRR(ctx, -0.35, -0.02, 0.6, 0.04, 0.01, '#5b3a22', C.rim);
    grainPoly(ctx, rectPts(-0.35, -0.02, 0.6, 0.04), 'rgba(20,10,4,0.35)', 0.012);
    for (let i = 0; i < 6; i++) line(ctx, -0.33 + i * 0.022, -0.02, -0.32 + i * 0.022, 0.02, 'rgba(0,0,0,0.5)', 0.006);
    fillRR(ctx, 0.19, -0.03, 0.24, 0.06, 0.012, '#4c5259', C.rim);
    for (const s of [1, -1]) {
      fillPoly(ctx, [0.21, s * 0.03, 0.4, s * 0.03, 0.41, s * 0.078, 0.25, s * 0.07], '#6b737c', C.rim);
      fillPoly(ctx, [0.22, s * 0.02, 0.39, s * 0.02, 0.38, s * 0.05, 0.25, s * 0.045], '#8a929b');
    }
    fillPoly(ctx, [0.43, 0.02, 0.47, 0.0, 0.43, -0.02], '#6b737c');
    fillCircle(ctx, 0.2, 0, 0.012, '#3a3f45');
  },
});

/* ---------- new guns ---------- */
gunDef({
  id: 'dbshotgun', name: 'Double-Barrel', desc: 'Break-action 12 gauge. Two shells, then a reload. Fire one barrel per pull.', mass: 3.2,
  fix: [{ box: [0.36, 0.034, 0.32, 0.055] }, { box: [0.1, 0.04, -0.06, 0.04] }, { box: [0.24, 0.04, -0.42, 0.03], mat: 'wood' }],
  gun: { muzzle: [0.68, 0.055], dmg: 17, pen: 22, pellets: 10, spread: 0.08, rate: 0.22, recoil: 6.5, kick: 0.5, sound: 'shotgun', knock: 4, flash: 1.7 },
  init(it) { it.st.shells = 2; },
  draw(ctx, it) {
    const ro = clamp(1 - (G.time - (it.st.reloadAt || -9)) / 1.4, 0, 1);
    const open = Math.sin(ro * Math.PI) * 0.35;
    const stock = [-0.15, 0.075, -0.64, 0.05, -0.66, -0.04, -0.57, -0.035, -0.15, 0.0];
    fillPoly(ctx, stock, '#6e4426', C.rim); grainPoly(ctx, stock);
    fillRR(ctx, -0.66, -0.045, 0.03, 0.1, 0.006, '#1d1d20');
    fillRR(ctx, -0.16, -0.005, 0.2, 0.085, 0.012, '#8d939b', C.rim);
    ctx.strokeStyle = 'rgba(60,50,30,0.5)'; ctx.lineWidth = 0.003;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-0.1 + i * 0.035, 0.04, 0.012, 0, Math.PI * 1.6); ctx.stroke(); }
    ctx.strokeStyle = '#2a2c30'; ctx.lineWidth = 0.008;
    ctx.beginPath(); ctx.moveTo(-0.06, -0.005); ctx.quadraticCurveTo(-0.05, -0.05, 0.0, -0.04); ctx.lineTo(0.01, -0.005); ctx.stroke();
    ctx.save(); ctx.translate(0.03, 0.01); ctx.rotate(-open);
    fillRR(ctx, 0.0, 0.01, 0.66, 0.036, 0.008, '#4e545c', C.rim);
    fillRR(ctx, 0.0, 0.05, 0.66, 0.036, 0.008, '#5a616a', C.rim);
    line(ctx, 0.02, 0.083, 0.64, 0.083, 'rgba(255,255,255,0.25)', 0.004);
    fillRR(ctx, 0.05, -0.006, 0.24, 0.026, 0.008, '#6e4426', C.rim);
    fillCircle(ctx, 0.645, 0.09, 0.007, '#d9c27a');
    ctx.restore();
    for (let i = 0; i < 2; i++) if (open > 0.05 && i < (it.st.shells != null ? 2 - it.st.shells : 0)) fillRR(ctx, 0.02, 0.02 + i * 0.04, 0.03, 0.03, 0.005, '#b8322c');
  },
});
{
  const d = ITEM.dbshotgun;
  d.activate = (it) => {
    if (it.cool > 0 || it.st.reloading) return;
    fireGun(it);
    it.st.shells--;
    if (it.st.shells <= 0) {
      it.st.reloading = true; it.st.reloadAt = G.time + 0.25;
      defer(() => { if (it.dead) return; Sound.play('pump', 0.7); for (let i = 0; i < 2; i++) { const e = it.wp(0.03, 0.05); addP({ type: 'shell', x: e.x, y: e.y, vx: rand(-1.5, -0.5), vy: rand(1, 2), life: 6, size: 0.022, rot: 0, w: rand(-20, 20), color: '#b8322c' }); } }, 0.4);
      defer(() => { if (it.dead) return; it.st.shells = 2; it.st.reloading = false; Sound.play('pump', 0.8); }, 1.5);
    }
  };
}
gunDef({
  id: 'lever', name: 'Lever-Action Rifle', desc: 'Frontier repeater. Hits hard, cycles with a flick of the lever.', mass: 3.3,
  fix: [{ box: [0.34, 0.022, 0.46, 0.06] }, { box: [0.13, 0.042, 0.0, 0.045] }, { box: [0.23, 0.04, -0.36, 0.035], mat: 'wood' }],
  gun: { muzzle: [0.8, 0.06], eject: [0.02, 0.09], dmg: 44, pen: 60, rate: 0.6, recoil: 4, kick: 0.3, spread: 0.004, sound: 'revolver', knock: 9, caliber: 1.4, pump: true, flash: 1.2 },
  draw(ctx, it) {
    const lt = clamp((G.time - (it.st.pump || -9)) / 0.3, 0, 1);
    const lev = Math.sin(lt * Math.PI) * 0.6;
    const stock = [-0.13, 0.075, -0.58, 0.055, -0.6, -0.03, -0.5, -0.03, -0.13, 0.012];
    fillPoly(ctx, stock, '#7a4b28', C.rim); grainPoly(ctx, stock);
    fillRR(ctx, -0.605, -0.035, 0.025, 0.095, 0.006, '#2a2a2c');
    fillRR(ctx, -0.13, 0.002, 0.26, 0.085, 0.012, '#9b8352', C.rim);
    ctx.strokeStyle = 'rgba(60,40,10,0.5)'; ctx.lineWidth = 0.003;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-0.07 + i * 0.05, 0.045, 0.015, 0.4, Math.PI * 1.7); ctx.stroke(); }
    screw(ctx, -0.1, 0.03, 0.007); screw(ctx, 0.09, 0.03, 0.007);
    fillRR(ctx, 0.12, 0.012, 0.36, 0.034, 0.01, '#7a4b28', C.rim);
    grainPoly(ctx, rectPts(0.12, 0.012, 0.36, 0.034));
    fillRR(ctx, 0.12, 0.048, 0.68, 0.024, 0.004, '#4b5057', C.rim);
    line(ctx, 0.13, 0.066, 0.79, 0.066, 'rgba(255,255,255,0.2)', 0.003);
    fillRR(ctx, 0.48, 0.022, 0.3, 0.02, 0.004, '#3c4046');
    fillRR(ctx, 0.76, 0.072, 0.012, 0.016, 0.002, '#2a2c30');
    ctx.save(); ctx.translate(-0.02, 0.0); ctx.rotate(lev);
    ctx.strokeStyle = '#3a3e44'; ctx.lineWidth = 0.011;
    ctx.beginPath(); ctx.moveTo(0.0, 0.0); ctx.lineTo(0.06, -0.01); ctx.quadraticCurveTo(0.08, -0.06, 0.02, -0.07); ctx.quadraticCurveTo(-0.08, -0.07, -0.09, -0.02); ctx.stroke();
    ctx.restore();
  },
});

/* taser: two wired probes, target convulses */
defItem({
  id: 'taser', name: 'Taser', desc: 'Fires two wired probes up to 6 m. The target locks up and convulses.', cat: 'guns', mat: 'plastic', mass: 0.5, bullet: true,
  fix: [{ box: [0.11, 0.032, 0.05, 0.03] }, { poly: [[-0.06, 0.02], [0.0, 0.02], [-0.03, -0.1], [-0.08, -0.095]] }],
  activate(it) {
    if (it.cool > 0) return;
    it.cool = 0.6;
    const m = it.wp(0.17, 0.03), f = it.fwd();
    const h = rayFirst(m, v2(m.x + f.x * 6, m.y + f.y * 6), (fx) => fx.getBody() !== it.body);
    Sound.play('zap', 0.8);
    if (!h) { it.st.miss = { x: m.x + f.x * 6, y: m.y + f.y * 6 - 0.5, t: G.time }; return; }
    const ud = h.body.getUserData();
    it.st.probe = { body: h.body, lp: h.body.getLocalPoint(h.p), t: G.time };
    if (ud.part) { ud.ent.tase(4.5, h.p); ud.ent.addWound(ud.part, h.p, h.n, 0.006, 0.02, 'stab'); }
    else sparks(h.p.x, h.p.y, h.n.x, h.n.y, 8, '#a8d8ff', 3);
  },
  update(it, dt) {
    const pr = it.st.probe;
    if (!pr) return;
    if (pr.body._dead || G.time - pr.t > 4.5) { it.st.probe = null; return; }
    if (Math.random() < 0.5) { const q = pr.body.getWorldPoint(pr.lp); sparks(q.x, q.y, rand(-1, 1), 1, 1, '#bfe4ff', 2.5); }
    if (Math.random() < dt * 12) Sound.play('zap', 0.25, 0.05);
  },
  lightFx(it) {
    const pr = it.st.probe;
    if (!pr || pr.body._dead) return;
    const q = pr.body.getWorldPoint(pr.lp);
    addLight(q.x, q.y, 0.5, '160,210,255', 0.6 + Math.random() * 0.3);
    // the wires
    const m = it.wp(0.17, 0.03);
    const ctx = R.ctx;
    ctx.strokeStyle = 'rgba(200,205,210,0.7)'; ctx.lineWidth = 0.004;
    for (const o of [-0.012, 0.012]) {
      ctx.beginPath(); ctx.moveTo(m.x, m.y + o);
      const mx = (m.x + q.x) / 2, my = (m.y + q.y) / 2 - 0.15;
      ctx.quadraticCurveTo(mx + rand(-0.01, 0.01), my, q.x, q.y + o * 0.3); ctx.stroke();
    }
  },
  draw(ctx, it) {
    fillPoly(ctx, [-0.06, 0.02, 0.0, 0.02, -0.03, -0.1, -0.082, -0.095], '#1f2124', C.rim);
    fillRR(ctx, -0.07, -0.002, 0.24, 0.066, 0.012, '#f2c230', C.rim);
    fillRR(ctx, 0.12, 0.004, 0.05, 0.054, 0.008, '#1f2124');
    fillRR(ctx, -0.04, 0.045, 0.1, 0.012, 0.003, '#1f2124');
    ctx.fillStyle = '#111'; ctx.font = 'bold 0.022px sans-serif';
    ctx.save(); ctx.scale(1, -1); ctx.fillText('TASE', -0.035, -0.02); ctx.restore();
    if (it.st && it.st.probe) fillCircle(ctx, 0.0, 0.03, 0.008, '#7fd0ff');
  },
});

/* harpoon gun: the harpoon stays tethered. Use again winches it in on its own; once it is back,
   the catch is let go and the gun reloads. */
function harpoonHome(it) {
  const h = it.st.harpoon;
  if (h && !h.dead) { Combat.releaseAll(h.body); h.remove(); }
  if (it.st.rope) killJoint(it.st.rope);
  G.ropes = G.ropes.filter((q) => !q.j._dead);
  it.st.rope = null; it.st.harpoon = null; it.st.reel = false;
  it.st.loaded = true; it.st.reloadT = 0;
  Sound.play('pump', 0.6);
}
defItem({
  id: 'harpoon', name: 'Harpoon', hidden: true, cat: 'guns', mat: 'metal', mass: 0.6, bullet: true, life: 120, noSheen: true,
  fix: [{ box: [0.32, 0.012, -0.05, 0] }, { poly: [[0.27, 0.025], [0.38, 0], [0.27, -0.025]], ud: { sharp: 'tip', stab: 7, thr: 2.5, depth: 0.32, friction: 900, breakF: 16000, barbed: true } }],
  update(it) { const b = it.body, v = b.getLinearVelocity(); if (v.length() > 6 && !(b.getUserData().impales || []).length) { const err = angNorm(Math.atan2(v.y, v.x) - b.getAngle()); b.setAngularVelocity(b.getAngularVelocity() * 0.9 + err * 1.8); } },
  draw(ctx) {
    line(ctx, -0.37, 0, 0.28, 0, '#8a9099', 0.022);
    fillPoly(ctx, [0.27, 0.026, 0.385, 0, 0.27, -0.026], '#c9cfd6', C.rim);
    for (const s of [1, -1]) fillPoly(ctx, [0.22, s * 0.01, 0.2, s * 0.045, 0.25, s * 0.012], '#c9cfd6');
    fillCircle(ctx, -0.36, 0, 0.014, '#555b63');
  },
});
defItem({
  id: 'harpoongun', name: 'Harpoon Gun', desc: 'Fires a barbed harpoon on a cable. Use again to reel the catch in automatically; use once more to cut it loose.', cat: 'guns', mat: 'metal', mass: 4.2, bullet: true,
  fix: [{ box: [0.36, 0.035, 0.08, 0.04] }, { box: [0.03, 0.07, -0.08, -0.05] }, { box: [0.16, 0.04, -0.4, 0.02], mat: 'wood' }],
  init(it) { it.st.loaded = true; },
  activate(it) {
    if (it.st.loaded) {
      it.st.loaded = false; it.st.reel = false;
      const m = it.wp(0.46, 0.04), f = it.fwd(), v = it.body.getLinearVelocity();
      const h = new Item(ITEM.harpoon, m.x + f.x * 0.3, m.y + f.y * 0.3, false, Math.atan2(f.y, f.x));
      h.body.setLinearVelocity(v2(v.x + f.x * 42, v.y + f.y * 42));
      G.noCollide.set(pairKey(h.body, it.body), G.time + 0.3);
      it.body.applyLinearImpulse(v2(-f.x * 5, -f.y * 5), m, true);
      it.st.harpoon = h;
      it.st.rope = makeRope(it.body, h.body, m, h.body.getWorldPoint(v2(-0.36, 0)), 14, false);
      Sound.play('crossbow', 1); Sound.play('rocket', 0.3);
      return;
    }
    if (!it.st.harpoon || it.st.harpoon.dead) return;
    // second press: winch it home on its own. third press: let go of the catch and snap the harpoon back
    if (!it.st.reel) { it.st.reel = true; Sound.play('pump', 0.4); }
    else harpoonHome(it);
  },
  update(it, dt) {
    const rope = it.st.rope;
    if (!it.st.loaded && (!rope || rope._dead || !it.st.harpoon || it.st.harpoon.dead)) {
      it.st.rope = null; it.st.harpoon = null; it.st.reel = false;
      if (!it.st.reloadT) it.st.reloadT = G.time + 1;
      if (G.time > it.st.reloadT) { it.st.loaded = true; it.st.reloadT = 0; Sound.play('pump', 0.5); }
      return;
    }
    if (it.st.reel && rope && !rope._dead) {
      const h = it.st.harpoon;
      const a = rope.getAnchorA(), bq = rope.getAnchorB();
      const d = Math.hypot(a.x - bq.x, a.y - bq.y);
      // close enough: drop whatever is on the hook and reload
      if (d < 0.85) { harpoonHome(it); return; }
      const caught = (h.body.getUserData().impales || []).length > 0;
      const taut = Math.min(rope.getMaxLength(), d + 0.05);
      const L = Math.max(0.5, taut - dt * (caught ? 4.5 : 9));
      rope.setMaxLength(L);
      const r = G.ropes.find((q) => q.j === rope); if (r) r.len = L;
      h.body.setAwake(true);
      if (Math.random() < dt * 22) Sound.play('click', 0.15, 0.05);
    }
  },
  draw(ctx, it) {
    fillRR(ctx, -0.095, -0.12, 0.035, 0.13, 0.01, '#2a2c30', C.rim);
    const stock = [-0.24, 0.06, -0.56, 0.05, -0.56, -0.02, -0.24, -0.02];
    fillPoly(ctx, stock, '#6a4a2c', C.rim); grainPoly(ctx, stock);
    fillRR(ctx, -0.28, 0.0, 0.72, 0.08, 0.03, '#d9792a', C.rim);
    fillRR(ctx, -0.12, 0.08, 0.3, 0.035, 0.01, '#3a3e44');
    for (let i = 0; i < 3; i++) fillCircle(ctx, -0.06 + i * 0.1, 0.0975, 0.01, '#888f97');
    fillRR(ctx, 0.36, 0.015, 0.1, 0.05, 0.01, '#3a3e44');
    if (it.st.loaded !== false) {
      line(ctx, 0.0, 0.04, 0.62, 0.04, '#8a9099', 0.018);
      fillPoly(ctx, [0.6, 0.062, 0.7, 0.04, 0.6, 0.018], '#c9cfd6');
    }
  },
});

/* claymore: directional mine with a forward shrapnel fan */
defItem({
  id: 'claymore', name: 'Claymore', desc: 'Activate to arm. Anyone walking into its front arc triggers a fan of steel balls.', cat: 'explosives', mat: 'plastic', mass: 1.6, minY: 0.18,
  fix: [{ poly: [[-0.03, -0.06], [0.03, -0.06], [0.05, 0.06], [-0.05, 0.06]] }, { box: [0.004, 0.06, 0.0, -0.12], density: 5 }],
  activate(it) { if (it.st.armed) return; it.st.armed = G.time + 1.5; Sound.play('beep', 0.6); },
  update(it, dt) {
    if (!it.st.armed || G.time < it.st.armed || it.st.boom) return;
    const p = it.body.getPosition(), f = it.fwd();
    const a0 = Math.atan2(f.y, f.x);
    for (const d of G.dummies) {
      const c = d.parts.abdomen.body.getPosition();
      const dx = c.x - p.x, dy = c.y - p.y, dd = Math.hypot(dx, dy);
      if (dd > 3.2 || dd < 0.2 || Math.abs(angNorm(Math.atan2(dy, dx) - a0)) > 0.75) continue;
      it.st.boom = true;
      Sound.play('click', 1);
      defer(() => {
        if (it.dead) return;
        const q = it.body.getPosition(), fw = it.fwd(), a = Math.atan2(fw.y, fw.x);
        it.remove();
        Combat.explode(q.x, q.y, { r: 1.8, power: 40, dmg: 40 });
        for (let i = 0; i < 70; i++) {
          const ang = a + rand(-0.55, 0.55) + rand(-0.05, 0.25);
          Combat.fireBullet({ x: q.x, y: q.y, dx: Math.cos(ang), dy: Math.sin(ang), dmg: 18, pen: 22, range: 16, knock: 2.5, caliber: 0.7, tracer: '255,210,150', tw: 0.012, tlife: 0.05, label: 'Shrapnel wound' });
        }
      }, 0.12);
      return;
    }
  },
  lightFx(it) { if (it.st.armed && G.time > it.st.armed && Math.floor(G.time * 2) % 2) { const q = it.wp(-0.02, 0.05); addLight(q.x, q.y, 0.2, '255,60,40', 0.7); } },
  draw(ctx, it) {
    ctx.strokeStyle = '#2a2d22'; ctx.lineWidth = 0.008;
    ctx.beginPath(); ctx.moveTo(-0.02, -0.05); ctx.lineTo(-0.06, -0.18); ctx.moveTo(0.02, -0.05); ctx.lineTo(0.06, -0.18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.04, -0.06); ctx.quadraticCurveTo(0.025, 0.0, -0.04, 0.06); ctx.lineTo(0.05, 0.065); ctx.quadraticCurveTo(0.08, 0.0, 0.05, -0.065); ctx.closePath();
    ctx.fillStyle = C.olive; ctx.fill(); ctx.strokeStyle = C.rim; ctx.lineWidth = 0.006; ctx.stroke();
    fillRR(ctx, -0.035, 0.045, 0.02, 0.03, 0.004, '#2a2d22');
    ctx.save(); ctx.scale(1, -1); ctx.fillStyle = 'rgba(230,225,200,0.8)'; ctx.font = 'bold 0.014px sans-serif'; ctx.fillText('FRONT', 0.005, 0.01); ctx.restore();
  },
});
