'use strict';
/* ============================================================
   Firearms: real cartridges drive every number.

   Each gun names its cartridge. From the cartridge's muzzle energy E (J), bullet mass m (g) and
   diameter d (mm) we derive, with one set of formulas for every gun:
     damage      = 1.1 * sqrt(E)                       (wounding grows with energy, sub-linearly)
     penetration = 1.4 * sqrt(E) * sqrt(SD / 0.1) * ap  (SD = m / d^2, sectional density; ap for steel-core rounds)
     knockback   = 2 * p^0.75                          (p = bullet momentum, kg m/s)
     wound size  = 0.55 * sqrt(E / 500) + 0.45 * d / 9  (bleeding, fracture odds, spray)
     recoil      = 0.7 * p (x a muzzle-brake factor)
     dismember   = full above 6 kJ (anti-materiel), partial above 3 kJ (full-power rifle), none below
   Fire rate comes from each weapon's cyclic rate (automatics) or a practical rate (semi, pump, bolt).
   ============================================================ */
const CAL = {
  '9x19':   { name: '9×19 mm', E: 480, m: 8.0, d: 9.0 },
  '45acp':  { name: '.45 ACP', E: 540, m: 14.9, d: 11.5 },
  '57x28':  { name: '5.7×28 mm', E: 520, m: 2.0, d: 5.7, ap: 1.8 },
  '44mag':  { name: '.44 Magnum', E: 1400, m: 15.6, d: 10.9 },
  '50ae':   { name: '.50 Action Express', E: 2000, m: 19.4, d: 12.7 },
  '556':    { name: '5.56×45 mm NATO', E: 1800, m: 4.0, d: 5.7 },
  '762x39': { name: '7.62×39 mm', E: 2070, m: 7.9, d: 7.9 },
  '762x51': { name: '7.62×51 mm NATO', E: 3400, m: 9.7, d: 7.8 },
  '762x54': { name: '7.62×54 mmR', E: 3600, m: 9.6, d: 7.9 },
  '792x57': { name: '7.92×57 mm Mauser', E: 3800, m: 11.5, d: 8.2 },
  '338lm':  { name: '.338 Lapua Magnum', E: 6600, m: 16.2, d: 8.6 },
  '50bmg':  { name: '.50 BMG', E: 15000, m: 42, d: 12.95 },
  '12buck': { name: '12 ga 00 buckshot', E: 3700, m: 3.5, d: 8.4, pellets: 9 },
  '12db':   { name: '12 ga Dragon\'s Breath', E: 1500, m: 1.6, d: 6.0, pellets: 7, burn: 0.55 },
};
function ballistics(key) {
  const k = CAL[key];
  const n = k.pellets || 1;
  const E = k.E / n, kg = k.m / 1000;
  const v = Math.sqrt(2 * E / kg), p = kg * v;
  const SD = k.m / (k.d * k.d);
  return {
    E, v, p, pTotal: p * n, n,
    dmg: 1.1 * Math.sqrt(E),
    pen: 1.4 * Math.sqrt(E) * Math.sqrt(SD / 0.1) * (k.ap || 1),
    knock: 2 * Math.pow(p, 0.75),
    caliber: Math.min(3.2, 0.55 * Math.sqrt(E / 500) + 0.45 * k.d / 9),
    dismember: E >= 6000 ? 1 : E >= 3000 ? 0.35 : 0,
  };
}

/* a firearm defined by its cartridge and rate of fire */
function fireArm(d) {
  const k = CAL[d.cal], B = ballistics(d.cal), g = d.gun;
  g.dmg = B.dmg; g.pen = B.pen; g.knock = B.knock; g.caliber = B.caliber;
  if (B.dismember) g.dismember = B.dismember;
  if (k.pellets) { g.pellets = k.pellets; if (g.spread == null) g.spread = 0.065; g.label = 'Buckshot wound'; }
  if (k.burn) g.burn = k.burn;
  g.rate = d.rpm ? 60 / d.rpm : d.cycle;
  g.recoil = 0.7 * B.pTotal * (g.brake || 1);
  if (g.kick == null) g.kick = g.recoil * 0.05;
  if (g.tracer === undefined && B.E > 3000) { g.tracer = '255,236,190'; g.tw = 0.012 + 0.005 * B.caliber; }
  if (g.flash == null) g.flash = clamp(0.6 + B.E / 4000, 0.7, 2.2);
  d.ballistics = { cal: k.name, E: Math.round(k.E), dmg: Math.round(B.dmg), pen: Math.round(B.pen), pellets: B.n, rate: d.rpm ? d.rpm + ' rpm' : d.action };
  d.statLines = [k.name, `${Math.round(B.dmg)}${B.n > 1 ? '×' + B.n : ''} dmg · ${Math.round(B.pen)} pen`, d.rpm ? d.rpm + ' rpm' : d.action];
  d.stat = d.statLines.join(' · ');
  d.desc = `${d.blurb} ${k.name}, ${Math.round(k.E).toLocaleString()} J${B.n > 1 ? ' per shell' : ''}. ${Math.round(B.dmg)} damage${B.n > 1 ? ' per pellet' : ''}, penetration ${Math.round(B.pen)}, ${d.rpm ? d.rpm + ' rounds/min' : d.action}.`;
  return gunDef(d);
}

