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
  '12ap':   { name: '12 ga AP buckshot', E: 3600, m: 4.6, d: 8.0, pellets: 8, ap: 2.45 },   // dense tungsten-alloy pellets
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
  g.threat = B.E * (k.ap || 1) ** 2;        // what body armour has to stop (joules, AP rounds count extra)
  if (B.dismember) g.dismember = B.dismember;
  if (k.pellets) { g.pellets = k.pellets; if (g.spread == null) g.spread = 0.065; if (!g.label) g.label = 'Buckshot wound'; }
  if (k.burn) g.burn = k.burn;
  g.rate = d.rpm ? 60 / d.rpm : d.cycle;
  g.recoil = 0.7 * B.pTotal * (g.brake || 1);
  if (g.kick == null) g.kick = g.recoil * 0.05;
  if (g.tracer === undefined && B.E > 3000) { g.tracer = '255,236,190'; g.tw = 0.012 + 0.005 * B.caliber; }
  if (g.flash == null) g.flash = clamp(0.6 + B.E / 4000, 0.7, 2.2);
  // the report is synthesized from the cartridge and the gun: energy, muzzle velocity, barrel length, suppressor, action
  g.snd = Sound.prof({ E: k.E, v: B.v, len: g.muzzle[0], sup: g.sound === 'suppressed', pellets: B.n, auto: !!g.auto, manual: !g.eject || !!g.bolt || !!g.pump });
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

(() => {
  const d = ITEM.minigun; if (!d) return;
  const B = ballistics('762x51'), g = d.gun;
  Object.assign(g, { dmg: B.dmg, pen: B.pen, knock: B.knock, caliber: B.caliber, dismember: B.dismember, threat: B.E, rate: 60 / 3000, recoil: 0.7 * B.p * 0.25, kick: 0.04, tracer: '255,236,190', tw: 0.014 });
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