/* ------------------------------------------------------------ drawing kit */
const GC = {
  k: '#17181b', k2: '#1f2125', k3: '#272a2f', pk: '#30343a', pk2: '#3b4047', mt: '#545b64', st: '#8b929b', stL: '#c2c8ce',
  bore: '#050506', br: '#c9a14a', brD: '#8c6a2b', cu: '#b8683a', od: '#4d533a', odD: '#3a3f2c', grn: '#55634a', grnD: '#3f4a36',
  wood: '#8a4e27', woodD: '#5e3418', woodL: '#a8653a',
};
const RIM = 'rgba(255,255,255,0.15)';
/* path from points: [x, y] = line, [cx, cy, x, y] = quadratic curve */
function gpath(ctx, segs) {
  ctx.beginPath();
  segs.forEach((s, i) => { if (s.length === 2) { if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); } else ctx.quadraticCurveTo(s[0], s[1], s[2], s[3]); });
  ctx.closePath();
}
function shp(ctx, fill, segs, stroke = RIM, lw = 0.005) {
  gpath(ctx, segs);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
/* a shape with a hole cut through it (thumbhole stocks, skeleton stocks) */
function shpHole(ctx, fill, outer, hole, stroke = RIM, lw = 0.005) {
  ctx.beginPath();
  for (const segs of [outer, hole]) {
    segs.forEach((s, i) => { if (s.length === 2) { if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); } else ctx.quadraticCurveTo(s[0], s[1], s[2], s[3]); });
    ctx.closePath();
  }
  ctx.fillStyle = fill; ctx.fill('evenodd');
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function gr(ctx, x, y, w, h, r, fill, stroke = RIM, lw = 0.005) { fillRR(ctx, x, y, w, h, r, fill, stroke, lw); }
function gp(ctx, pts, fill, stroke = RIM, lw = 0.005) { fillPoly(ctx, pts, fill, stroke, lw); }
const lite = (a = 0.22) => `rgba(255,255,255,${a})`, dark = (a = 0.4) => `rgba(0,0,0,${a})`;
function hline(ctx, x0, x1, y, col = lite(), w = 0.0035) { line(ctx, x0, y, x1, y, col, w); }
/* round barrel / tube with a cylindrical shine */
function tube(ctx, x0, x1, yc, r, base = '#3a3f46', light = '#9aa2ab') {
  const g = ctx.createLinearGradient(0, yc + r, 0, yc - r);
  g.addColorStop(0, light); g.addColorStop(0.28, base); g.addColorStop(0.7, base); g.addColorStop(1, '#0d0e10');
  ctx.fillStyle = g; ctx.fillRect(x0, yc - r, x1 - x0, 2 * r);
  ctx.strokeStyle = RIM; ctx.lineWidth = 0.004; ctx.strokeRect(x0, yc - r, x1 - x0, 2 * r);
}
/* vertical serrations / ribs */
function serr(ctx, x0, x1, y0, y1, step = 0.0055, col = dark(0.5), w = 0.0022) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
  for (let x = x0; x <= x1 + 1e-6; x += step) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
  ctx.stroke();
}
function slant(ctx, x0, x1, y0, y1, step, lean, col = dark(0.5), w = 0.0025) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
  for (let x = x0; x <= x1 + 1e-6; x += step) { ctx.moveTo(x, y0); ctx.lineTo(x + lean, y1); }
  ctx.stroke();
}
/* picatinny rail along the top */
function rail(ctx, x0, x1, y, h = 0.012, col = GC.k2) {
  gr(ctx, x0, y, x1 - x0, h * 0.55, 0.002, col);
  for (let x = x0 + 0.003; x < x1 - 0.005; x += 0.0105) fillRR(ctx, x, y + h * 0.4, 0.0062, h * 0.6, 0.0012, col, RIM, 0.0018);
}
function holes(ctx, x0, x1, y, r, step, col = '#08090a') { for (let x = x0; x <= x1 + 1e-6; x += step) fillCircle(ctx, x, y, r, col); }
function slots(ctx, x0, x1, y, w, h, step, col = '#0a0b0d') { for (let x = x0; x <= x1 + 1e-6; x += step) fillRR(ctx, x, y, w, h, Math.min(w, h) / 2, col); }
/* clipped dot texture for grips */
function stipple(ctx, segs, col = 'rgba(0,0,0,0.35)', step = 0.0075) {
  ctx.save(); gpath(ctx, segs); ctx.clip();
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of segs) { const x = s[s.length - 2], y = s[s.length - 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  ctx.fillStyle = col;
  let r = 0;
  for (let y = y0; y < y1; y += step, r++) for (let x = x0 + (r % 2) * step / 2; x < x1; x += step) ctx.fillRect(x, y, step * 0.38, step * 0.38);
  ctx.restore();
}
/* diamond checkering for wood grips */
function checker(ctx, segs, col = 'rgba(0,0,0,0.32)', step = 0.008) {
  ctx.save(); gpath(ctx, segs); ctx.clip();
  ctx.strokeStyle = col; ctx.lineWidth = 0.0016; ctx.beginPath();
  for (let k = -0.4; k < 0.4; k += step) { ctx.moveTo(k - 0.2, -0.3); ctx.lineTo(k + 0.2, 0.3); ctx.moveTo(k + 0.2, -0.3); ctx.lineTo(k - 0.2, 0.3); }
  ctx.stroke(); ctx.restore();
}
/* wood: base fill, grain and a varnish shine */
function woodPart(ctx, segs, base = GC.wood, grain = 'rgba(40,16,4,0.3)', step = 0.016) {
  shp(ctx, base, segs);
  const pts = []; for (const s of segs) pts.push(s[s.length - 2], s[s.length - 1]);
  grainPoly(ctx, pts, grain, step);
}
/* camo blotches clipped to a shape */
function camo(ctx, segs, cols, seed = 1) {
  ctx.save(); gpath(ctx, segs); ctx.clip();
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of segs) { const x = s[s.length - 2], y = s[s.length - 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let i = 0; i < 26; i++) {
    const h = (n) => { const v = Math.sin(seed * 91.7 + i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath(); ctx.ellipse(lerp(x0, x1, h(1)), lerp(y0, y1, h(2)), 0.02 + h(3) * 0.05, 0.01 + h(4) * 0.022, h(5) * 3, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
/* rubber recoil pad */
function pad(ctx, x, y0, y1, w = 0.022) { gr(ctx, x, y0, w, y1 - y0, 0.008, '#121314'); serr(ctx, x + 0.004, x + w - 0.004, y0 + 0.008, y1 - 0.008, 0.005, 'rgba(255,255,255,0.05)'); }
/* engraved marking, readable however the item is flipped */
function engrave(ctx, text, x, y, size = 0.012, col = 'rgba(255,255,255,0.32)') {
  const m = ctx.getTransform();
  const mirrored = m.a * m.d - m.b * m.c > 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(mirrored ? -0.001 : 0.001, -0.001);
  ctx.font = `600 ${Math.round(size * 1000)}px "IBM Plex Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col;
  ctx.fillText(text, 0, 0); ctx.restore();
}
/* a cartridge seen side-on, pointing along +x */
function cartridge(ctx, x, y, len, r, ang = 0, tip = GC.cu) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  fillRR(ctx, -len / 2, -r, len * 0.68, 2 * r, r * 0.3, GC.br, 'rgba(0,0,0,0.4)', 0.0015);
  gp(ctx, [len * 0.18, r * 0.9, len / 2, r * 0.25, len / 2, -r * 0.25, len * 0.18, -r * 0.9], tip, 'rgba(0,0,0,0.35)', 0.0015);
  ctx.restore();
}
function triggerGuard(ctx, segs, col = GC.k2, w = 0.008) {
  ctx.beginPath();
  segs.forEach((s, i) => { if (s.length === 2) { if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); } else ctx.quadraticCurveTo(s[0], s[1], s[2], s[3]); });
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  ctx.strokeStyle = RIM; ctx.lineWidth = 0.0018; ctx.stroke(); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
function trig(ctx, x, y, col = GC.k) {
  ctx.strokeStyle = col; ctx.lineWidth = 0.0055; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 0.008, y - 0.014, x + 0.002, y - 0.026); ctx.stroke(); ctx.lineCap = 'butt';
}
/* the muzzle seen side-on: a dark crown sliver rather than a hole */
function bore(ctx, x, y, r) { ctx.fillStyle = '#060607'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y, r * 0.35, r, 0, 0, TAU); ctx.fill(); }
const since = (it, k, dur) => clamp((G.time - ((it.st && it.st[k]) || -9)) / dur, 0, 1);
const slideKick = (it, amt = 0.03) => (1 - since(it, 'shot', 0.07)) * amt;
const cycleOff = (it, amt, dur = 0.35) => Math.sin(since(it, 'pump', dur) * Math.PI) * amt;

/* ============================================================ PISTOLS */
fireArm({
  id: 'glock', name: 'Glock 17', cat: 'pistols', cal: '9x19', cycle: 0.11, action: 'semi-auto', mass: 0.7,
  blurb: 'Polymer-framed striker pistol. Light, quick and forgiving.',
  fix: [{ box: [0.13, 0.027, 0.038, 0.04] }, { poly: [[-0.092, 0.014], [0.004, 0.014], [-0.02, -0.132], [-0.09, -0.128]], mat: 'plastic' }],
  gun: { muzzle: [0.172, 0.042], eject: [0.03, 0.066], spread: 0.012, sound: 'pistol' },
  draw(ctx, it) {
    const k = slideKick(it, 0.034);
    const grip = [[-0.072, 0.012], [0.004, 0.012], [0.002, -0.012], [0.013, -0.028, -0.001, -0.044], [0.009, -0.06, -0.006, -0.076], [0.004, -0.092, -0.012, -0.108], [-0.022, -0.128], [-0.087, -0.124], [-0.097, -0.06, -0.083, -0.004], [-0.098, 0.004], [-0.09, 0.014]];
    shp(ctx, GC.pk, grip);
    stipple(ctx, [[-0.08, -0.012], [-0.008, -0.012], [-0.022, -0.118], [-0.084, -0.114]], 'rgba(0,0,0,0.45)', 0.0065);
    line(ctx, -0.093, -0.01, -0.084, -0.11, lite(0.08), 0.003);
    gp(ctx, [-0.022, -0.126, -0.088, -0.122, -0.091, -0.137, -0.02, -0.141], GC.k, RIM);
    // frame + accessory rail
    shp(ctx, GC.pk, [[-0.09, 0.002], [0.164, 0.002], [0.166, 0.018], [-0.092, 0.018]]);
    gr(ctx, 0.072, -0.008, 0.09, 0.012, 0.002, GC.pk);
    slots(ctx, 0.08, 0.15, -0.006, 0.006, 0.007, 0.014, '#111214');
    triggerGuard(ctx, [[0.002, 0.0], [0.004, -0.036, 0.03, -0.037], [0.062, -0.037], [0.066, -0.022], [0.066, 0.002]], GC.pk, 0.0075);
    trig(ctx, 0.028, 0.0, GC.k); line(ctx, 0.031, -0.004, 0.034, -0.016, '#5a5f66', 0.002);
    gr(ctx, -0.024, 0.012, 0.032, 0.006, 0.002, GC.k);                    // slide stop
    gr(ctx, 0.03, 0.006, 0.014, 0.008, 0.002, '#0d0e10');                // takedown lever
    // slide
    ctx.save(); ctx.translate(-k, 0);
    shp(ctx, GC.k3, [[-0.093, 0.017], [0.168, 0.017], [0.168, 0.058], [0.159, 0.066], [-0.086, 0.066], [-0.093, 0.059]]);
    hline(ctx, -0.084, 0.158, 0.063, lite(0.2), 0.003);
    hline(ctx, -0.09, 0.165, 0.024, dark(0.35), 0.003);
    serr(ctx, -0.085, -0.052, 0.022, 0.058, 0.0052, dark(0.6), 0.0024);
    gr(ctx, 0.0, 0.05, 0.054, 0.016, 0.002, '#09090a');                   // ejection port
    gp(ctx, [-0.08, 0.066, -0.06, 0.066, -0.062, 0.076, -0.078, 0.076], GC.k);
    fillCircle(ctx, -0.075, 0.071, 0.0018, '#e8e8e8'); fillCircle(ctx, -0.065, 0.071, 0.0018, '#e8e8e8');
    gp(ctx, [0.148, 0.066, 0.158, 0.066, 0.157, 0.076, 0.15, 0.076], GC.k); fillCircle(ctx, 0.153, 0.072, 0.0018, '#e8e8e8');
    engrave(ctx, '9×19', 0.11, 0.04, 0.012);
    ctx.restore();
    gr(ctx, 0.004, 0.052, 0.046, 0.012, 0.001, '#6f767e');                // barrel hood in the port
    if (k > 0.01) cartridge(ctx, 0.028, 0.058, 0.026, 0.0045, 0.4);
    gr(ctx, 0.166, 0.028, 0.006, 0.026, 0.001, '#4c5259');                // barrel crown
    bore(ctx, 0.172, 0.042, 0.004);
  },
});

fireArm({
  id: 'deagle', name: 'Desert Eagle', cat: 'pistols', cal: '50ae', cycle: 0.34, action: 'semi-auto', mass: 2.0,
  blurb: 'Gas-operated hand cannon with a triangular barrel. Brutal recoil.',
  fix: [{ box: [0.182, 0.042, 0.076, 0.042] }, { poly: [[-0.106, 0.014], [0.002, 0.014], [-0.018, -0.136], [-0.094, -0.132]], mat: 'plastic' }],
  gun: { muzzle: [0.262, 0.05], eject: [0.0, 0.078], spread: 0.01, sound: 'deagle', shellSize: 0.02 },
  draw(ctx, it) {
    const k = slideKick(it, 0.05);
    const ss = '#b4bbc2', ssD = '#8a9199', ssL = '#d7dce1';
    const grip = [[-0.088, 0.012], [0.002, 0.012], [-0.004, -0.03], [0.007, -0.046, -0.008, -0.062], [0.004, -0.082, -0.011, -0.1], [-0.019, -0.134], [-0.093, -0.13], [-0.104, -0.06, -0.094, -0.002], [-0.106, 0.012]];
    shp(ctx, '#151617', grip);
    stipple(ctx, [[-0.086, -0.008], [-0.01, -0.008], [-0.02, -0.12], [-0.09, -0.118]], 'rgba(255,255,255,0.05)', 0.007);
    gp(ctx, [-0.019, -0.13, -0.094, -0.126, -0.096, -0.14, -0.017, -0.143], ssD, RIM);
    // frame runs the full length
    shp(ctx, ssD, [[-0.104, 0.0], [0.252, 0.0], [0.254, 0.022], [-0.106, 0.022]]);
    hline(ctx, -0.1, 0.25, 0.003, dark(0.3));
    triggerGuard(ctx, [[0.002, 0.0], [0.002, -0.042], [0.066, -0.042], [0.072, -0.036], [0.068, -0.032], [0.068, 0.002]], ssD, 0.008);
    trig(ctx, 0.03, 0.0, '#2a2c30');
    // hammer (ring)
    gp(ctx, [-0.1, 0.044, -0.126, 0.068, -0.122, 0.08, -0.1, 0.066], '#34383d');
    fillCircle(ctx, -0.117, 0.07, 0.004, '#0d0e10');
    // fixed barrel: triangular profile, top rail and a long flute
    shp(ctx, ss, [[0.096, 0.022], [0.256, 0.022], [0.256, 0.058], [0.248, 0.08], [0.096, 0.08]]);
    gp(ctx, [0.1, 0.058, 0.256, 0.058, 0.248, 0.08, 0.1, 0.08], ssL);
    gr(ctx, 0.112, 0.034, 0.128, 0.007, 0.0035, ssD, null);
    hline(ctx, 0.1, 0.25, 0.057, dark(0.25));
    gr(ctx, 0.1, 0.08, 0.152, 0.008, 0.001, ssD);
    for (let x = 0.106; x < 0.245; x += 0.013) gr(ctx, x, 0.081, 0.004, 0.007, 0.0006, '#6a7179', null);
    gp(ctx, [0.236, 0.088, 0.25, 0.088, 0.25, 0.1, 0.24, 0.1], '#2a2c30');
    engrave(ctx, '.50 AE', 0.18, 0.045, 0.012, 'rgba(0,0,0,0.45)');
    // slide
    ctx.save(); ctx.translate(-k, 0);
    shp(ctx, ss, [[-0.106, 0.022], [0.098, 0.022], [0.098, 0.08], [-0.098, 0.08], [-0.106, 0.072]]);
    gp(ctx, [-0.1, 0.064, 0.098, 0.064, 0.098, 0.08, -0.098, 0.08], ssL);
    slant(ctx, -0.098, -0.058, 0.028, 0.062, 0.0058, 0.006, dark(0.45), 0.0024);
    gr(ctx, -0.034, 0.058, 0.07, 0.02, 0.002, '#0a0a0b');
    gp(ctx, [-0.096, 0.08, -0.074, 0.08, -0.076, 0.092, -0.094, 0.092], '#2a2c30');
    fillCircle(ctx, -0.098, 0.05, 0.007, '#2a2c30');                     // ambidextrous safety
    line(ctx, -0.098, 0.05, -0.085, 0.056, '#2a2c30', 0.005);
    ctx.restore();
    cartridge(ctx, -0.0, 0.068, 0.05, 0.008, 0, GC.cu);
    gr(ctx, 0.02, 0.006, 0.02, 0.009, 0.002, '#4a5056');                 // takedown lever
    bore(ctx, 0.258, 0.05, 0.0068);
  },
});

fireArm({
  id: 'magnum', name: '.44 Magnum', cat: 'pistols', cal: '44mag', cycle: 0.48, action: 'double-action', mass: 1.4,
  blurb: 'Six-shot blued revolver with a full-lug barrel and wood grips.',
  fix: [{ box: [0.198, 0.04, 0.1, 0.04] }, { poly: [[-0.098, 0.022], [-0.03, 0.006], [-0.06, -0.128], [-0.104, -0.126]], mat: 'wood' }],
  gun: { muzzle: [0.302, 0.05], spread: 0.008, sound: 'revolver' },
  draw(ctx, it) {
    const bl = '#28303a', blD = '#1b2129', blL = '#3b4654';
    const grip = [[-0.032, 0.006], [-0.036, -0.03], [-0.026, -0.064, -0.046, -0.094], [-0.058, -0.128], [-0.1, -0.126], [-0.108, -0.092, -0.094, -0.04], [-0.098, -0.006], [-0.086, 0.024]];
    woodPart(ctx, grip, '#7a3f1f', 'rgba(30,10,2,0.4)');
    checker(ctx, [[-0.04, -0.03], [-0.046, -0.1], [-0.094, -0.1], [-0.09, -0.03]], 'rgba(20,6,0,0.42)', 0.0075);
    fillCircle(ctx, -0.066, -0.016, 0.0065, '#c9a14a', 'rgba(0,0,0,0.5)', 0.0015);
    // frame
    shp(ctx, bl, [[-0.094, 0.026], [-0.082, 0.056], [-0.05, 0.074], [0.1, 0.074], [0.1, 0.004], [0.0, 0.0], [-0.034, 0.004]]);
    hline(ctx, -0.045, 0.098, 0.072, lite(0.22));
    triggerGuard(ctx, [[-0.032, 0.002], [-0.034, -0.038, -0.002, -0.038], [0.024, -0.036, 0.03, 0.002]], bl, 0.0075);
    trig(ctx, -0.006, 0.0, blD);
    screw(ctx, -0.05, 0.03, 0.004); screw(ctx, -0.025, 0.012, 0.004);
    gr(ctx, -0.028, 0.044, 0.016, 0.01, 0.003, blL);                    // cylinder release
    serr(ctx, -0.026, -0.014, 0.046, 0.052, 0.003, dark(0.4), 0.0012);
    // fluted cylinder (rolls one chamber per shot)
    const roll = (1 - since(it, 'shot', 0.12)) * 0.019;
    gr(ctx, -0.006, 0.008, 0.094, 0.062, 0.008, blL);
    ctx.save(); ctx.beginPath(); ctx.rect(-0.006, 0.008, 0.094, 0.062); ctx.clip();
    for (let i = -1; i < 4; i++) gr(ctx, 0.006, 0.006 + i * 0.019 + roll, 0.07, 0.009, 0.0045, blD, null);
    const cg = ctx.createLinearGradient(0, 0.008, 0, 0.07);
    cg.addColorStop(0, 'rgba(0,0,0,0.45)'); cg.addColorStop(0.5, 'rgba(255,255,255,0.1)'); cg.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = cg; ctx.fillRect(-0.006, 0.008, 0.094, 0.062);
    ctx.restore();
    line(ctx, 0.088, 0.012, 0.088, 0.066, '#0b0d10', 0.003);              // barrel-cylinder gap
    // barrel: full-length ejector shroud and a ventilated rib
    shp(ctx, bl, [[0.098, 0.012], [0.296, 0.012], [0.302, 0.02], [0.302, 0.064], [0.098, 0.064]]);
    hline(ctx, 0.1, 0.298, 0.038, dark(0.35), 0.0025);
    hline(ctx, 0.1, 0.298, 0.06, lite(0.2));
    gr(ctx, 0.098, 0.064, 0.2, 0.009, 0.001, blD);
    slots(ctx, 0.11, 0.28, 0.066, 0.009, 0.005, 0.018, '#090b0e');
    gp(ctx, [0.272, 0.073, 0.296, 0.073, 0.296, 0.088, 0.286, 0.088], blD);
    gp(ctx, [0.287, 0.077, 0.294, 0.077, 0.294, 0.086, 0.289, 0.086], '#d23b2f', null);
    gp(ctx, [-0.05, 0.074, -0.02, 0.074, -0.02, 0.084, -0.046, 0.084], blD); // adjustable rear sight
    engrave(ctx, '.44 MAGNUM', 0.2, 0.05, 0.011, 'rgba(210,220,235,0.4)');
    // hammer spur
    shp(ctx, blD, [[-0.084, 0.04], [-0.066, 0.066], [-0.074, 0.078, -0.094, 0.084], [-0.104, 0.082], [-0.094, 0.072, -0.088, 0.06], [-0.094, 0.04]]);
    serr(ctx, -0.1, -0.09, 0.077, 0.083, 0.0028, lite(0.2), 0.0012);
    bore(ctx, 0.302, 0.05, 0.0065);
  },
});

/* ============================================================ SMGs */
fireArm({
  id: 'uzi', name: 'Uzi', cat: 'pistols', cal: '9x19', rpm: 600, mass: 3.5,
  blurb: 'Stamped-steel open-bolt SMG with the magazine in the grip. Stock folded.',
  fix: [{ box: [0.222, 0.046, 0.05, 0.04] }, { poly: [[-0.014, 0.0], [0.062, 0.0], [0.05, -0.222], [0.0, -0.222]], mat: 'plastic' }],
  gun: { muzzle: [0.276, 0.037], eject: [0.05, 0.072], spread: 0.03, sound: 'smg', auto: true },
  draw(ctx, it) {
    const k = slideKick(it, 0.02);
    // magazine and grip
    gr(ctx, 0.0, -0.222, 0.046, 0.12, 0.003, '#2d3035');
    gr(ctx, -0.003, -0.226, 0.052, 0.012, 0.003, '#202226');
    shp(ctx, GC.pk, [[-0.014, 0.0], [0.062, 0.0], [0.056, -0.128], [-0.012, -0.128]]);
    for (let y = -0.02; y > -0.12; y -= 0.011) hline(ctx, -0.006, 0.05, y, dark(0.4), 0.004);
    gr(ctx, -0.024, -0.075, 0.014, 0.07, 0.004, '#202226');               // grip safety
    // trigger guard
    triggerGuard(ctx, [[0.062, 0.0], [0.062, -0.034, 0.09, -0.046], [0.128, -0.046], [0.142, -0.022, 0.14, 0.0]], '#25282c', 0.0075);
    trig(ctx, 0.078, 0.0, GC.k);
    // folded stock lying under the receiver
    line(ctx, -0.168, 0.004, 0.172, 0.004, '#5c626a', 0.006);
    line(ctx, -0.168, 0.014, 0.172, 0.01, '#4a5056', 0.004);
    gp(ctx, [0.168, 0.016, 0.184, 0.016, 0.19, -0.04, 0.18, -0.046, 0.172, -0.004], '#3a3f45', RIM);
    // receiver with stamped ribs
    shp(ctx, '#2b2e33', [[-0.172, 0.012], [0.2, 0.012], [0.202, 0.078], [-0.168, 0.078], [-0.176, 0.07]]);
    for (const y of [0.024, 0.052]) { gr(ctx, -0.155, y, 0.33, 0.012, 0.006, '#34383e', null); hline(ctx, -0.15, 0.17, y + 0.011, lite(0.12), 0.0025); hline(ctx, -0.15, 0.17, y + 0.001, dark(0.4), 0.0025); }
    gr(ctx, 0.02, 0.04, 0.07, 0.022, 0.002, '#0a0a0b');                   // ejection port
    gr(ctx, 0.022 - k, 0.044, 0.05, 0.014, 0.001, '#6a7178');             // bolt face
    // top cover, cocking knob, sight ears
    gr(ctx, -0.17, 0.078, 0.36, 0.01, 0.003, '#24272b');
    gr(ctx, 0.11 - k * 3, 0.088, 0.022, 0.012, 0.004, '#3c4147'); serr(ctx, 0.113 - k * 3, 0.13 - k * 3, 0.09, 0.098, 0.004, dark(0.5), 0.0015);
    for (const x of [-0.158, -0.13]) gr(ctx, x, 0.088, 0.007, 0.02, 0.002, '#24272b');
    for (const x of [0.17, 0.19]) gr(ctx, x, 0.088, 0.006, 0.022, 0.002, '#24272b');
    fillCircle(ctx, -0.12, 0.03, 0.009, '#3d4248', '#111', 0.002);         // selector
    line(ctx, -0.12, 0.03, -0.112, 0.036, '#c9c9c9', 0.0025);
    // barrel nut and barrel
    gr(ctx, 0.2, 0.014, 0.026, 0.05, 0.004, '#3a3f45'); serr(ctx, 0.203, 0.223, 0.016, 0.062, 0.004, dark(0.5), 0.0015);
    tube(ctx, 0.226, 0.276, 0.037, 0.009, '#3b4047', '#9aa2ab');
    fillCircle(ctx, -0.175, 0.04, 0.006, null, '#555', 0.003);            // sling loop
    engrave(ctx, '9 mm', -0.07, 0.04, 0.011);
    bore(ctx, 0.276, 0.037, 0.0045);
  },
});

fireArm({
  id: 'mp9', name: 'MP9', cat: 'pistols', cal: '9x19', rpm: 1000, mass: 1.4,
  blurb: 'Compact polymer machine pistol with a folding foregrip. Stock folded.',
  fix: [{ box: [0.18, 0.042, 0.035, 0.044] }, { poly: [[-0.024, 0.0], [0.05, 0.0], [0.04, -0.2], [-0.012, -0.2]], mat: 'plastic' }],
  gun: { muzzle: [0.22, 0.04], eject: [0.03, 0.07], spread: 0.034, sound: 'smg', auto: true },
  draw(ctx, it) {
    gr(ctx, -0.012, -0.2, 0.046, 0.09, 0.003, '#2c2f33');
    gr(ctx, -0.015, -0.205, 0.052, 0.01, 0.003, '#17181b');
    const grip = [[-0.026, 0.0], [0.05, 0.0], [0.046, -0.04], [0.05, -0.06, 0.042, -0.08], [0.038, -0.112], [-0.014, -0.112], [-0.028, -0.06, -0.024, -0.03]];
    shp(ctx, GC.pk, grip);
    stipple(ctx, [[-0.02, -0.01], [0.04, -0.01], [0.034, -0.1], [-0.01, -0.1]], 'rgba(0,0,0,0.45)', 0.0065);
    triggerGuard(ctx, [[0.05, 0.0], [0.05, -0.03, 0.075, -0.034], [0.1, -0.034], [0.104, 0.0]], GC.pk, 0.0075);
    trig(ctx, 0.064, 0.0, GC.k);
    // folding vertical foregrip
    shp(ctx, GC.pk, [[0.11, 0.0], [0.138, 0.0], [0.136, -0.096], [0.13, -0.104], [0.114, -0.104], [0.108, -0.096]]);
    for (let y = -0.02; y > -0.095; y -= 0.012) hline(ctx, 0.112, 0.134, y, dark(0.45), 0.004);
    // body
    shp(ctx, GC.pk2, [[-0.15, 0.002], [0.152, 0.002], [0.162, 0.018], [0.162, 0.076], [-0.138, 0.076], [-0.152, 0.062]]);
    hline(ctx, -0.14, 0.16, 0.042, dark(0.35), 0.003);
    hline(ctx, -0.14, 0.16, 0.074, lite(0.16), 0.003);
    gr(ctx, 0.0, 0.05, 0.05, 0.018, 0.002, '#0a0a0b');
    rail(ctx, -0.13, 0.15, 0.076, 0.012, GC.k);
    gr(ctx, 0.12, -0.012, 0.04, 0.014, 0.002, GC.k); slots(ctx, 0.124, 0.152, -0.01, 0.005, 0.008, 0.009, '#111');
    // folded stock: a skeleton loop lying along the right side
    ctx.strokeStyle = '#4a4f57'; ctx.lineWidth = 0.007; ctx.strokeRect(-0.11, 0.012, 0.212, 0.028);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.0018; ctx.strokeRect(-0.1145, 0.0075, 0.221, 0.037);
    gr(ctx, 0.1, 0.004, 0.018, 0.044, 0.006, '#111214');
    gr(ctx, -0.172, 0.054, 0.024, 0.018, 0.004, GC.k);                   // charging handle
    gr(ctx, -0.01, 0.022, 0.016, 0.01, 0.004, '#c33a2a', null);           // safety button
    // threaded barrel
    tube(ctx, 0.162, 0.222, 0.04, 0.0105, '#30343a', '#848b94');
    serr(ctx, 0.192, 0.22, 0.031, 0.049, 0.0032, dark(0.55), 0.0012);
    bore(ctx, 0.222, 0.04, 0.0045);
  },
});

fireArm({
  id: 'vector', name: 'Kriss Vector', cat: 'pistols', cal: '45acp', rpm: 1200, mass: 2.7,
  blurb: 'Recoil-mitigating .45 SMG: the bolt is thrown downward, so it barely climbs.',
  fix: [{ box: [0.22, 0.034, 0.1, 0.05] }, { poly: [[-0.02, 0.016], [0.29, 0.016], [0.19, -0.07], [0.08, -0.07]], mat: 'plastic' }, { box: [0.13, 0.04, -0.26, 0.03], mat: 'plastic' }, { poly: [[-0.07, 0.0], [-0.01, 0.0], [-0.03, -0.12], [-0.08, -0.12]], mat: 'plastic' }],
  gun: { muzzle: [0.342, 0.05], eject: [0.04, 0.08], spread: 0.026, sound: 'smg', auto: true, kick: 0.012, brake: 0.45 },
  draw(ctx, it) {
    const k = slideKick(it, 0.015);
    // folding skeletal stock
    shpHole(ctx, GC.k2, [[-0.39, 0.075], [-0.12, 0.075], [-0.12, 0.02], [-0.3, -0.005], [-0.39, -0.02]], [[-0.36, 0.055], [-0.2, 0.055], [-0.2, 0.035], [-0.3, 0.018], [-0.36, 0.01]]);
    pad(ctx, -0.412, -0.024, 0.08, 0.022);
    // magazine (in front of the trigger guard)
    gr(ctx, 0.11, -0.205, 0.042, 0.15, 0.003, '#2a2d31');
    gr(ctx, 0.108, -0.21, 0.046, 0.01, 0.003, '#17181b');
    // grip
    const grip = [[-0.072, 0.004], [-0.008, 0.004], [-0.014, -0.03], [-0.006, -0.05, -0.016, -0.07], [-0.026, -0.12], [-0.082, -0.118], [-0.08, -0.06, -0.074, -0.03]];
    shp(ctx, GC.pk, grip);
    stipple(ctx, [[-0.07, -0.01], [-0.014, -0.01], [-0.028, -0.11], [-0.078, -0.108]], 'rgba(0,0,0,0.45)', 0.0065);
    // angled lower housing the Super V block
    shp(ctx, GC.pk2, [[-0.08, 0.02], [0.29, 0.02], [0.29, 0.0], [0.2, -0.066], [0.156, -0.072], [0.106, -0.072], [0.1, -0.04], [0.0, -0.034], [-0.012, 0.004], [-0.08, 0.004]]);
    hline(ctx, 0.17, 0.28, 0.006, dark(0.35), 0.003);
    line(ctx, 0.2, -0.06, 0.285, 0.0, lite(0.12), 0.003);
    triggerGuard(ctx, [[-0.008, 0.004], [0.004, -0.032, 0.03, -0.034], [0.1, -0.038]], GC.pk2, 0.0075);
    trig(ctx, 0.02, 0.0, GC.k);
    gr(ctx, -0.05, 0.008, 0.014, 0.01, 0.004, '#c9c9c9', null);          // selector
    // upper receiver
    shp(ctx, GC.k3, [[-0.12, 0.02], [0.272, 0.02], [0.278, 0.03], [0.278, 0.082], [-0.112, 0.082], [-0.12, 0.074]]);
    hline(ctx, -0.11, 0.27, 0.08, lite(0.16), 0.003);
    gr(ctx, 0.0, 0.056, 0.07, 0.018, 0.002, '#0a0a0b');
    gr(ctx, 0.004 - k, 0.06, 0.05, 0.01, 0.001, '#6a7178');
    gr(ctx, 0.2, 0.04, 0.05, 0.016, 0.004, GC.k);                        // charging handle
    rail(ctx, -0.11, 0.27, 0.082, 0.012, GC.k);
    gp(ctx, [-0.1, 0.094, -0.07, 0.094, -0.074, 0.114, -0.096, 0.114], GC.k);   // flip sights
    gp(ctx, [0.24, 0.094, 0.264, 0.094, 0.26, 0.116, 0.246, 0.116], GC.k);
    // shroud and flash hider
    tube(ctx, 0.278, 0.32, 0.05, 0.016, '#202226', '#5e646b');
    tube(ctx, 0.32, 0.344, 0.05, 0.011, '#2c3035', '#848b94');
    slots(ctx, 0.324, 0.334, 0.044, 0.008, 0.003, 0.02, '#0a0b0d');
    engrave(ctx, '.45 ACP', 0.14, 0.05, 0.012);
    bore(ctx, 0.344, 0.05, 0.005);
  },
});

fireArm({
  id: 'p90', name: 'P90', cat: 'pistols', cal: '57x28', rpm: 900, mass: 2.6,
  blurb: 'Bullpup PDW. 50 armour-piercing rounds ride in the clear top magazine.',
  fix: [{ box: [0.23, 0.05, -0.02, 0.0], mat: 'plastic' }, { box: [0.16, 0.036, -0.04, 0.086], mat: 'plastic' }, { box: [0.04, 0.012, 0.23, 0.02] }, { poly: [[0.0, -0.04], [0.14, -0.03], [0.13, -0.112], [0.03, -0.112]], mat: 'plastic' }],
  gun: { muzzle: [0.262, 0.02], eject: [-0.12, -0.05], ejectDown: true, spread: 0.03, sound: 'smg', auto: true, shellSize: 0.012 },
  draw(ctx, it) {
    const body = '#1d1f22';
    // barrel + flash hider
    tube(ctx, 0.2, 0.262, 0.02, 0.009, '#30343a', '#8a929b');
    slots(ctx, 0.236, 0.25, 0.015, 0.009, 0.003, 0.016, '#0a0b0d');
    // thumbhole body
    shpHole(ctx, body, [[-0.25, 0.05], [0.18, 0.05], [0.21, 0.02, 0.208, -0.004], [0.14, -0.03], [0.142, -0.1, 0.12, -0.112], [0.03, -0.112], [-0.06, -0.044], [-0.21, -0.052], [-0.26, -0.05, -0.262, -0.02]],
      [[0.004, -0.036], [0.1, -0.036], [0.112, -0.06, 0.1, -0.088], [0.034, -0.088], [0.018, -0.06, 0.004, -0.036]]);
    gp(ctx, [-0.25, 0.05, 0.18, 0.05, 0.19, 0.036, -0.254, 0.034], '#26292d', null);
    hline(ctx, -0.24, 0.17, 0.049, lite(0.16), 0.003);
    trig(ctx, 0.04, -0.034, GC.k);
    stipple(ctx, [[-0.2, -0.0], [-0.08, -0.0], [-0.08, -0.04], [-0.2, -0.045]], 'rgba(255,255,255,0.05)', 0.0075);
    line(ctx, 0.128, -0.04, 0.124, -0.1, lite(0.1), 0.003);
    gr(ctx, -0.11, -0.052, 0.05, 0.01, 0.003, '#0a0a0b');                // ejection chute (down)
    gr(ctx, 0.06, -0.006, 0.026, 0.012, 0.005, '#2c3035');                // charging handle
    fillCircle(ctx, 0.02, -0.02, 0.007, '#2c3035', '#000', 0.0015);       // selector dial
    // clear top magazine with the cartridges lying crosswise
    ctx.fillStyle = 'rgba(70,72,66,0.9)'; ctx.fillRect(-0.2, 0.05, 0.32, 0.038);
    for (let x = -0.186; x < 0.11; x += 0.0092) { gr(ctx, x, 0.056, 0.0062, 0.016, 0.0015, GC.br, null); gp(ctx, [x, 0.072, x + 0.0062, 0.072, x + 0.0031, 0.082], GC.cu, null); }
    gr(ctx, -0.2, 0.05, 0.32, 0.038, 0.006, 'rgba(160,170,160,0.22)', 'rgba(255,255,255,0.3)', 0.003);
    hline(ctx, -0.19, 0.11, 0.085, lite(0.3), 0.003);
    gr(ctx, -0.21, 0.046, 0.02, 0.046, 0.005, body);
    // ring sight
    shp(ctx, body, [[0.04, 0.086], [0.13, 0.086], [0.13, 0.1], [0.11, 0.122], [0.06, 0.122], [0.04, 0.1]]);
    fillCircle(ctx, 0.085, 0.104, 0.012, '#0a0a0b');
    fillCircle(ctx, 0.085, 0.104, 0.008, 'rgba(110,160,220,0.45)');
    fillCircle(ctx, 0.082, 0.107, 0.003, lite(0.7));
    engrave(ctx, '5.7×28', -0.15, 0.0, 0.011, 'rgba(255,255,255,0.25)');
    bore(ctx, 0.262, 0.02, 0.004);
  },
});

/* ============================================================ SHOTGUNS */
fireArm({
  id: 'spas', name: 'SPAS-12', cat: 'shotguns', cal: '12buck', cycle: 0.28, action: 'semi-auto', mass: 4.4,
  blurb: 'Dual-mode combat shotgun with a perforated heat shield and a skeletal hook stock.',
  fix: [{ box: [0.42, 0.042, 0.3, 0.034] }, { box: [0.2, 0.06, -0.32, 0.005] }, { poly: [[-0.1, 0.0], [-0.03, 0.0], [-0.05, -0.12], [-0.11, -0.115]], mat: 'plastic' }],
  gun: { muzzle: [0.72, 0.048], eject: [0.04, 0.072], spread: 0.07, sound: 'shotgun', shellCol: '#b0302a', shellSize: 0.022 },
  draw(ctx, it) {
    const st = '#2f3337';
    // skeletal stock with the forearm hook
    line(ctx, -0.12, 0.062, -0.5, 0.05, st, 0.014);
    line(ctx, -0.1, -0.06, -0.5, -0.04, st, 0.012);
    line(ctx, -0.36, 0.055, -0.38, -0.045, st, 0.008);
    hline(ctx, -0.48, -0.14, 0.057, lite(0.15), 0.0025);
    gr(ctx, -0.53, -0.07, 0.036, 0.14, 0.008, '#1c1e21');
    serr(ctx, -0.526, -0.498, -0.064, 0.064, 0.005, lite(0.06));
    ctx.strokeStyle = st; ctx.lineWidth = 0.01; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.5, -0.06); ctx.quadraticCurveTo(-0.46, -0.14, -0.38, -0.12); ctx.stroke(); ctx.lineCap = 'butt';
    fillCircle(ctx, -0.5, -0.06, 0.008, '#4a5056');
    fillCircle(ctx, -0.12, 0.062, 0.009, '#4a5056', '#111', 0.002);
    // pistol grip
    shp(ctx, GC.pk, [[-0.104, 0.002], [-0.03, 0.002], [-0.04, -0.06], [-0.05, -0.12], [-0.11, -0.115], [-0.11, -0.05]]);
    for (let y = -0.02; y > -0.11; y -= 0.012) hline(ctx, -0.098, -0.044, y, dark(0.45), 0.004);
    triggerGuard(ctx, [[-0.03, 0.0], [-0.03, -0.034, -0.004, -0.038], [0.04, -0.038], [0.046, 0.0]], '#25282c', 0.008);
    trig(ctx, -0.012, 0.0, GC.k);
    // receiver
    shp(ctx, '#25282c', [[-0.124, -0.002], [0.142, -0.002], [0.146, 0.01], [0.146, 0.07], [0.13, 0.078], [-0.11, 0.078], [-0.124, 0.066]]);
    hline(ctx, -0.11, 0.14, 0.076, lite(0.18), 0.003);
    gr(ctx, 0.0, 0.038, 0.08, 0.026, 0.002, '#0a0a0b');
    gr(ctx, 0.04, -0.004, 0.09, 0.012, 0.002, '#0d0e10');                  // loading port
    gr(ctx, 0.1, 0.012, 0.022, 0.014, 0.004, '#4a5056');                   // bolt release
    engrave(ctx, '12 GA', -0.05, 0.04, 0.012);
    screw(ctx, -0.09, 0.02, 0.004); screw(ctx, 0.12, 0.05, 0.004);
    // magazine tube and barrel
    tube(ctx, 0.146, 0.64, 0.016, 0.016, '#26292d', '#6d747d');
    gr(ctx, 0.636, 0.0, 0.026, 0.032, 0.006, '#202226');
    tube(ctx, 0.146, 0.72, 0.048, 0.012, '#2b2f34', '#7c838c');
    // perforated heat shield
    gr(ctx, 0.15, 0.03, 0.46, 0.046, 0.01, '#1c1e21');
    for (let r = 0; r < 2; r++) holes(ctx, 0.17 + r * 0.011, 0.6, 0.042 + r * 0.02, 0.0055, 0.022);
    hline(ctx, 0.155, 0.6, 0.074, lite(0.16), 0.003);
    // ribbed fore-end
    shp(ctx, GC.pk, [[0.16, -0.014], [0.39, -0.014], [0.4, 0.0], [0.4, 0.034], [0.16, 0.034], [0.152, 0.02]]);
    serr(ctx, 0.17, 0.39, -0.01, 0.03, 0.009, dark(0.55), 0.0035);
    hline(ctx, 0.165, 0.395, 0.032, lite(0.12), 0.0025);
    gr(ctx, 0.66, 0.034, 0.03, 0.032, 0.004, '#202226');                  // barrel clamp, sight
    gp(ctx, [0.672, 0.066, 0.688, 0.066, 0.684, 0.08, 0.676, 0.08], '#202226');
    bore(ctx, 0.72, 0.048, 0.009);
  },
});

fireArm({
  id: 'mossberg', name: 'Mossberg 500', cat: 'shotguns', cal: '12buck', cycle: 0.8, action: 'pump-action', mass: 3.4,
  blurb: 'Classic pump shotgun: vent rib barrel, synthetic furniture, rack it between shots.',
  fix: [{ box: [0.42, 0.042, 0.31, 0.034] }, { poly: [[-0.1, 0.072], [-0.58, 0.06], [-0.58, -0.115], [-0.12, -0.03]], mat: 'plastic' }],
  gun: { muzzle: [0.728, 0.052], eject: [0.04, 0.072], spread: 0.07, sound: 'shotgun', pump: true, shellCol: '#b0302a', shellSize: 0.022 },
  draw(ctx, it) {
    const pumpOff = -cycleOff(it, 0.075, 0.4);
    const stock = [[-0.096, 0.066], [-0.2, 0.062], [-0.56, 0.05], [-0.584, 0.058], [-0.584, -0.112], [-0.55, -0.118], [-0.3, -0.06], [-0.16, -0.044], [-0.12, -0.04, -0.1, 0.0]];
    shp(ctx, '#202225', stock);
    stipple(ctx, [[-0.24, 0.02], [-0.14, 0.02], [-0.12, -0.03], [-0.24, -0.05]], 'rgba(255,255,255,0.05)', 0.007);
    line(ctx, -0.55, 0.05, -0.2, 0.06, lite(0.14), 0.003);
    pad(ctx, -0.604, -0.115, 0.06, 0.024);
    fillCircle(ctx, -0.46, -0.06, 0.008, null, '#555', 0.003);            // sling swivel
    // trigger group
    triggerGuard(ctx, [[-0.08, 0.0], [-0.08, -0.034, -0.05, -0.04], [0.0, -0.04], [0.01, 0.0]], '#1b1d20', 0.008);
    trig(ctx, -0.054, 0.0, GC.k);
    // receiver
    shp(ctx, '#2a2e33', [[-0.1, -0.002], [0.146, -0.002], [0.146, 0.064], [0.13, 0.078], [-0.08, 0.078], [-0.1, 0.066]]);
    hline(ctx, -0.08, 0.13, 0.076, lite(0.2), 0.003);
    gr(ctx, 0.0, 0.034, 0.08, 0.026, 0.002, '#0a0a0b');
    gr(ctx, -0.07, 0.078, 0.02, 0.008, 0.003, '#5a6068');                  // tang safety
    gr(ctx, 0.0, -0.006, 0.12, 0.01, 0.002, '#0d0e10');
    engrave(ctx, '12 GAUGE', -0.04, 0.02, 0.011);
    // magazine tube, action bars, barrel with vent rib
    tube(ctx, 0.146, 0.6, 0.02, 0.016, '#26292d', '#6d747d');
    gr(ctx, 0.596, 0.002, 0.028, 0.036, 0.008, '#1c1e21');
    if (pumpOff < -0.005) gr(ctx, 0.146, 0.0, 0.08 - pumpOff, 0.008, 0.002, '#8b929b');
    tube(ctx, 0.146, 0.728, 0.052, 0.013, '#2a2e33', '#868d96');
    gr(ctx, 0.15, 0.067, 0.575, 0.004, 0.001, '#24272b');
    for (let x = 0.16; x < 0.72; x += 0.04) gr(ctx, x, 0.064, 0.006, 0.006, 0.001, '#24272b', null);
    fillCircle(ctx, 0.718, 0.073, 0.0045, '#d8b25a');
    fillCircle(ctx, 0.44, 0.073, 0.003, '#b8b8b8');
    // pump
    ctx.save(); ctx.translate(pumpOff, 0);
    shp(ctx, '#202225', [[0.21, -0.014], [0.42, -0.014], [0.43, 0.0], [0.43, 0.04], [0.21, 0.04], [0.2, 0.024]]);
    for (let y = -0.006; y < 0.036; y += 0.0085) hline(ctx, 0.224, 0.414, y, dark(0.55), 0.0035);
    hline(ctx, 0.214, 0.424, 0.038, lite(0.13), 0.0025);
    ctx.restore();
    bore(ctx, 0.728, 0.052, 0.009);
  },
});

fireArm({
  id: 'aa12', name: 'AA-12', cat: 'shotguns', cal: '12buck', rpm: 300, mass: 5.2,
  blurb: 'Full-auto shotgun with a 20-round drum. Gas-buffered, so it shoves rather than kicks.',
  fix: [{ box: [0.5, 0.06, 0.1, 0.05] }, { box: [0.1, 0.04, -0.33, -0.03], mat: 'plastic' }, { circle: [0.095, 0.11, -0.12] }],
  gun: { muzzle: [0.612, 0.052], eject: [0.05, 0.1], spread: 0.075, sound: 'shotgun', auto: true, shellCol: '#2f6a3a', shellSize: 0.022, brake: 0.55 },
  draw(ctx, it) {
    // drum
    const dc = [0.11, -0.12];
    gr(ctx, 0.06, -0.05, 0.1, 0.06, 0.004, '#1c1e21');
    fillCircle(ctx, dc[0], dc[1], 0.098, '#1d1f22', RIM, 0.005);
    fillCircle(ctx, dc[0], dc[1], 0.084, '#25282c');
    ctx.strokeStyle = dark(0.5); ctx.lineWidth = 0.004;
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; ctx.beginPath(); ctx.moveTo(dc[0] + Math.cos(a) * 0.04, dc[1] + Math.sin(a) * 0.04); ctx.lineTo(dc[0] + Math.cos(a) * 0.08, dc[1] + Math.sin(a) * 0.08); ctx.stroke(); }
    fillCircle(ctx, dc[0], dc[1], 0.036, '#30343a', RIM, 0.003);
    fillCircle(ctx, dc[0], dc[1], 0.012, '#5a6068');
    line(ctx, dc[0] - 0.024, dc[1], dc[0] + 0.024, dc[1], '#5a6068', 0.008);   // winding key
    // stock + lower
    shp(ctx, '#1d1f22', [[-0.42, 0.06], [-0.42, -0.07], [-0.38, -0.076], [-0.24, -0.02], [-0.12, -0.0], [-0.12, 0.06]]);
    pad(ctx, -0.442, -0.074, 0.06, 0.022);
    shp(ctx, GC.pk, [[-0.13, 0.002], [-0.06, 0.002], [-0.07, -0.06], [-0.08, -0.12], [-0.14, -0.115], [-0.138, -0.05]]);
    for (let y = -0.02; y > -0.11; y -= 0.012) hline(ctx, -0.13, -0.074, y, dark(0.45), 0.004);
    triggerGuard(ctx, [[-0.06, 0.0], [-0.06, -0.034, -0.03, -0.04], [0.04, -0.04], [0.05, 0.0]], '#1b1d20', 0.008);
    trig(ctx, -0.04, 0.0, GC.k);
    // main housing
    shp(ctx, '#26292d', [[-0.4, 0.0], [0.32, 0.0], [0.33, 0.012], [0.33, 0.094], [0.31, 0.104], [-0.39, 0.104], [-0.4, 0.094]]);
    hline(ctx, -0.39, 0.32, 0.102, lite(0.18), 0.003);
    hline(ctx, -0.39, 0.32, 0.03, dark(0.35), 0.003);
    slots(ctx, -0.32, -0.16, 0.05, 0.03, 0.03, 0.05, '#17181b');
    gr(ctx, 0.02, 0.05, 0.1, 0.034, 0.002, '#0a0a0b');                     // ejection port
    gr(ctx, 0.2, 0.036, 0.04, 0.02, 0.006, '#4a5056');                      // charging handle
    for (const x of [-0.36, -0.1, 0.18, 0.3]) screw(ctx, x, 0.016, 0.0045);
    // carry rail on standoffs
    for (const x of [-0.26, 0.0, 0.24]) gr(ctx, x, 0.104, 0.022, 0.022, 0.003, '#1d1f22');
    gr(ctx, -0.28, 0.124, 0.56, 0.014, 0.005, '#1d1f22');
    hline(ctx, -0.27, 0.27, 0.136, lite(0.15), 0.0025);
    // vented front shroud
    shp(ctx, '#1f2124', [[0.33, 0.016], [0.56, 0.016], [0.57, 0.03], [0.57, 0.086], [0.33, 0.086]]);
    for (let r = 0; r < 2; r++) holes(ctx, 0.35 + r * 0.012, 0.55, 0.036 + r * 0.03, 0.007, 0.026);
    gp(ctx, [0.53, 0.086, 0.55, 0.086, 0.548, 0.104, 0.534, 0.104], '#1d1f22');
    tube(ctx, 0.57, 0.612, 0.052, 0.013, '#2a2e33', '#868d96');
    engrave(ctx, '12 GA AUTO', -0.27, 0.075, 0.012);
    bore(ctx, 0.612, 0.052, 0.009);
  },
});

fireArm({
  id: 'saiga', name: 'Saiga-12 Dragon\'s Breath', cat: 'shotguns', cal: '12db', cycle: 0.3, action: 'semi-auto', mass: 3.6,
  blurb: 'AK-pattern semi-auto shotgun loaded with magnesium incendiary shells. Short range, sets everything alight.',
  fix: [{ box: [0.41, 0.036, 0.29, 0.034] }, { poly: [[-0.12, 0.064], [-0.56, 0.026], [-0.56, -0.115], [-0.12, -0.005]], mat: 'plastic' }, { poly: [[0.08, 0.0], [0.19, 0.0], [0.21, -0.2], [0.1, -0.21]], mat: 'plastic' }],
  gun: { muzzle: [0.71, 0.04], eject: [0.06, 0.066], spread: 0.1, sound: 'shotgun', shellCol: '#c4581c', shellSize: 0.022, range: 14,
    onPellet(it, m, a) {
      const v = it.body.getLinearVelocity();
      for (let i = 0; i < 4; i++) {
        const aa = a + rand(-0.12, 0.12), s = rand(10, 22);
        addP({ type: 'flame', x: m.x, y: m.y, vx: v.x + Math.cos(aa) * s, vy: v.y + Math.sin(aa) * s, life: rand(0.25, 0.5), size: rand(0.035, 0.06), src: it.body });
      }
      for (let i = 0; i < 3; i++) { const aa = a + rand(-0.15, 0.15), s = rand(16, 30); addP({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(aa) * s, vy: Math.sin(aa) * s, life: rand(0.3, 0.6), size: 0.008, color: '#ffd27a' }); }
      addLight(m.x + Math.cos(a) * 2, m.y + Math.sin(a) * 2, 5, '255,150,60', 0.6);
    } },
  draw(ctx, it) {
    const ch = slideKick(it, 0.06);
    // polymer stock
    shp(ctx, '#1d1f22', [[-0.116, 0.06], [-0.54, 0.024], [-0.562, 0.03], [-0.562, -0.112], [-0.53, -0.116], [-0.3, -0.06], [-0.12, -0.0]]);
    line(ctx, -0.53, 0.026, -0.13, 0.058, lite(0.14), 0.003);
    pad(ctx, -0.582, -0.114, 0.026, 0.022);
    // magazine with incendiary markings
    const mag = [[0.08, 0.0], [0.19, 0.0], [0.212, -0.198], [0.1, -0.212]];
    shp(ctx, '#202225', mag);
    ctx.save(); gpath(ctx, mag); ctx.clip();
    for (const y of [-0.06, -0.15]) { ctx.save(); ctx.translate(0.15, y); ctx.rotate(-0.1); ctx.fillStyle = '#e0641c'; ctx.fillRect(-0.08, -0.009, 0.16, 0.018); ctx.restore(); }
    ctx.restore();
    gp(ctx, [0.13, -0.09, 0.15, -0.09, 0.145, -0.12, 0.162, -0.112, 0.152, -0.135, 0.13, -0.135, 0.12, -0.11], '#f0a038', null);
    serr(ctx, 0.095, 0.18, -0.03, -0.02, 0.012, lite(0.08), 0.003);
    // grip + trigger
    shp(ctx, GC.pk, [[-0.1, 0.002], [-0.04, 0.002], [-0.06, -0.06], [-0.074, -0.124], [-0.124, -0.118], [-0.104, -0.05]]);
    for (let y = -0.02; y > -0.11; y -= 0.012) hline(ctx, -0.1 + y * 0.28, -0.05 + y * 0.28, y, dark(0.45), 0.004);
    triggerGuard(ctx, [[-0.04, 0.0], [-0.04, -0.034, -0.01, -0.038], [0.06, -0.034], [0.07, 0.0]], '#3a3f45', 0.006);
    trig(ctx, -0.014, 0.0, GC.k);
    // stamped receiver, dust cover, selector
    shp(ctx, '#2e3237', [[-0.12, 0.0], [0.222, 0.0], [0.222, 0.06], [-0.12, 0.06]]);
    shp(ctx, '#34383e', [[-0.116, 0.06], [0.2, 0.06], [0.2, 0.072, 0.18, 0.074], [-0.1, 0.074], [-0.116, 0.07]]);
    for (let x = -0.1; x < 0.18; x += 0.05) line(ctx, x, 0.062, x, 0.072, dark(0.35), 0.003);
    line(ctx, -0.06, 0.046, 0.14, 0.042, '#4c5259', 0.007);                 // selector lever
    gr(ctx, 0.12 - ch, 0.024, 0.04, 0.012, 0.004, '#5a6068');               // charging handle
    for (const p of [[-0.1, 0.012], [0.0, 0.012], [0.2, 0.012], [0.2, 0.048]]) fillCircle(ctx, p[0], p[1], 0.0035, '#5a6068');
    gr(ctx, 0.0, 0.03, 0.1, 0.024, 0.002, '#0a0a0b');
    gr(ctx, 0.222, 0.044, 0.04, 0.03, 0.004, '#2e3237');                    // rear sight block
    // handguards, gas tube, barrel, muzzle brake
    tube(ctx, 0.26, 0.5, 0.072, 0.009, '#30343a', '#8a929b');
    shp(ctx, '#1d1f22', [[0.222, 0.0], [0.42, 0.0], [0.43, 0.012], [0.43, 0.058], [0.222, 0.058]]);
    slots(ctx, 0.25, 0.4, 0.02, 0.03, 0.01, 0.045, '#0c0d0f');
    hline(ctx, 0.23, 0.42, 0.056, lite(0.12), 0.0025);
    tube(ctx, 0.43, 0.67, 0.04, 0.012, '#2a2e33', '#868d96');
    gr(ctx, 0.49, 0.03, 0.03, 0.06, 0.004, '#2e3237');                      // gas block
    gp(ctx, [0.62, 0.052, 0.64, 0.052, 0.636, 0.074, 0.624, 0.074], '#2e3237');
    gr(ctx, 0.66, 0.024, 0.05, 0.032, 0.004, '#202226');
    slots(ctx, 0.668, 0.7, 0.028, 0.006, 0.024, 0.014, '#0a0b0d');
    gr(ctx, 0.66, 0.022, 0.006, 0.036, 0.001, '#e0641c', null);
    engrave(ctx, 'INCENDIARY', 0.06, 0.016, 0.01, 'rgba(255,170,90,0.7)');
    bore(ctx, 0.71, 0.04, 0.009);
  },
});

/* ============================================================ ASSAULT RIFLES */
function curvedMag(ctx, top0, top1, bot0, bot1, bend, fill, ribs = 6, ribCol = dark(0.35)) {
  const segs = [top0, top1, [top1[0] + bend[0], top1[1] + bend[1], bot1[0], bot1[1]], bot0, [top0[0] + bend[0] * 0.9, top0[1] + bend[1], top0[0], top0[1]]];
  shp(ctx, fill, segs);
  ctx.save(); gpath(ctx, segs); ctx.clip();
  ctx.strokeStyle = ribCol; ctx.lineWidth = 0.004;
  for (let i = 1; i <= ribs; i++) {
    const t = i / (ribs + 1);
    const a = [lerp(top0[0], bot0[0], t) + bend[0] * 0.9 * Math.sin(t * Math.PI) * 0.5, lerp(top0[1], bot0[1], t)];
    const b = [lerp(top1[0], bot1[0], t) + bend[0] * Math.sin(t * Math.PI) * 0.5, lerp(top1[1], bot1[1], t)];
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  ctx.restore();
}
fireArm({
  id: 'ak47', name: 'AK-47', cat: 'rifles', cal: '762x39', rpm: 600, mass: 3.9,
  blurb: 'Long-stroke gas piston rifle: wood furniture, curved 30-round magazine, slant brake.',
  fix: [{ box: [0.33, 0.034, 0.27, 0.034] }, { poly: [[-0.1, 0.06], [-0.46, 0.024], [-0.46, -0.112], [-0.1, -0.004]], mat: 'wood' }, { poly: [[0.084, 0.0], [0.176, 0.0], [0.262, -0.2], [0.17, -0.226]], mat: 'plastic' }],
  gun: { muzzle: [0.635, 0.04], eject: [0.06, 0.062], spread: 0.018, sound: 'ak', auto: true, shellSize: 0.02, shellCol: '#a08a52' },
  draw(ctx, it) {
    const ch = slideKick(it, 0.06);
    const wd = '#a3582a';
    woodPart(ctx, [[-0.1, 0.058], [-0.44, 0.022], [-0.462, 0.026], [-0.462, -0.11], [-0.432, -0.116], [-0.26, -0.058], [-0.1, -0.004]], wd);
    gr(ctx, -0.474, -0.118, 0.014, 0.146, 0.004, '#3a3f45');              // steel buttplate
    fillCircle(ctx, -0.28, -0.02, 0.006, '#3a3f45');
    // curved bakelite magazine
    curvedMag(ctx, [0.084, 0.002], [0.176, 0.002], [0.17, -0.226], [0.262, -0.2], [0.016, -0.13], '#8f3f1c', 7, 'rgba(40,10,0,0.45)');
    // grip
    woodPart(ctx, [[-0.098, 0.002], [-0.044, 0.002], [-0.06, -0.06], [-0.072, -0.122], [-0.12, -0.116], [-0.104, -0.05]], '#6e3518');
    triggerGuard(ctx, [[-0.044, 0.0], [-0.044, -0.034, -0.014, -0.038], [0.06, -0.034], [0.072, 0.0]], '#2a2e33', 0.006);
    trig(ctx, -0.02, 0.0, GC.k);
    // receiver + dust cover
    shp(ctx, '#2a2e33', [[-0.11, 0.0], [0.212, 0.0], [0.212, 0.058], [-0.11, 0.058]]);
    shp(ctx, '#32373d', [[-0.106, 0.058], [0.19, 0.058], [0.192, 0.07, 0.17, 0.072], [-0.09, 0.072], [-0.106, 0.068]]);
    for (let x = -0.08; x < 0.17; x += 0.045) line(ctx, x, 0.061, x, 0.07, dark(0.35), 0.003);
    hline(ctx, -0.09, 0.17, 0.071, lite(0.2), 0.0025);
    line(ctx, -0.07, 0.046, 0.13, 0.04, '#4c5259', 0.0075);                // selector
    gr(ctx, 0.0, 0.03, 0.1, 0.022, 0.002, '#0a0a0b');
    gr(ctx, 0.13 - ch, 0.022, 0.044, 0.012, 0.005, '#6a7178');             // charging handle
    for (const p of [[-0.096, 0.012], [-0.04, 0.012], [0.196, 0.012], [0.196, 0.046], [0.07, 0.012]]) fillCircle(ctx, p[0], p[1], 0.0035, '#5a6068');
    engrave(ctx, '7.62×39', -0.03, 0.022, 0.011);
    gr(ctx, 0.212, 0.04, 0.036, 0.034, 0.004, '#2a2e33');                   // rear sight block
    gp(ctx, [0.214, 0.074, 0.25, 0.074, 0.25, 0.08, 0.214, 0.078], '#3a3f45');
    // gas tube with upper handguard, lower handguard
    tube(ctx, 0.25, 0.47, 0.072, 0.01, '#30343a', '#8a929b');
    woodPart(ctx, [[0.25, 0.062], [0.41, 0.062], [0.41, 0.084], [0.255, 0.084]], wd);
    gr(ctx, 0.405, 0.06, 0.012, 0.026, 0.002, '#3a3f45');
    woodPart(ctx, [[0.212, 0.0], [0.41, 0.0], [0.416, 0.01], [0.416, 0.056], [0.212, 0.056]], wd);
    for (const x of [0.25, 0.28, 0.31, 0.34]) line(ctx, x, 0.004, x, 0.05, 'rgba(40,14,0,0.35)', 0.004);
    gr(ctx, 0.205, 0.0, 0.012, 0.058, 0.002, '#3a3f45');
    // barrel, cleaning rod, gas block, front sight, slant brake
    tube(ctx, 0.416, 0.6, 0.04, 0.0095, '#2a2e33', '#868d96');
    line(ctx, 0.416, 0.022, 0.59, 0.022, '#6a7178', 0.004);
    gr(ctx, 0.46, 0.026, 0.03, 0.058, 0.004, '#2a2e33');
    gr(ctx, 0.54, 0.024, 0.026, 0.03, 0.004, '#2a2e33');
    gp(ctx, [0.546, 0.054, 0.562, 0.054, 0.558, 0.084, 0.55, 0.084], '#2a2e33');
    gp(ctx, [0.6, 0.03, 0.636, 0.03, 0.628, 0.05, 0.6, 0.05], '#202226');
    line(ctx, 0.612, 0.05, 0.626, 0.05, '#0a0b0d', 0.003);
    bore(ctx, 0.636, 0.04, 0.0055);
  },
});

fireArm({
  id: 'm4a1s', name: 'M4A1-S', cat: 'rifles', cal: '556', rpm: 800, mass: 3.4,
  blurb: 'Carbine fitted with a long suppressor: muffled report, no muzzle flash, no tracer.',
  fix: [{ box: [0.31, 0.04, 0.18, 0.05] }, { box: [0.13, 0.046, -0.3, 0.02], mat: 'plastic' }, { box: [0.13, 0.027, 0.6, 0.055] }, { poly: [[0.07, 0.0], [0.15, 0.0], [0.17, -0.2], [0.09, -0.205]] }],
  gun: { muzzle: [0.735, 0.055], eject: [0.04, 0.08], spread: 0.012, sound: 'suppressed', auto: true, flash: 0, tracer: false, shellSize: 0.018 },
  draw(ctx, it) {
    const ch = slideKick(it, 0.04);
    // stock + buffer tube
    tube(ctx, -0.3, -0.1, 0.05, 0.015, '#202226', '#5e646b');
    shp(ctx, '#202226', [[-0.42, 0.074], [-0.25, 0.074], [-0.23, 0.06], [-0.23, 0.034], [-0.32, 0.01], [-0.38, -0.034], [-0.42, -0.07]]);
    gr(ctx, -0.4, 0.04, 0.12, 0.02, 0.004, '#17181b');
    gr(ctx, -0.36, 0.0, 0.034, 0.024, 0.008, '#17181b');                    // adjustment lever
    pad(ctx, -0.44, -0.074, 0.078, 0.022);
    // magazine
    curvedMag(ctx, [0.072, -0.03], [0.148, -0.03], [0.09, -0.205], [0.168, -0.2], [0.03, -0.08], '#2c3035', 4, dark(0.4));
    // lower receiver, grip
    shp(ctx, '#2b2f34', [[-0.1, 0.0], [0.19, 0.0], [0.19, 0.045], [-0.1, 0.045]]);
    shp(ctx, '#2b2f34', [[0.064, 0.0], [0.156, 0.0], [0.152, -0.036], [0.068, -0.036]]);
    shp(ctx, GC.pk, [[-0.082, 0.002], [-0.03, 0.002], [-0.046, -0.05], [-0.06, -0.114], [-0.108, -0.106], [-0.094, -0.04]]);
    for (let y = -0.02; y > -0.1; y -= 0.012) hline(ctx, -0.092 + y * 0.3, -0.05 + y * 0.3, y, dark(0.4), 0.004);
    triggerGuard(ctx, [[-0.03, 0.0], [-0.03, -0.03, 0.0, -0.034], [0.062, -0.034], [0.064, 0.0]], '#2b2f34', 0.007);
    trig(ctx, 0.0, 0.0, GC.k);
    gr(ctx, -0.052, 0.018, 0.016, 0.014, 0.005, '#5a6068');                  // selector
    gr(ctx, 0.15, 0.014, 0.014, 0.014, 0.004, '#5a6068');                    // mag release
    // upper receiver, forward assist, dust cover, rail, rear sight
    shp(ctx, '#30353b', [[-0.1, 0.045], [0.2, 0.045], [0.2, 0.086], [-0.1, 0.086]]);
    hline(ctx, -0.1, 0.2, 0.045, dark(0.5), 0.003);
    gr(ctx, 0.02, 0.052, 0.08, 0.024, 0.002, '#0a0a0b');
    gr(ctx, 0.022, 0.054, 0.076, 0.02, 0.001, '#3a3f45');
    fillCircle(ctx, -0.02, 0.064, 0.012, '#24272b', RIM, 0.002); fillCircle(ctx, -0.02, 0.064, 0.006, '#3a3f45');
    rail(ctx, -0.1, 0.2, 0.086, 0.012, '#24272b');
    gr(ctx, -0.13 - ch, 0.08, 0.04, 0.012, 0.004, '#24272b');                // charging handle
    gp(ctx, [-0.08, 0.098, -0.04, 0.098, -0.046, 0.124, -0.074, 0.124], '#24272b');
    fillCircle(ctx, -0.06, 0.114, 0.004, '#0a0a0b');
    engrave(ctx, '5.56', 0.05, 0.022, 0.011);
    // round ribbed handguard, delta ring, front sight
    gr(ctx, 0.2, 0.028, 0.016, 0.062, 0.003, '#24272b');
    shp(ctx, '#202225', [[0.216, 0.03], [0.43, 0.03], [0.43, 0.086], [0.216, 0.086]]);
    serr(ctx, 0.226, 0.42, 0.036, 0.08, 0.0105, dark(0.5), 0.004);
    hline(ctx, 0.22, 0.428, 0.084, lite(0.15), 0.0025);
    slots(ctx, 0.236, 0.41, 0.07, 0.02, 0.006, 0.03, '#0b0c0e');
    tube(ctx, 0.43, 0.48, 0.055, 0.0085, '#2a2e33', '#868d96');
    gp(ctx, [0.44, 0.04, 0.462, 0.04, 0.458, 0.122, 0.452, 0.122], '#24272b');
    gr(ctx, 0.442, 0.038, 0.02, 0.028, 0.003, '#24272b');
    // suppressor
    tube(ctx, 0.48, 0.738, 0.055, 0.026, '#1f2123', '#62686f');
    for (const x of [0.5, 0.71]) line(ctx, x, 0.03, x, 0.08, dark(0.55), 0.004);
    serr(ctx, 0.484, 0.496, 0.032, 0.078, 0.004, dark(0.45), 0.0015);
    engrave(ctx, 'SUPPRESSED', 0.6, 0.055, 0.011, 'rgba(255,255,255,0.22)');
    bore(ctx, 0.738, 0.055, 0.006);
  },
});

fireArm({
  id: 'aug', name: 'Steyr AUG', cat: 'rifles', cal: '556', rpm: 700, mass: 3.6,
  blurb: 'Green polymer bullpup with an integrated 1.5× optic and a clear magazine.',
  fix: [{ box: [0.29, 0.05, -0.13, 0.02], mat: 'plastic' }, { box: [0.2, 0.014, 0.33, 0.048] }, { box: [0.14, 0.02, 0.02, 0.12] }, { poly: [[-0.04, 0.0], [0.14, 0.0], [0.13, -0.13], [-0.02, -0.13]], mat: 'plastic' }],
  gun: { muzzle: [0.535, 0.048], eject: [-0.2, 0.06], spread: 0.012, sound: 'rifle', auto: true, shellSize: 0.018 },
  draw(ctx, it) {
    const g = '#56623f', gD = '#414b30', gL = '#6c7a50';
    // clear magazine with cartridges
    const mag = [[-0.21, -0.01], [-0.13, -0.01], [-0.1, -0.12, -0.11, -0.2], [-0.19, -0.205], [-0.18, -0.11, -0.21, -0.01]];
    shp(ctx, 'rgba(60,64,58,0.92)', mag);
    ctx.save(); gpath(ctx, mag); ctx.clip();
    for (let i = 0; i < 9; i++) cartridge(ctx, -0.17 + i * 0.0035, -0.03 - i * 0.017, 0.05, 0.006, 0.06, GC.cu);
    ctx.restore();
    shp(ctx, 'rgba(200,210,200,0.14)', mag, 'rgba(255,255,255,0.3)', 0.003);
    // full-hand trigger guard and grip
    triggerGuard(ctx, [[0.13, -0.01], [0.13, -0.11, 0.1, -0.13], [0.04, -0.13]], gD, 0.012);
    shp(ctx, g, [[-0.04, 0.0], [0.03, 0.0], [0.024, -0.06], [0.03, -0.1, 0.012, -0.132], [-0.034, -0.13], [-0.04, -0.06, -0.044, -0.02]]);
    for (let y = -0.02; y > -0.12; y -= 0.012) hline(ctx, -0.034, 0.018, y, 'rgba(0,0,0,0.3)', 0.004);
    trig(ctx, 0.058, -0.004, GC.k);
    // stock shell
    shp(ctx, g, [[-0.42, 0.074], [0.12, 0.074], [0.146, 0.06], [0.146, 0.006], [0.12, -0.012], [-0.04, -0.012], [-0.1, -0.012], [-0.22, -0.012], [-0.3, -0.03], [-0.42, -0.074], [-0.436, -0.06, -0.436, 0.06]]);
    hline(ctx, -0.41, 0.12, 0.072, lite(0.2), 0.003);
    gp(ctx, [-0.42, 0.03, -0.24, 0.03, -0.26, -0.004, -0.42, -0.05], gD, null);
    gr(ctx, -0.18, 0.034, 0.06, 0.024, 0.002, '#0a0a0b');                    // ejection port (behind the grip)
    fillCircle(ctx, -0.04, 0.03, 0.013, gD, RIM, 0.002); fillCircle(ctx, -0.04, 0.03, 0.006, '#1d1f22');   // crossbolt safety
    // optic / carry handle
    shp(ctx, g, [[-0.12, 0.074], [-0.1, 0.11], [0.12, 0.11], [0.15, 0.074]]);
    tube(ctx, -0.1, 0.16, 0.126, 0.017, gD, gL);
    gr(ctx, 0.15, 0.104, 0.04, 0.046, 0.01, g);                              // objective bell
    gr(ctx, -0.14, 0.106, 0.044, 0.04, 0.012, '#1d1f22');                    // eyepiece
    fillCircle(ctx, 0.188, 0.127, 0.014, 'rgba(120,180,140,0.5)');
    gr(ctx, -0.07, 0.058, 0.16, 0.01, 0.003, '#0a0a0b');                     // charging slot
    gr(ctx, 0.08 - slideKick(it, 0.05), 0.054, 0.02, 0.018, 0.004, '#1d1f22');
    // barrel, gas cylinder, folding foregrip, flash hider
    tube(ctx, 0.146, 0.5, 0.048, 0.011, '#2a2e33', '#868d96');
    tube(ctx, 0.146, 0.28, 0.024, 0.009, '#2a2e33', '#6d747d');
    gr(ctx, 0.16, 0.02, 0.028, 0.05, 0.004, '#2a2e33');
    shp(ctx, g, [[0.17, 0.016], [0.2, 0.016], [0.214, -0.08], [0.2, -0.09], [0.186, -0.09]]);
    for (let y = -0.01; y > -0.08; y -= 0.012) hline(ctx, 0.182, 0.206, y, 'rgba(0,0,0,0.3)', 0.004);
    tube(ctx, 0.5, 0.536, 0.048, 0.012, '#202226', '#5e646b');
    slots(ctx, 0.508, 0.528, 0.042, 0.008, 0.003, 0.014, '#0a0b0d');
    bore(ctx, 0.536, 0.048, 0.0055);
  },
});

/* ============================================================ SNIPER RIFLES */
/* telescopic sight: tube, bells, turrets, rings */
function scope(ctx, x0, x1, y, r, o = {}) {
  const body = o.col || '#1b1d20', light = o.light || '#5e646b';
  const ob = o.obj || r * 1.5, oc = o.ocu || r * 1.35;
  for (const rx of o.rings || []) { gr(ctx, rx - 0.012, o.base || y - r - 0.03, 0.024, (y - r) - (o.base || y - r - 0.03) + 0.004, 0.003, '#202226'); gr(ctx, rx - 0.014, y - r - 0.004, 0.028, 2 * r + 0.008, 0.004, '#26292d'); }
  tube(ctx, x0 + 0.05, x1 - 0.07, y, r, body, light);
  shp(ctx, body, [[x1 - 0.08, y - r], [x1 - 0.04, y - ob], [x1, y - ob], [x1, y + ob], [x1 - 0.04, y + ob], [x1 - 0.08, y + r]]);
  shp(ctx, body, [[x0 + 0.055, y - r], [x0 + 0.03, y - oc], [x0, y - oc], [x0, y + oc], [x0 + 0.03, y + oc], [x0 + 0.055, y + r]]);
  gr(ctx, x0 - 0.012, y - oc + 0.004, 0.016, 2 * oc - 0.008, 0.004, '#111214');
  serr(ctx, x0 + 0.004, x0 + 0.026, y - oc + 0.004, y + oc - 0.004, 0.005, lite(0.08), 0.0018);
  hline(ctx, x0 + 0.05, x1 - 0.07, y + r * 0.55, lite(0.25), 0.003);
  const tx = o.turret != null ? o.turret : (x0 + x1) / 2;
  gr(ctx, tx - 0.022, y - r * 0.6, 0.044, r * 1.2, 0.004, body);
  gr(ctx, tx - 0.016, y + r * 0.6, 0.032, r * 1.1, 0.003, '#232528');
  serr(ctx, tx - 0.013, tx + 0.013, y + r * 0.7, y + r * 1.6, 0.0042, lite(0.12), 0.0016);
  fillCircle(ctx, tx, y, r * 0.75, '#232528', RIM, 0.002);
  fillCircle(ctx, x1 + 0.002, y, ob * 0.7, o.lens || 'rgba(110,170,230,0.45)');
  fillCircle(ctx, x1 + 0.002, y + ob * 0.3, ob * 0.2, lite(0.6));
}
function boltHandle(ctx, it, x, y, len = 0.06, knob = 0.014, col = '#3a3f45') {
  const t = since(it, 'pump', 0.5);
  const lift = Math.sin(clamp(t * 3, 0, 1) * Math.PI / 2) * (t < 0.8 ? 1 : (1 - t) * 5);
  const back = Math.sin(t * Math.PI) * 0.06;
  const ex = x - back - 0.02 + lift * 0.0, ey = y - len * (1 - lift * 0.7);
  line(ctx, x - back, y, ex, ey, col, 0.008);
  fillCircle(ctx, ex, ey, knob, '#202226', RIM, 0.002);
  fillCircle(ctx, ex - knob * 0.3, ey + knob * 0.35, knob * 0.3, lite(0.2));
  return back;
}
fireArm({
  id: 'awp', name: 'AWP', cat: 'rifles', cal: '338lm', cycle: 1.45, action: 'bolt-action', mass: 6.5,
  blurb: 'Arctic-warfare magnum rifle in a green thumbhole stock. One shot, one kill, many limbs.',
  fix: [{ box: [0.45, 0.026, 0.3, 0.062] }, { poly: [[-0.7, 0.11], [-0.36, 0.11], [-0.14, 0.04], [-0.11, -0.15], [-0.7, -0.13]], mat: 'plastic' }, { box: [0.27, 0.035, 0.12, 0.005], mat: 'plastic' }, { box: [0.2, 0.03, 0.08, 0.135] }],
  gun: { muzzle: [0.748, 0.064], eject: [0.04, 0.09], spread: 0.0, sound: 'awp', bolt: true, shellSize: 0.026, apMul: 0.6 },
  draw(ctx, it) {
    const g = '#56693f', gD = '#435230', gL = '#6c8250';
    // thumbhole stock
    shpHole(ctx, g, [[-0.68, 0.09], [-0.66, 0.112], [-0.42, 0.112], [-0.36, 0.064], [-0.14, 0.04], [0.38, 0.04], [0.4, 0.026], [0.4, 0.0], [0.15, -0.024], [0.07, -0.032], [-0.024, -0.032], [-0.04, -0.06], [-0.05, -0.15], [-0.11, -0.152], [-0.4, -0.12], [-0.664, -0.132], [-0.68, -0.122]],
      [[-0.15, 0.016], [-0.33, 0.034], [-0.38, 0.004, -0.37, -0.07], [-0.2, -0.088], [-0.13, -0.06]]);
    hline(ctx, -0.65, -0.43, 0.11, lite(0.2), 0.003);
    line(ctx, -0.36, 0.064, -0.14, 0.04, lite(0.16), 0.003);
    gp(ctx, [-0.05, -0.04, -0.03, -0.04, -0.044, -0.14, -0.064, -0.14], gD, null);
    stipple(ctx, [[-0.1, -0.03], [-0.04, -0.03], [-0.05, -0.14], [-0.1, -0.14]], 'rgba(0,0,0,0.3)', 0.007);
    hline(ctx, -0.12, 0.38, 0.006, gD, 0.01);
    pad(ctx, -0.7, -0.124, 0.11, 0.022);
    line(ctx, -0.6, -0.13, -0.6, -0.16, '#2a2c30', 0.008);                 // rear monopod spike
    fillCircle(ctx, 0.32, -0.006, 0.006, null, '#555', 0.003);
    // magazine + trigger guard
    gr(ctx, 0.04, -0.07, 0.08, 0.05, 0.004, '#1d1f22');
    gr(ctx, 0.036, -0.076, 0.088, 0.01, 0.003, '#2a2c30');
    triggerGuard(ctx, [[-0.024, -0.03], [-0.024, -0.064, 0.0, -0.066], [0.03, -0.066], [0.034, -0.032]], '#1d1f22', 0.007);
    trig(ctx, 0.004, -0.032, GC.k);
    // action, bolt
    shp(ctx, '#202226', [[-0.15, 0.04], [0.22, 0.04], [0.22, 0.088], [-0.14, 0.088], [-0.15, 0.08]]);
    hline(ctx, -0.14, 0.22, 0.086, lite(0.18), 0.003);
    gr(ctx, -0.02, 0.06, 0.1, 0.02, 0.002, '#0a0a0b');
    const back = boltHandle(ctx, it, -0.08, 0.064, 0.055, 0.015);
    gr(ctx, -0.17 - back, 0.05, 0.03, 0.03, 0.006, '#2a2c30');               // bolt shroud
    // barrel with flutes, muzzle brake
    tube(ctx, 0.22, 0.68, 0.064, 0.017, '#24272b', '#7c838c');
    for (const y of [0.058, 0.07]) hline(ctx, 0.42, 0.66, y, dark(0.5), 0.003);
    gr(ctx, 0.68, 0.044, 0.07, 0.04, 0.006, '#1d1f22');
    slots(ctx, 0.69, 0.735, 0.05, 0.012, 0.028, 0.02, '#08090a');
    // folded bipod
    line(ctx, 0.36, 0.03, 0.6, 0.032, '#2a2c30', 0.008); line(ctx, 0.36, 0.022, 0.6, 0.024, '#3a3f45', 0.006);
    gr(ctx, 0.34, 0.016, 0.03, 0.026, 0.004, '#2a2c30');
    // scope
    rail(ctx, -0.14, 0.22, 0.088, 0.01, '#1d1f22');
    scope(ctx, -0.18, 0.32, 0.135, 0.019, { rings: [-0.06, 0.14], base: 0.096, turret: 0.04, lens: 'rgba(120,200,160,0.45)' });
    engrave(ctx, '.338 LM', 0.12, 0.064, 0.011);
    bore(ctx, 0.748, 0.064, 0.006);
  },
});

fireArm({
  id: 'mosin', name: 'Mosin-Nagant', cat: 'rifles', cal: '762x54', cycle: 1.6, action: 'bolt-action', mass: 4.0,
  blurb: 'Century-old Russian bolt-action: long wood stock, straight bolt handle, hooded front sight.',
  fix: [{ box: [0.48, 0.03, 0.3, 0.04] }, { poly: [[-0.1, 0.04], [-0.7, 0.05], [-0.7, -0.1], [-0.08, -0.03]], mat: 'wood' }, { box: [0.15, 0.012, 0.64, 0.056] }],
  gun: { muzzle: [0.786, 0.056], eject: [0.03, 0.08], spread: 0.0, sound: 'sniper', bolt: true, shellSize: 0.024 },
  draw(ctx, it) {
    const w = '#8d4622';
    woodPart(ctx, [[-0.7, 0.05], [-0.42, 0.036], [-0.16, 0.038], [-0.1, 0.032], [0.0, 0.032], [0.48, 0.036], [0.5, 0.03], [0.5, 0.004], [0.12, -0.008], [0.08, -0.034], [-0.05, -0.034], [-0.12, -0.02], [-0.3, -0.064], [-0.68, -0.112], [-0.7, -0.104]], w, 'rgba(40,12,0,0.4)');
    gr(ctx, -0.712, -0.11, 0.014, 0.162, 0.004, '#30343a');
    gr(ctx, -0.5, -0.07, 0.04, 0.012, 0.004, '#1a0d05');                    // sling slot
    gr(ctx, 0.2, -0.002, 0.04, 0.01, 0.004, '#1a0d05');
    // magazine and trigger guard
    gr(ctx, -0.04, -0.06, 0.12, 0.032, 0.004, '#2a2e33');
    triggerGuard(ctx, [[-0.12, -0.022], [-0.11, -0.06, -0.07, -0.06], [-0.04, -0.056]], '#2a2e33', 0.007);
    trig(ctx, -0.084, -0.026, GC.k);
    // octagonal receiver
    shp(ctx, '#2a2e33', [[-0.12, 0.032], [0.16, 0.032], [0.16, 0.078], [-0.11, 0.078], [-0.12, 0.07]]);
    hline(ctx, -0.11, 0.16, 0.066, lite(0.18), 0.0025); hline(ctx, -0.11, 0.16, 0.044, dark(0.4), 0.0025);
    gr(ctx, -0.04, 0.05, 0.1, 0.022, 0.002, '#0a0a0b');
    const back = boltHandle(ctx, it, -0.06, 0.06, 0.06, 0.013);
    gr(ctx, -0.15 - back, 0.044, 0.03, 0.028, 0.008, '#3a3f45');            // cocking knob
    // upper handguard, barrel bands, ladder sight
    woodPart(ctx, [[0.2, 0.064], [0.46, 0.064], [0.46, 0.08], [0.21, 0.08]], w);
    for (const x of [0.24, 0.44]) gr(ctx, x, 0.0, 0.016, 0.084, 0.002, '#30343a');
    gr(ctx, 0.16, 0.074, 0.06, 0.012, 0.002, '#30343a');
    gp(ctx, [0.17, 0.086, 0.21, 0.086, 0.205, 0.096, 0.176, 0.096], '#30343a');
    // barrel, cleaning rod, hooded front sight
    tube(ctx, 0.5, 0.786, 0.056, 0.0095, '#2a2e33', '#868d96');
    line(ctx, 0.5, 0.032, 0.77, 0.032, '#6a7178', 0.004);
    gr(ctx, 0.74, 0.042, 0.03, 0.03, 0.006, '#2a2e33');
    shp(ctx, '#2a2e33', [[0.742, 0.066], [0.77, 0.066], [0.77, 0.09, 0.756, 0.09], [0.742, 0.09, 0.742, 0.066]]);
    fillCircle(ctx, 0.756, 0.077, 0.006, '#0a0a0b');
    engrave(ctx, '7.62×54R', 0.02, 0.04, 0.011);
    bore(ctx, 0.786, 0.056, 0.0055);
  },
});

fireArm({
  id: 'm40', name: 'M40', cat: 'rifles', cal: '762x51', cycle: 1.3, action: 'bolt-action', mass: 6.6,
  blurb: 'Marine sniper rifle: heavy barrel, camouflaged fibreglass stock, fixed 10× scope.',
  fix: [{ box: [0.4, 0.026, 0.33, 0.06] }, { poly: [[-0.62, 0.1], [-0.36, 0.1], [-0.16, 0.044], [-0.06, -0.14], [-0.62, -0.12]], mat: 'plastic' }, { box: [0.22, 0.032, 0.2, 0.012], mat: 'plastic' }, { box: [0.24, 0.026, 0.06, 0.14] }],
  gun: { muzzle: [0.728, 0.06], eject: [0.04, 0.09], spread: 0.0, sound: 'sniper', bolt: true, shellSize: 0.024 },
  draw(ctx, it) {
    const stock = [[-0.62, 0.09], [-0.6, 0.102], [-0.38, 0.102], [-0.34, 0.07], [-0.16, 0.044], [0.42, 0.044], [0.44, 0.03], [0.44, 0.0], [0.12, -0.02], [0.06, -0.03], [-0.02, -0.03], [-0.03, -0.06], [-0.05, -0.142], [-0.11, -0.142], [-0.12, -0.06], [-0.3, -0.07], [-0.6, -0.118], [-0.62, -0.108]];
    shp(ctx, '#4b5136', stock);
    camo(ctx, stock, ['#5f5a3c', '#2f3324', '#6b6446', '#3c4a2c'], 4);
    shp(ctx, null, stock, RIM, 0.005);
    gr(ctx, -0.6, 0.1, 0.2, 0.006, 0.002, '#24261d');                         // cheek riser posts
    pad(ctx, -0.642, -0.118, 0.1, 0.022);
    gr(ctx, 0.04, -0.064, 0.07, 0.036, 0.004, '#1d1f22');
    triggerGuard(ctx, [[-0.02, -0.03], [-0.02, -0.064, 0.004, -0.066], [0.03, -0.066], [0.036, -0.032]], '#1d1f22', 0.007);
    trig(ctx, 0.006, -0.032, GC.k);
    shp(ctx, '#202226', [[-0.15, 0.044], [0.2, 0.044], [0.2, 0.086], [-0.14, 0.086], [-0.15, 0.078]]);
    hline(ctx, -0.14, 0.2, 0.084, lite(0.18), 0.003);
    gr(ctx, -0.02, 0.06, 0.1, 0.02, 0.002, '#0a0a0b');
    const back = boltHandle(ctx, it, -0.08, 0.064, 0.05, 0.013);
    gr(ctx, -0.17 - back, 0.05, 0.03, 0.03, 0.006, '#2a2c30');
    tube(ctx, 0.2, 0.728, 0.06, 0.0165, '#25282c', '#7c838c');
    gr(ctx, 0.72, 0.046, 0.01, 0.028, 0.002, '#1a1b1d');
    // folded bipod
    line(ctx, 0.38, 0.03, 0.6, 0.034, '#2a2c30', 0.008);
    gr(ctx, 0.36, 0.014, 0.03, 0.03, 0.004, '#2a2c30');
    scope(ctx, -0.22, 0.36, 0.13, 0.016, { rings: [-0.08, 0.14], base: 0.086, turret: 0.03, obj: 0.026 });
    engrave(ctx, '7.62 NATO', 0.04, 0.072, 0.011);
    bore(ctx, 0.728, 0.06, 0.006);
  },
});

fireArm({
  id: 'barrett', name: 'Barrett M82', cat: 'rifles', cal: '50bmg', cycle: 0.5, action: 'semi-auto', mass: 13,
  blurb: 'Recoil-operated anti-materiel rifle with an arrowhead muzzle brake. Cuts through walls and people alike.',
  fix: [{ box: [0.42, 0.06, 0.04, 0.075] }, { box: [0.26, 0.022, 0.7, 0.07] }, { box: [0.2, 0.06, -0.62, 0.0], mat: 'plastic' }, { poly: [[-0.16, 0.02], [0.14, 0.02], [0.14, -0.16], [-0.16, -0.14]] }, { box: [0.26, 0.03, -0.02, 0.185] }],
  gun: { muzzle: [0.955, 0.07], eject: [0.06, 0.13], spread: 0.0, sound: 'sniper', shellSize: 0.034, brake: 0.5, apMul: 0.5, vol: 1.2 },
  draw(ctx, it) {
    const p = '#2b2e2c', pD = '#1e201f', pL = '#3c403d';
    const k = slideKick(it, 0.05);
    // butt
    shp(ctx, pD, [[-0.56, 0.04], [-0.78, 0.06], [-0.8, 0.07], [-0.8, -0.08], [-0.76, -0.09], [-0.56, -0.04]]);
    gr(ctx, -0.74, 0.04, 0.14, 0.04, 0.008, '#151617');                       // cheek rest
    pad(ctx, -0.826, -0.086, 0.074, 0.028);
    line(ctx, -0.66, -0.06, -0.66, -0.14, '#2a2c30', 0.012);                  // monopod
    gr(ctx, -0.674, -0.146, 0.028, 0.008, 0.002, '#2a2c30');
    // lower receiver, grip, magazine
    shp(ctx, pD, [[-0.56, -0.04], [0.16, -0.04], [0.16, 0.024], [-0.56, 0.024]]);
    shp(ctx, GC.pk, [[-0.18, -0.038], [-0.12, -0.038], [-0.13, -0.1], [-0.14, -0.16], [-0.19, -0.155], [-0.19, -0.09]]);
    for (let y = -0.06; y > -0.15; y -= 0.012) hline(ctx, -0.184, -0.134, y, dark(0.45), 0.004);
    triggerGuard(ctx, [[-0.12, -0.04], [-0.12, -0.074, -0.09, -0.08], [-0.03, -0.08], [-0.02, -0.04]], pD, 0.009);
    trig(ctx, -0.094, -0.04, GC.k);
    gr(ctx, 0.0, -0.17, 0.13, 0.132, 0.005, '#1b1c1d');
    serr(ctx, 0.012, 0.12, -0.16, -0.05, 0.02, lite(0.05), 0.004);
    gr(ctx, -0.004, -0.178, 0.138, 0.012, 0.003, pL);
    // upper receiver slab with lightening cuts (slides back with the barrel)
    ctx.save(); ctx.translate(-k, 0);
    shp(ctx, p, [[-0.38, 0.024], [0.46, 0.024], [0.47, 0.04], [0.47, 0.12], [0.44, 0.13], [-0.36, 0.13], [-0.38, 0.11]]);
    hline(ctx, -0.36, 0.44, 0.128, lite(0.18), 0.003);
    for (let i = 0; i < 4; i++) gr(ctx, 0.12 + i * 0.075, 0.05, 0.05, 0.05, 0.022, '#0e0f0f');
    gr(ctx, -0.3, 0.06, 0.12, 0.034, 0.003, pD, null);
    gr(ctx, -0.08, 0.05, 0.14, 0.05, 0.002, '#0a0a0b');                      // ejection port
    for (let x = -0.34; x < 0.45; x += 0.08) { fillCircle(ctx, x, 0.036, 0.004, pL); fillCircle(ctx, x, 0.118, 0.004, pL); }
    // carry handle
    shp(ctx, null, [[0.1, 0.13], [0.12, 0.17], [0.3, 0.17], [0.32, 0.13]], pD, 0.012);
    // fluted barrel + arrowhead brake
    tube(ctx, 0.47, 0.86, 0.07, 0.02, '#232527', '#787f87');
    for (const y of [0.062, 0.078]) hline(ctx, 0.5, 0.84, y, dark(0.55), 0.004);
    shp(ctx, pD, [[0.85, 0.04], [0.9, 0.028], [0.96, 0.05], [0.96, 0.09], [0.9, 0.112], [0.85, 0.1]]);
    gp(ctx, [0.872, 0.052, 0.92, 0.046, 0.92, 0.094, 0.872, 0.088], '#08090a', null);
    line(ctx, 0.896, 0.048, 0.896, 0.092, pL, 0.008);
    ctx.restore();
    // folded bipod
    line(ctx, 0.36, 0.02, 0.76, 0.03, '#2a2c30', 0.012); line(ctx, 0.36, 0.006, 0.76, 0.016, '#3a3f45', 0.008);
    gr(ctx, 0.74, 0.0, 0.04, 0.036, 0.008, '#151617');
    // scope on rail
    rail(ctx, -0.3, 0.26, 0.13, 0.012, pD);
    scope(ctx, -0.3, 0.26, 0.19, 0.021, { rings: [-0.16, 0.12], base: 0.14, turret: -0.02, obj: 0.032 });
    engrave(ctx, '.50 BMG', -0.24, 0.077, 0.013);
    bore(ctx, 0.96 - k, 0.07, 0.008);
  },
});

/* ============================================================ MACHINE GUNS */
/* an ammunition belt hanging from (x0, y0) along a sagging curve to (x1, y1) */
function belt(ctx, x0, y0, x1, y1, sag, n, len = 0.05, r = 0.0065) {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = lerp(x0, x1, t), y = lerp(y0, y1, t) - Math.sin(t * Math.PI) * sag;
    const t2 = Math.min(1, t + 0.02);
    const dx = lerp(x0, x1, t2) - x, dy = lerp(y0, y1, t2) - Math.sin(t2 * Math.PI) * sag - y;
    const a = Math.atan2(dy, dx) + Math.PI / 2;
    cartridge(ctx, x, y, len, r, a, GC.cu);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); gr(ctx, -len * 0.2, -r * 1.3, len * 0.18, r * 2.6, 0.001, '#3a3f45', null); ctx.restore();
  }
}
fireArm({
  id: 'mg42', name: 'MG42', cat: 'heavy', cal: '792x57', rpm: 1200, mass: 11.6,
  blurb: 'Belt-fed general-purpose machine gun with a terrifying 1,200 rounds a minute. Perforated barrel jacket, bakelite stock.',
  fix: [{ box: [0.5, 0.044, 0.34, 0.045] }, { poly: [[-0.14, 0.064], [-0.62, 0.05], [-0.62, -0.1], [-0.14, -0.004]], mat: 'plastic' }, { box: [0.04, 0.06, -0.03, -0.06], mat: 'plastic' }],
  gun: { muzzle: [0.852, 0.048], eject: [0.08, 0.0], ejectDown: true, spread: 0.022, sound: 'lmg', auto: true, shellSize: 0.022, brake: 0.55 },
  draw(ctx, it) {
    const s = '#3a3e42', sD = '#25282b', bk = '#2a1c15';
    // hanging belt
    belt(ctx, 0.05, 0.05, -0.03, -0.27, 0.05, 14, 0.085, 0.0075);
    shp(ctx, bk, [[-0.14, 0.064], [-0.6, 0.044], [-0.622, 0.05], [-0.622, -0.098], [-0.59, -0.104], [-0.4, -0.06], [-0.14, -0.004]]);
    line(ctx, -0.6, 0.046, -0.15, 0.062, lite(0.14), 0.003);
    gr(ctx, -0.634, -0.1, 0.014, 0.152, 0.004, sD);
    shp(ctx, bk, [[-0.07, 0.002], [-0.01, 0.002], [-0.022, -0.06], [-0.034, -0.122], [-0.084, -0.116], [-0.074, -0.05]]);
    for (let y = -0.02; y > -0.11; y -= 0.014) hline(ctx, -0.072 + y * 0.2, -0.026 + y * 0.2, y, 'rgba(0,0,0,0.4)', 0.004);
    triggerGuard(ctx, [[-0.012, 0.0], [-0.012, -0.034, 0.014, -0.038], [0.05, -0.034], [0.056, 0.0]], sD, 0.007);
    trig(ctx, 0.012, 0.0, GC.k);
    // receiver + feed cover
    shp(ctx, s, [[-0.15, 0.0], [0.25, 0.0], [0.25, 0.084], [-0.14, 0.084], [-0.15, 0.074]]);
    hline(ctx, -0.14, 0.25, 0.03, dark(0.35), 0.003);
    for (let x = -0.12; x < 0.24; x += 0.06) fillCircle(ctx, x, 0.016, 0.0035, '#5a6068');
    shp(ctx, sD, [[-0.06, 0.084], [0.2, 0.084], [0.2, 0.1], [0.18, 0.108], [-0.04, 0.108], [-0.06, 0.1]]);
    hline(ctx, -0.04, 0.18, 0.106, lite(0.16), 0.003);
    gr(ctx, 0.16, 0.1, 0.03, 0.014, 0.004, '#4a5056');                       // cover latch
    gr(ctx, 0.04, 0.03, 0.12, 0.034, 0.002, '#0b0c0d');                      // feed tray window
    gr(ctx, 0.14 - slideKick(it, 0.04), 0.036, 0.04, 0.012, 0.004, '#5a6068');
    gp(ctx, [0.2, 0.108, 0.24, 0.108, 0.238, 0.126, 0.2, 0.124], sD);        // rear sight
    // perforated jacket with the barrel-change slot
    shp(ctx, s, [[0.25, 0.008], [0.74, 0.008], [0.75, 0.02], [0.75, 0.088], [0.25, 0.088]]);
    ctx.save(); ctx.beginPath(); ctx.rect(0.25, 0.008, 0.5, 0.08); ctx.clip();
    for (let r = 0; r < 3; r++) for (let x = 0.27 + (r % 2) * 0.02; x < 0.74; x += 0.04) { if (r === 1 && x > 0.3 && x < 0.56) continue; gr(ctx, x, 0.018 + r * 0.024, 0.026, 0.012, 0.006, '#0b0c0d', null); }
    ctx.restore();
    gr(ctx, 0.3, 0.036, 0.26, 0.022, 0.011, '#0b0c0d');
    tube(ctx, 0.31, 0.55, 0.047, 0.008, '#3a3f45', '#9aa2ab');
    hline(ctx, 0.26, 0.74, 0.086, lite(0.18), 0.003);
    // muzzle booster, front sight
    shp(ctx, sD, [[0.75, 0.02], [0.82, 0.028], [0.85, 0.034], [0.85, 0.062], [0.82, 0.068], [0.75, 0.078]]);
    gp(ctx, [0.73, 0.088, 0.746, 0.088, 0.744, 0.126, 0.734, 0.126], sD);
    // folded bipod
    line(ctx, 0.66, 0.006, 0.42, 0.0, '#2a2c30', 0.009); line(ctx, 0.66, -0.006, 0.42, -0.012, '#3a3f45', 0.006);
    gr(ctx, 0.65, -0.004, 0.03, 0.016, 0.004, sD);
    engrave(ctx, '7.92 mm', -0.04, 0.05, 0.012);
    bore(ctx, 0.852, 0.048, 0.006);
  },
});

fireArm({
  id: 'pkm', name: 'PKM', cat: 'heavy', cal: '762x54', rpm: 650, mass: 7.5,
  blurb: 'Soviet general-purpose machine gun: skeleton stock, fluted barrel, 100-round box.',
  fix: [{ box: [0.47, 0.04, 0.33, 0.042] }, { poly: [[-0.14, 0.066], [-0.6, 0.046], [-0.6, -0.1], [-0.14, -0.008]], mat: 'plastic' }, { box: [0.08, 0.08, 0.07, -0.09] }],
  gun: { muzzle: [0.8, 0.048], eject: [0.06, 0.03], spread: 0.018, sound: 'lmg', auto: true, shellSize: 0.022, brake: 0.65 },
  draw(ctx, it) {
    const s = '#2e3236', sD = '#1f2225';
    // skeleton stock
    shpHole(ctx, '#1d1f21', [[-0.14, 0.066], [-0.58, 0.044], [-0.6, 0.05], [-0.6, -0.098], [-0.566, -0.104], [-0.14, -0.008]],
      [[-0.2, 0.044], [-0.52, 0.026], [-0.52, -0.066], [-0.22, -0.012]]);
    hline(ctx, -0.57, -0.16, 0.05, lite(0.14), 0.003);
    pad(ctx, -0.622, -0.1, 0.05, 0.022);
    // ammo box + belt
    shp(ctx, '#4a563a', [[-0.01, -0.012], [0.15, -0.012], [0.15, -0.168], [-0.01, -0.168]]);
    gr(ctx, 0.0, -0.06, 0.14, 0.006, 0.002, '#3a442d', null); gr(ctx, 0.0, -0.13, 0.14, 0.006, 0.002, '#3a442d', null);
    gr(ctx, 0.11, -0.04, 0.03, 0.02, 0.004, '#30343a');
    engrave(ctx, '100', 0.06, -0.1, 0.014, 'rgba(230,230,200,0.45)');
    belt(ctx, 0.04, -0.012, 0.1, 0.04, -0.01, 5, 0.07, 0.0065);
    // grip
    shp(ctx, sD, [[-0.07, 0.002], [-0.012, 0.002], [-0.026, -0.06], [-0.036, -0.12], [-0.084, -0.114], [-0.074, -0.05]]);
    for (let y = -0.02; y > -0.11; y -= 0.012) hline(ctx, -0.072 + y * 0.18, -0.028 + y * 0.18, y, dark(0.45), 0.004);
    triggerGuard(ctx, [[-0.012, 0.0], [-0.012, -0.03, 0.01, -0.034], [0.04, -0.03], [0.046, 0.0]], sD, 0.007);
    trig(ctx, 0.008, 0.0, GC.k);
    // stamped receiver with rivets, feed cover
    shp(ctx, s, [[-0.15, 0.0], [0.21, 0.0], [0.21, 0.08], [-0.14, 0.08], [-0.15, 0.07]]);
    for (const x of [-0.12, -0.06, 0.06, 0.18]) for (const y of [0.012, 0.064]) fillCircle(ctx, x, y, 0.0035, '#5a6068');
    shp(ctx, sD, [[-0.04, 0.08], [0.2, 0.08], [0.2, 0.094], [-0.02, 0.1], [-0.04, 0.094]]);
    hline(ctx, -0.02, 0.2, 0.098, lite(0.16), 0.003);
    gr(ctx, 0.02, 0.028, 0.1, 0.03, 0.002, '#0b0c0d');
    gr(ctx, 0.14 - slideKick(it, 0.05), 0.03, 0.036, 0.016, 0.004, '#5a6068');
    gp(ctx, [-0.13, 0.08, -0.08, 0.08, -0.08, 0.1, -0.12, 0.096], sD);       // rear sight
    // fluted barrel, gas cylinder below, carry handle, flash hider
    tube(ctx, 0.21, 0.74, 0.048, 0.0115, '#2a2e33', '#868d96');
    for (let x = 0.24; x < 0.72; x += 0.032) line(ctx, x, 0.04, x, 0.056, dark(0.35), 0.003);
    tube(ctx, 0.21, 0.56, 0.02, 0.009, '#2a2e33', '#6d747d');
    gr(ctx, 0.55, 0.008, 0.034, 0.052, 0.004, s);
    shp(ctx, null, [[0.25, 0.06], [0.27, 0.1], [0.36, 0.1], [0.38, 0.06]], '#3a2a1e', 0.012);
    gp(ctx, [0.68, 0.058, 0.694, 0.058, 0.692, 0.09, 0.682, 0.09], sD);
    tube(ctx, 0.74, 0.8, 0.048, 0.013, '#202226', '#5e646b');
    slots(ctx, 0.75, 0.79, 0.044, 0.024, 0.003, 0.04, '#0a0b0d');
    line(ctx, 0.56, -0.004, 0.36, -0.01, '#2a2c30', 0.008);                  // folded bipod
    engrave(ctx, '7.62×54R', -0.06, 0.042, 0.011);
    bore(ctx, 0.8, 0.048, 0.006);
  },
});

fireArm({
  id: 'm2', name: 'M2 Browning', cat: 'heavy', cal: '50bmg', rpm: 550, mass: 58,
  blurb: 'The "Ma Deuce": a tripod-mounted .50 calibre heavy machine gun. Spade grips, butterfly trigger.',
  fix: [{ box: [0.44, 0.1, -0.04, 0.09] }, { box: [0.46, 0.026, 0.94, 0.09] }, { poly: [[-0.56, -0.6], [0.86, -0.6], [0.16, -0.06], [0.04, -0.06]] }],
  gun: { muzzle: [1.42, 0.09], eject: [0.06, 0.0], ejectDown: true, spread: 0.012, sound: 'hmg', auto: true, shellSize: 0.032, brake: 0.4, vol: 1.1 },
  draw(ctx, it) {
    const o = '#3a3f35', oD = '#272b24', oL = '#4b5244';
    // tripod
    ctx.lineCap = 'round';
    line(ctx, 0.1, -0.14, -0.54, -0.58, '#2a2d27', 0.026);
    line(ctx, 0.1, -0.14, 0.84, -0.58, '#2a2d27', 0.026);
    line(ctx, 0.1, -0.14, -0.3, -0.56, '#22251f', 0.02);
    line(ctx, -0.36, -0.44, -0.06, -0.08, '#3a3f45', 0.012);                  // traverse & elevation bar
    ctx.lineCap = 'butt';
    for (const x of [-0.58, 0.8, -0.34]) gr(ctx, x, -0.61, 0.08, 0.02, 0.004, '#22251f');
    gr(ctx, 0.04, -0.16, 0.12, 0.08, 0.01, '#2a2d27');
    gr(ctx, 0.02, -0.08, 0.16, 0.08, 0.008, oD);                              // cradle / pintle
    // ammo can and belt
    shp(ctx, '#4a563a', [[-0.08, -0.2], [0.24, -0.2], [0.24, -0.02], [-0.08, -0.02]]);
    gr(ctx, -0.08, -0.05, 0.32, 0.03, 0.004, '#3c472f');
    gr(ctx, 0.04, -0.03, 0.08, 0.012, 0.004, '#2a2d27');
    engrave(ctx, 'CAL .50', 0.08, -0.12, 0.024, 'rgba(240,230,190,0.55)');
    belt(ctx, 0.0, -0.03, 0.1, 0.07, -0.02, 6, 0.12, 0.011);
    // spade grips and butterfly trigger
    gr(ctx, -0.42, 0.02, 0.06, 0.16, 0.006, oD);
    for (const y of [0.03, 0.15]) gr(ctx, -0.52, y - 0.002, 0.1, 0.024, 0.008, '#4a2e1c');
    gr(ctx, -0.53, 0.02, 0.03, 0.16, 0.012, '#4a2e1c');
    gp(ctx, [-0.43, 0.07, -0.47, 0.08, -0.47, 0.12, -0.43, 0.13], '#5a6068');
    // receiver: riveted box
    shp(ctx, o, [[-0.38, 0.0], [0.4, 0.0], [0.4, 0.18], [-0.36, 0.18], [-0.38, 0.17]]);
    hline(ctx, -0.36, 0.4, 0.176, lite(0.2), 0.003);
    for (let x = -0.34; x < 0.4; x += 0.06) { fillCircle(ctx, x, 0.014, 0.0045, oL); fillCircle(ctx, x, 0.166, 0.0045, oL); }
    gr(ctx, -0.3, 0.04, 0.24, 0.1, 0.004, oD, null);
    gr(ctx, 0.04, 0.06, 0.26, 0.06, 0.003, '#121410');                        // feed way
    shp(ctx, oD, [[-0.32, 0.18], [0.36, 0.18], [0.36, 0.2], [0.32, 0.21], [-0.3, 0.21], [-0.32, 0.2]]);
    gp(ctx, [-0.3, 0.21, -0.24, 0.21, -0.25, 0.25, -0.29, 0.25], oD);         // rear sight leaf
    // charging handle (right side)
    const ch = slideKick(it, 0.05);
    line(ctx, 0.1 - ch, 0.09, 0.1 - ch, 0.0, '#5a6068', 0.01);
    gr(ctx, 0.08 - ch, -0.016, 0.04, 0.02, 0.006, '#5a6068');
    engrave(ctx, 'BROWNING M2HB  CAL .50', -0.06, 0.15, 0.014);
    // barrel support with cooling holes, heavy barrel, carry handle, flash hider
    shp(ctx, oD, [[0.4, 0.04], [0.62, 0.04], [0.62, 0.14], [0.4, 0.14]]);
    for (let r = 0; r < 2; r++) holes(ctx, 0.42 + r * 0.02, 0.6, 0.065 + r * 0.05, 0.012, 0.04);
    tube(ctx, 0.62, 1.36, 0.09, 0.024, '#25282b', '#80878f');
    serr(ctx, 0.66, 0.74, 0.07, 0.11, 0.008, dark(0.4), 0.003);
    shp(ctx, null, [[0.72, 0.114], [0.74, 0.16], [0.86, 0.16], [0.88, 0.114]], '#2a2d27', 0.014);
    shp(ctx, '#1d1f1c', [[1.35, 0.062], [1.42, 0.07], [1.42, 0.11], [1.35, 0.118]]);
    gp(ctx, [0.5, 0.14, 0.52, 0.14, 0.518, 0.18, 0.504, 0.18], oD);           // front sight
    bore(ctx, 1.42, 0.09, 0.009);
  },
});

/* the minigun keeps its model but gets real numbers: 7.62x51, 3,000 rpm */
(() => {
  const d = ITEM.minigun; if (!d) return;
  const B = ballistics('762x51'), g = d.gun;
  Object.assign(g, { dmg: B.dmg, pen: B.pen, knock: B.knock, caliber: B.caliber, dismember: B.dismember, rate: 60 / 3000, recoil: 0.7 * B.p * 0.25, kick: 0.04, tracer: '255,236,190', tw: 0.014 });
  d.cat = 'heavy';
  d.statLines = [CAL['762x51'].name, `${Math.round(B.dmg)} dmg · ${Math.round(B.pen)} pen`, '3000 rpm'];
  d.stat = d.statLines.join(' · ');
  d.desc = `Six spinning barrels. Hold to spin up, then shred. ${CAL['762x51'].name}, ${CAL['762x51'].E.toLocaleString()} J. ${Math.round(B.dmg)} damage, penetration ${Math.round(B.pen)}, 3000 rounds/min.`;
})();

/* firearms get their own catalog tabs; the old 'guns' tab keeps bows, launchers and gadgets */
(() => {
  const i = CATS.findIndex((c) => c.id === 'guns');
  CATS[i].name = 'Specialty';
  CATS.splice(i, 0, { id: 'pistols', name: 'Pistols & SMGs' }, { id: 'shotguns', name: 'Shotguns' }, { id: 'rifles', name: 'Rifles' }, { id: 'heavy', name: 'Machine Guns' });
})();
