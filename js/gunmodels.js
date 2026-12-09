'use strict';
/* ============================================================
   Firearm models, traced from side-profile reference photos.
   Each model is drawn in "trace" coordinates (metres at game scale, measured off a grid laid
   over the reference) and shifted by d.T so the firing grip sits at the item origin.
   ============================================================ */

/* shift a traced definition into item space, then build it from its cartridge */
function traced(d) {
  const [ox, oy] = d.T;
  const mv = (p) => [p[0] - ox, p[1] - oy];
  d.fix = d.fix.map((f) => f.box ? Object.assign({}, f, { box: [f.box[0], f.box[1], f.box[2] - ox, f.box[3] - oy] })
    : f.poly ? Object.assign({}, f, { poly: f.poly.map(mv) }) : Object.assign({}, f, { circle: [f.circle[0], f.circle[1] - ox, f.circle[2] - oy] }));
  d.gun.muzzle = mv(d.gun.muzzle);
  if (d.gun.eject) d.gun.eject = mv(d.gun.eject);
  const draw = d.draw;
  d.draw = function (ctx, it) { ctx.save(); ctx.translate(-ox, -oy); draw.call(this, ctx, it); ctx.restore(); };
  return fireArm(d);
}
const bx = (x0, y0, x1, y1, mat) => ({ box: [(x1 - x0) / 2, (y1 - y0) / 2, (x0 + x1) / 2, (y0 + y1) / 2], mat });

/* colour helpers: shade a hex colour toward white (+) or black (-) */
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = f > 0 ? 255 : 0, k = Math.abs(f);
  r = Math.round(r + (t - r) * k); g = Math.round(g + (t - g) * k); b = Math.round(b + (t - b) * k);
  return `rgb(${r},${g},${b})`;
}
/* vertical light falloff across a part: lit from above */
function vol(ctx, y0, y1, base, k = 0.22) {
  const g = ctx.createLinearGradient(0, y1, 0, y0);
  g.addColorStop(0, shade(base, k)); g.addColorStop(0.18, shade(base, k * 0.35)); g.addColorStop(0.55, base); g.addColorStop(1, shade(base, -k * 1.4));
  return g;
}
/* a round part (barrel, tube): bright band near the top, dark underside */
function cyl(ctx, y0, y1, base, k = 0.35) {
  const g = ctx.createLinearGradient(0, y1, 0, y0);
  g.addColorStop(0, shade(base, -k * 0.6)); g.addColorStop(0.22, shade(base, k)); g.addColorStop(0.4, shade(base, k * 0.2)); g.addColorStop(0.8, shade(base, -k)); g.addColorStop(1, shade(base, -k * 1.6));
  return g;
}
const EDGE = 'rgba(255,255,255,0.13)', SEAM = 'rgba(0,0,0,0.55)';
function part(ctx, fill, segs, stroke = EDGE, lw = 0.0028) { shp(ctx, fill, segs, stroke, lw); }
function bar(ctx, x0, y0, x1, y1, base, k = 0.3, r = 0.002) { fillRR(ctx, x0, y0, x1 - x0, y1 - y0, r, cyl(ctx, y0, y1, base, k), EDGE, 0.0025); }
function box(ctx, x0, y0, x1, y1, base, k = 0.22, r = 0.002) { fillRR(ctx, x0, y0, x1 - x0, y1 - y0, r, vol(ctx, y0, y1, base, k), EDGE, 0.0025); }
function seam(ctx, pts, col = SEAM, w = 0.0018) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); }
function pin(ctx, x, y, r = 0.0028, col = '#6d737a') { fillCircle(ctx, x, y, r, col, 'rgba(0,0,0,0.6)', 0.0012); fillCircle(ctx, x - r * 0.3, y + r * 0.3, r * 0.35, 'rgba(255,255,255,0.35)'); }
function vents(ctx, x0, x1, y, w, h, step, col = '#070708') { for (let x = x0; x <= x1 + 1e-6; x += step) fillRR(ctx, x, y - h / 2, w, h, Math.min(w, h) / 2, col, 'rgba(255,255,255,0.08)', 0.0015); }
function knurl(ctx, x0, x1, y0, y1, step = 0.003) { serr(ctx, x0, x1, y0, y1, step, 'rgba(0,0,0,0.45)', 0.0012); }
function ribsY(ctx, x0, x1, y0, y1, step, col = 'rgba(0,0,0,0.4)', w = 0.0025) { for (let y = y0; y <= y1 + 1e-6; y += step) line(ctx, x0, y, x1, y, col, w); }
/* trigger blade, curving down-forward from (x, y) */
function blade(ctx, x, y, h, col = '#15161a', w = 0.0045) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + h * 0.45, y - h * 0.45, x + h * 0.15, y - h); ctx.stroke(); ctx.lineCap = 'butt';
}
/* the side of a magazine following a curve: rear and front edges as quadratic curves */
function curveMag(ctx, rT, rC, rB, fT, fC, fB, fill, ribs = 0, ribCol = 'rgba(0,0,0,0.35)') {
  const segs = [rT, fT, [fC[0], fC[1], fB[0], fB[1]], rB, [rC[0], rC[1], rT[0], rT[1]]];
  part(ctx, fill, segs);
  if (!ribs) return segs;
  ctx.save(); gpath(ctx, segs); ctx.clip();
  const q = (a, c, b, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
  for (let i = 1; i <= ribs; i++) {
    const t = i / (ribs + 1);
    line(ctx, q(rT[0], rC[0], rB[0], t), q(rT[1], rC[1], rB[1], t), q(fT[0], fC[0], fB[0], t), q(fT[1], fC[1], fB[1], t), ribCol, 0.003);
  }
  ctx.restore();
  return segs;
}
/* fine wood: lit gradient, many thin low-contrast grain lines that run along the part, a soft varnish sheen */
function wood(ctx, segs, base, ang = 0, y0 = 0, y1 = 0.3, seed = 3) {
  shp(ctx, vol(ctx, y0, y1, base, 0.16), segs, 'rgba(0,0,0,0.35)', 0.0022);
  ctx.save(); gpath(ctx, segs); ctx.clip();
  let x0 = 1e9, ya = 1e9, x1 = -1e9, yb = -1e9;
  for (const s of segs) { const x = s[s.length - 2], y = s[s.length - 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); ya = Math.min(ya, y); yb = Math.max(yb, y); }
  const cx = (x0 + x1) / 2, cy = (ya + yb) / 2, R = Math.hypot(x1 - x0, yb - ya) / 2 + 0.02;
  ctx.translate(cx, cy); ctx.rotate(ang);
  const h = (n) => { const v = Math.sin(seed * 51.3 + n * 12.9898) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0, y = -R; y < R; i++, y += 0.0026 + h(i) * 0.003) {
    const a = 0.05 + h(i + 99) * 0.13, wv = 0.002 + h(i + 7) * 0.004, f = 8 + h(i + 3) * 14;
    ctx.strokeStyle = h(i + 5) > 0.82 ? `rgba(255,220,180,${a * 0.5})` : `rgba(35,12,2,${a})`;
    ctx.lineWidth = 0.0007 + h(i + 11) * 0.0012;
    ctx.beginPath();
    for (let x = -R; x <= R; x += 0.01) { const yy = y + Math.sin(x * f + i) * wv; x === -R ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
    ctx.stroke();
  }
  ctx.restore();
}
/* random mottled speckle clipped to a shape (moulded fibreglass stocks) */
function speckle(ctx, segs, cols, n = 400, seed = 1, r0 = 0.0012, r1 = 0.004) {
  ctx.save(); gpath(ctx, segs); ctx.clip();
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const q of segs) { const x = q[q.length - 2], y = q[q.length - 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const h = (i) => { const v = Math.sin(seed * 77.1 + i * 12.9898) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath(); ctx.ellipse(x0 + h(i * 3) * (x1 - x0), y0 + h(i * 3 + 1) * (y1 - y0), r0 + h(i * 3 + 2) * (r1 - r0), (r0 + h(i * 3 + 2) * (r1 - r0)) * 0.7, h(i) * 3, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
/* points on an ellipse (for cut-outs) */
function ellPts(cx, cy, rx, ry, rot = 0, n = 18) {
  const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry; o.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]); } return o;
}
/* a shape with several holes */
function shpHoles(ctx, fill, outer, holesList, stroke = EDGE, lw = 0.0028) {
  ctx.beginPath();
  for (const segs of [outer, ...holesList]) {
    segs.forEach((s, i) => { if (s.length === 2) { if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); } else ctx.quadraticCurveTo(s[0], s[1], s[2], s[3]); });
    ctx.closePath();
  }
  ctx.fillStyle = fill; ctx.fill('evenodd');
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
const POLY = '#2a2c30', BLUED = '#22272e', PARK = '#34373b', STEEL = '#8b9198';

/* ============================================================ PISTOLS */
traced({
  id: 'glock', name: 'Glock 17', cat: 'pistols', cal: '9x19', cycle: 0.11, action: 'semi-auto', mass: 0.7,
  blurb: 'Polymer-framed striker pistol. Light, quick and forgiving.',
  T: [0.09, 0.118],
  fix: [bx(0.02, 0.118, 0.25, 0.162), { poly: [[0.02, 0.126], [0.104, 0.118], [0.076, 0.0], [0.003, 0.0]], mat: 'plastic' }],
  gun: { muzzle: [0.25, 0.147], eject: [0.15, 0.162], spread: 0.012, sound: 'pistol' },
  draw(ctx, it) {
    const k = slideKick(it, 0.03);
    // frame and grip: one polymer moulding with the trigger guard cut out
    shpHole(ctx, vol(ctx, 0, 0.137, '#2d3034', 0.18), [[0.019, 0.128], [0.03, 0.118], [0.04, 0.113], [0.036, 0.09], [0.022, 0.05], [0.006, 0.016], [0.004, 0.004], [0.076, 0.004], [0.075, 0.018], [0.095, 0.066], [0.103, 0.08], [0.11, 0.079], [0.168, 0.079], [0.168, 0.118], [0.247, 0.118], [0.247, 0.137], [0.02, 0.137]],
      [[0.12, 0.085], [0.155, 0.085], [0.159, 0.09], [0.16, 0.103], [0.157, 0.111], [0.124, 0.112], [0.118, 0.1]], EDGE, 0.0028);
    stipple(ctx, [[0.038, 0.106], [0.031, 0.072], [0.013, 0.026], [0.071, 0.026], [0.09, 0.068], [0.1, 0.088], [0.097, 0.106]], 'rgba(0,0,0,0.5)', 0.0042);
    seam(ctx, [0.004, 0.018, 0.075, 0.018]);                                           // magazine floorplate
    box(ctx, 0.017, 0.0, 0.07, 0.005, '#1e2023', 0.2, 0.0015);
    seam(ctx, [0.168, 0.118, 0.247, 0.118, 0.247, 0.123], 'rgba(255,255,255,0.08)');
    box(ctx, 0.17, 0.118, 0.244, 0.124, '#26282c', 0.15, 0.001);                         // accessory rail
    vents(ctx, 0.176, 0.236, 0.121, 0.005, 0.004, 0.012, '#0f1012');
    box(ctx, 0.078, 0.121, 0.101, 0.128, '#1b1c1f', 0.3, 0.002);                         // slide stop
    box(ctx, 0.141, 0.12, 0.149, 0.127, '#3d4148', 0.3, 0.001); knurl(ctx, 0.142, 0.148, 0.121, 0.126, 0.002); // takedown
    pin(ctx, 0.123, 0.121, 0.0022, '#4a4f56');
    box(ctx, 0.092, 0.084, 0.101, 0.098, '#1b1c1f', 0.3, 0.0015); knurl(ctx, 0.093, 0.1, 0.086, 0.096, 0.0022); // mag release
    blade(ctx, 0.114, 0.109, 0.024, '#15161a', 0.005);
    line(ctx, 0.117, 0.104, 0.119, 0.094, '#3a3d42', 0.0016);                            // trigger safety
    // slide
    ctx.save(); ctx.translate(-k, 0);
    part(ctx, vol(ctx, 0.135, 0.161, '#2b2e33', 0.28), [[0.021, 0.137], [0.021, 0.156], [0.025, 0.161], [0.243, 0.161], [0.247, 0.157], [0.247, 0.137]]);
    line(ctx, 0.026, 0.1595, 0.242, 0.1595, 'rgba(255,255,255,0.22)', 0.0016);
    for (let x = 0.034; x < 0.074; x += 0.0066) { line(ctx, x, 0.138, x, 0.157, 'rgba(0,0,0,0.7)', 0.0022); line(ctx, x + 0.0016, 0.138, x + 0.0016, 0.157, 'rgba(255,255,255,0.07)', 0.001); }
    box(ctx, 0.12, 0.152, 0.17, 0.1612, '#121315', 0.1, 0.0008);                        // ejection port
    gp(ctx, [0.031, 0.161, 0.042, 0.161, 0.041, 0.167, 0.032, 0.167], '#1d1f22', EDGE, 0.0015);
    gp(ctx, [0.235, 0.161, 0.241, 0.161, 0.24, 0.166, 0.236, 0.166], '#1d1f22', EDGE, 0.0015);
    fillCircle(ctx, 0.2375, 0.1635, 0.0011, '#e9e9e2');
    engrave(ctx, '9×19', 0.16, 0.146, 0.0075, 'rgba(255,255,255,0.22)');
    ctx.restore();
    box(ctx, 0.122, 0.153, 0.168, 0.16, '#575d64', 0.35, 0.0005);                        // barrel hood
    if (k > 0.012) cartridge(ctx, 0.145, 0.158, 0.02, 0.0034, 0.5);
    bar(ctx, 0.247, 0.139, 0.2505, 0.155, '#3d4248', 0.3, 0.0008);
    bore(ctx, 0.2505, 0.147, 0.0035);
  },
});

traced({
  id: 'magnum', name: '.44 Magnum', cat: 'pistols', cal: '44mag', cycle: 0.48, action: 'double-action', mass: 1.4,
  blurb: 'Six-shot blued revolver with a 6½-inch barrel, full ejector shroud and target grips.',
  T: [0.12, 0.1],
  fix: [bx(0.08, 0.1, 0.375, 0.185), { poly: [[0.06, 0.145], [0.12, 0.1], [0.095, 0.0], [0.01, 0.0]], mat: 'wood' }],
  gun: { muzzle: [0.373, 0.165], spread: 0.008, sound: 'revolver' },
  draw(ctx, it) {
    const b = BLUED;
    // target grip, chequered panel and medallion
    const grip = [[0.062, 0.146], [0.05, 0.1], [0.03, 0.05], [0.011, 0.002], [0.093, 0.0], [0.092, 0.04], [0.1, 0.07], [0.112, 0.088], [0.122, 0.101], [0.105, 0.12], [0.088, 0.14]];
    wood(ctx, grip, '#5e2410', 1.25, 0, 0.15, 5);
    const panel = [[0.052, 0.094], [0.04, 0.063], [0.024, 0.032], [0.07, 0.03], [0.072, 0.06], [0.079, 0.086], [0.07, 0.098]];
    shp(ctx, 'rgba(70,24,6,0.55)', panel, 'rgba(0,0,0,0.3)', 0.0015);
    checker(ctx, panel, 'rgba(20,5,0,0.55)', 0.0042);
    fillCircle(ctx, 0.07, 0.106, 0.0055, '#cfd3d6', 'rgba(0,0,0,0.5)', 0.001);
    pin(ctx, 0.046, 0.064, 0.0025, '#9aa0a6');
    // trigger guard
    ctx.strokeStyle = vol(ctx, 0.06, 0.1, b, 0.3); ctx.lineWidth = 0.0065;
    ctx.beginPath(); ctx.moveTo(0.118, 0.1); ctx.bezierCurveTo(0.115, 0.06, 0.18, 0.055, 0.186, 0.088); ctx.lineTo(0.188, 0.104); ctx.stroke();
    blade(ctx, 0.142, 0.103, 0.03, '#2b3038', 0.0065);
    // frame with the cylinder window, top strap and the forcing-cone housing
    part(ctx, vol(ctx, 0.1, 0.186, b, 0.3), [[0.06, 0.146], [0.075, 0.158], [0.09, 0.172], [0.108, 0.182], [0.212, 0.184], [0.215, 0.176], [0.215, 0.104], [0.188, 0.104], [0.18, 0.1], [0.12, 0.1], [0.105, 0.12], [0.088, 0.14]]);
    pin(ctx, 0.097, 0.15, 0.0025, '#4d5660'); pin(ctx, 0.112, 0.128, 0.0025, '#4d5660');
    seam(ctx, [0.09, 0.168, 0.105, 0.13, 0.126, 0.107], 'rgba(0,0,0,0.35)');           // side plate
    box(ctx, 0.101, 0.14, 0.12, 0.149, '#3a4450', 0.4, 0.003); knurl(ctx, 0.103, 0.118, 0.141, 0.148, 0.0022); // cylinder latch
    // cylinder: rolls one chamber per shot
    const roll = (1 - since(it, 'shot', 0.12)) * 0.0105;
    part(ctx, cyl(ctx, 0.114, 0.178, '#2a323c', 0.4), [[0.128, 0.114], [0.192, 0.114], [0.192, 0.178], [0.128, 0.178]]);
    ctx.save(); ctx.beginPath(); ctx.rect(0.128, 0.114, 0.064, 0.064); ctx.clip();
    for (let i = -1; i < 4; i++) { const y = 0.12 + i * 0.021 + roll; fillRR(ctx, 0.142, y, 0.046, 0.0075, 0.0037, cyl(ctx, y, y + 0.0075, '#14191f', 0.5)); }
    ctx.restore();
    seam(ctx, [0.192, 0.115, 0.192, 0.177], '#05070a', 0.0022);
    // barrel: rib, ejector shroud, ramp sight
    part(ctx, cyl(ctx, 0.137, 0.184, b, 0.42), [[0.214, 0.137], [0.288, 0.137], [0.3, 0.149], [0.374, 0.15], [0.374, 0.18], [0.214, 0.184]]);
    line(ctx, 0.216, 0.149, 0.29, 0.149, 'rgba(0,0,0,0.45)', 0.002);
    line(ctx, 0.216, 0.181, 0.372, 0.178, 'rgba(255,255,255,0.28)', 0.0016);
    fillCircle(ctx, 0.284, 0.143, 0.0035, '#3a434e');
    gp(ctx, [0.33, 0.181, 0.368, 0.18, 0.37, 0.194, 0.362, 0.195], '#1c2128', EDGE, 0.0015);
    gp(ctx, [0.361, 0.188, 0.368, 0.188, 0.369, 0.194, 0.363, 0.195], '#e0402c', null);
    gp(ctx, [0.112, 0.184, 0.127, 0.184, 0.127, 0.194, 0.114, 0.194], '#1c2128', EDGE, 0.0015); // adjustable rear sight
    engrave(ctx, '.44 MAGNUM', 0.31, 0.164, 0.0075, 'rgba(220,226,235,0.35)');
    // hammer spur
    part(ctx, vol(ctx, 0.15, 0.178, '#1b2027', 0.35), [[0.1, 0.152], [0.092, 0.166], [0.076, 0.172], [0.072, 0.168], [0.084, 0.158], [0.092, 0.148]]);
    knurl(ctx, 0.075, 0.088, 0.164, 0.171, 0.0022);
    bore(ctx, 0.375, 0.165, 0.0055);
  },
});

/* ============================================================ SMGs */
traced({
  id: 'uzi', name: 'Uzi', cat: 'pistols', cal: '9x19', rpm: 600, mass: 3.5,
  blurb: 'Stamped-steel open-bolt SMG with the magazine in the grip. Stock folded.',
  T: [0.24, 0.165],
  fix: [bx(0.01, 0.165, 0.56, 0.245), bx(0.005, 0.055, 0.04, 0.2), { poly: [[0.168, 0.168], [0.242, 0.168], [0.236, 0.0], [0.195, 0.0]], mat: 'plastic' }],
  gun: { muzzle: [0.56, 0.2], eject: [0.215, 0.235], spread: 0.03, sound: 'smg', auto: true },
  draw(ctx, it) {
    const k = slideKick(it, 0.02);
    const st = '#2c2f33';
    // magazine
    box(ctx, 0.196, 0.004, 0.235, 0.07, '#26292d', 0.25, 0.002);
    seam(ctx, [0.2, 0.012, 0.231, 0.012]);
    // folded stock: butt plate hanging at the rear, strut along the receiver
    part(ctx, vol(ctx, 0.055, 0.205, '#1f2124'), [[0.008, 0.2], [0.04, 0.205], [0.04, 0.07], [0.03, 0.055], [0.014, 0.056], [0.008, 0.07]]);
    line(ctx, 0.014, 0.075, 0.014, 0.19, 'rgba(255,255,255,0.08)', 0.002);
    part(ctx, vol(ctx, 0.166, 0.184, '#33373c'), [[0.036, 0.168], [0.16, 0.168], [0.165, 0.176], [0.16, 0.183], [0.036, 0.183]]);
    ctx.strokeStyle = '#2c2f33'; ctx.lineWidth = 0.007; ctx.beginPath(); ctx.moveTo(0.04, 0.138); ctx.quadraticCurveTo(0.06, 0.165, 0.12, 0.168); ctx.stroke();
    box(ctx, 0.13, 0.156, 0.15, 0.165, '#3a3e44', 0.3, 0.002);
    // grip with its ribbed panel and grip safety
    part(ctx, vol(ctx, 0.06, 0.17, '#1f2124', 0.18), [[0.168, 0.168], [0.242, 0.168], [0.242, 0.065], [0.236, 0.058], [0.182, 0.058], [0.172, 0.075], [0.17, 0.1]]);
    for (let x = 0.178; x < 0.236; x += 0.0045) line(ctx, x, 0.068, x, 0.125, 'rgba(0,0,0,0.5)', 0.0018);
    seam(ctx, [0.174, 0.13, 0.24, 0.132]);
    pin(ctx, 0.19, 0.088, 0.003, '#3a3e44');
    box(ctx, 0.163, 0.118, 0.172, 0.162, '#2f3236', 0.3, 0.002);
    // trigger guard (bent rod)
    ctx.strokeStyle = '#2b2e32'; ctx.lineWidth = 0.0045; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0.244, 0.15); ctx.lineTo(0.264, 0.126); ctx.lineTo(0.296, 0.126); ctx.quadraticCurveTo(0.302, 0.13, 0.302, 0.168); ctx.stroke(); ctx.lineJoin = 'miter';
    blade(ctx, 0.258, 0.166, 0.024, '#17181b', 0.0045);
    // trigger housing
    box(ctx, 0.162, 0.166, 0.305, 0.186, '#26292d', 0.2, 0.002);
    pin(ctx, 0.17, 0.176); pin(ctx, 0.254, 0.18); pin(ctx, 0.29, 0.18);
    // receiver with pressed ribs
    part(ctx, vol(ctx, 0.18, 0.243, st, 0.25), [[0.036, 0.184], [0.43, 0.184], [0.432, 0.236], [0.4, 0.243], [0.11, 0.243], [0.036, 0.238]]);
    for (const [x0, x1] of [[0.08, 0.175], [0.25, 0.29]]) for (const y of [0.204, 0.218]) { line(ctx, x0, y, x1, y, 'rgba(0,0,0,0.55)', 0.0025); line(ctx, x0, y + 0.002, x1, y + 0.002, 'rgba(255,255,255,0.08)', 0.0015); }
    box(ctx, 0.186, 0.204, 0.246, 0.236, '#0f1012', 0.1, 0.002);                         // ejection port
    box(ctx, 0.19 - k, 0.208, 0.24 - k, 0.232, '#5a6067', 0.3, 0.001);                   // bolt
    box(ctx, 0.04, 0.236, 0.43, 0.244, '#25272b', 0.3, 0.002);                           // top cover
    line(ctx, 0.05, 0.2425, 0.42, 0.2425, 'rgba(255,255,255,0.2)', 0.0012);
    engrave(ctx, '9 mm', 0.11, 0.226, 0.0085, 'rgba(255,255,255,0.22)');
    // rear sight drum, cocking knob, front sight ears
    fillCircle(ctx, 0.066, 0.254, 0.014, '#2a2d31', EDGE, 0.002); fillCircle(ctx, 0.066, 0.254, 0.008, '#3a3e44'); line(ctx, 0.06, 0.248, 0.072, 0.26, '#1a1b1d', 0.002);
    box(ctx, 0.042, 0.236, 0.09, 0.248, '#25272b', 0.2, 0.002);
    box(ctx, 0.325 - k * 2, 0.243, 0.346 - k * 2, 0.264, '#3a3e44', 0.3, 0.003); knurl(ctx, 0.327 - k * 2, 0.344 - k * 2, 0.245, 0.262, 0.0022);
    part(ctx, vol(ctx, 0.236, 0.265, '#25272b'), [[0.408, 0.236], [0.448, 0.236], [0.446, 0.255], [0.44, 0.264], [0.42, 0.265], [0.41, 0.255]]);
    fillCircle(ctx, 0.428, 0.252, 0.004, '#3a3e44');
    // ribbed polymer handguard
    box(ctx, 0.3, 0.168, 0.446, 0.216, '#1e2023', 0.25, 0.008);
    for (let x = 0.306; x < 0.44; x += 0.0042) line(ctx, x, 0.172, x, 0.212, 'rgba(0,0,0,0.55)', 0.0016);
    pin(ctx, 0.33, 0.181, 0.0035, '#2a2c30'); pin(ctx, 0.415, 0.181, 0.0035, '#2a2c30');
    // barrel nut and barrel
    bar(ctx, 0.446, 0.185, 0.481, 0.216, '#3a3e44', 0.35, 0.003); knurl(ctx, 0.448, 0.479, 0.187, 0.214, 0.0022);
    bar(ctx, 0.481, 0.193, 0.56, 0.207, '#30343a', 0.4, 0.001);
    bore(ctx, 0.56, 0.2, 0.0045);
  },
});

traced({
  id: 'vector', name: 'Kriss Vector', cat: 'pistols', cal: '45acp', rpm: 1200, mass: 2.7,
  blurb: 'Recoil-mitigating .45 SMG: the bolt is thrown downward, so it barely climbs.',
  T: [0.34, 0.25],
  fix: [bx(0.26, 0.2, 0.665, 0.305), bx(0.0, 0.11, 0.27, 0.3, 'plastic'), { poly: [[0.27, 0.25], [0.53, 0.2], [0.47, 0.125], [0.25, 0.145]], mat: 'plastic' }, bx(0.395, 0.005, 0.46, 0.13, 'plastic')],
  gun: { muzzle: [0.665, 0.24], eject: [0.51, 0.27], spread: 0.026, sound: 'smg', auto: true, kick: 0.012, brake: 0.45 },
  draw(ctx, it) {
    const k = slideKick(it, 0.012);
    const pc = '#a89270';   // flat dark earth furniture
    // folding stock: butt pad, skeleton arm, hinge block
    shpHole(ctx, vol(ctx, 0.11, 0.3, pc, 0.2), [[0.0, 0.245], [0.03, 0.252], [0.1, 0.252], [0.104, 0.274], [0.2, 0.281], [0.24, 0.296], [0.272, 0.302], [0.272, 0.255], [0.122, 0.255], [0.103, 0.205], [0.078, 0.122], [0.045, 0.11], [0.0, 0.11]],
      [[0.048, 0.236], [0.098, 0.236], [0.08, 0.162], [0.05, 0.156]], EDGE, 0.0028);
    box(ctx, 0.0, 0.11, 0.016, 0.25, '#151618', 0.15, 0.004);
    pin(ctx, 0.05, 0.246, 0.004, '#2a2c30'); pin(ctx, 0.05, 0.142, 0.004, '#2a2c30'); pin(ctx, 0.245, 0.272, 0.004, '#2a2c30');
    // magazine (Glock-pattern, slightly raked)
    part(ctx, vol(ctx, 0.005, 0.13, '#202225', 0.2), [[0.418, 0.13], [0.46, 0.13], [0.442, 0.015], [0.4, 0.015]]);
    box(ctx, 0.395, 0.004, 0.446, 0.016, '#18191b', 0.2, 0.002);
    // lower: pistol grip, the open trigger frame and the slanted Super V housing
    shpHole(ctx, vol(ctx, 0.125, 0.26, pc, 0.2), [[0.27, 0.255], [0.535, 0.255], [0.535, 0.205], [0.5, 0.16], [0.47, 0.125], [0.34, 0.125], [0.292, 0.142], [0.255, 0.142], [0.244, 0.162], [0.25, 0.205]],
      [[0.325, 0.248], [0.378, 0.248], [0.357, 0.21], [0.342, 0.172], [0.302, 0.158], [0.312, 0.2]], EDGE, 0.0028);
    stipple(ctx, [[0.272, 0.238], [0.31, 0.238], [0.296, 0.162], [0.26, 0.158], [0.254, 0.2]], 'rgba(60,45,25,0.45)', 0.0055);
    line(ctx, 0.48, 0.135, 0.528, 0.2, 'rgba(255,255,255,0.12)', 0.002);
    seam(ctx, [0.39, 0.24, 0.47, 0.13]); seam(ctx, [0.44, 0.24, 0.5, 0.165]);
    blade(ctx, 0.336, 0.246, 0.026, '#141517', 0.0045);
    for (const p of [[0.42, 0.15], [0.47, 0.152], [0.408, 0.212]]) pin(ctx, p[0], p[1], 0.004, '#2a2c30');
    box(ctx, 0.29, 0.232, 0.31, 0.24, '#1d1e21', 0.1, 0.002);                            // selector
    // upper receiver and top rail
    part(ctx, vol(ctx, 0.22, 0.3, '#222427', 0.25), [[0.262, 0.255], [0.262, 0.3], [0.61, 0.3], [0.615, 0.293], [0.615, 0.205], [0.57, 0.2], [0.535, 0.205], [0.535, 0.255]]);
    box(ctx, 0.262, 0.3, 0.612, 0.306, '#1d1e21', 0.2, 0.001);
    for (let x = 0.268; x < 0.605; x += 0.0105) box(ctx, x, 0.303, x + 0.006, 0.309, '#1d1e21', 0.25, 0.0008);
    box(ctx, 0.47 - k, 0.255, 0.555 - k, 0.27, '#0e0f11', 0.1, 0.002);                   // ejection port
    box(ctx, 0.52, 0.274, 0.56, 0.284, '#2f3236', 0.3, 0.002);                           // charging handle
    pin(ctx, 0.38, 0.272, 0.004, '#3c4046');
    pin(ctx, 0.55, 0.235, 0.0045, '#3c4046'); pin(ctx, 0.595, 0.235, 0.0045, '#3c4046');
    seam(ctx, [0.535, 0.205, 0.535, 0.29]);
    gp(ctx, [0.285, 0.309, 0.3, 0.309, 0.298, 0.33, 0.288, 0.33], '#1d1e21', EDGE, 0.0015);   // flip sights
    gp(ctx, [0.566, 0.309, 0.582, 0.309, 0.58, 0.335, 0.57, 0.335], '#1d1e21', EDGE, 0.0015);
    engrave(ctx, '.45 ACP', 0.43, 0.282, 0.009, 'rgba(255,255,255,0.22)');
    // barrel shroud tip and flash hider
    bar(ctx, 0.615, 0.226, 0.635, 0.254, '#2a2c30', 0.3, 0.002);
    bar(ctx, 0.635, 0.229, 0.665, 0.251, '#2e3236', 0.35, 0.002);
    vents(ctx, 0.642, 0.656, 0.24, 0.008, 0.0025, 0.014);
    bore(ctx, 0.665, 0.24, 0.006);
  },
});

traced({
  id: 'p90', name: 'P90', cat: 'pistols', cal: '57x28', rpm: 900, mass: 2.6,
  blurb: 'Bullpup PDW with a 50-round magazine lying flat along the top. Spent cases drop straight down.',
  T: [0.42, 0.1],
  fix: [bx(0.0, 0.03, 0.385, 0.168, 'plastic'), bx(0.345, 0.1, 0.6, 0.21, 'plastic'), { poly: [[0.385, 0.1], [0.51, 0.1], [0.48, 0.02], [0.4, 0.003]], mat: 'plastic' }],
  gun: { muzzle: [0.6, 0.116], eject: [0.22, 0.03], ejectDown: true, spread: 0.024, sound: 'smg', auto: true },
  draw(ctx, it) {
    const k = slideKick(it, 0.008);
    const pk = '#25272a';
    // receiver core under the magazine, with the charging handle slot
    box(ctx, 0.34, 0.098, 0.556, 0.142, '#1b1c1f', 0.2, 0.002);
    box(ctx, 0.385, 0.112, 0.5, 0.12, '#0b0c0d', 0.1, 0.001);
    box(ctx, 0.47 - k * 3, 0.108, 0.49 - k * 3, 0.125, '#2e3034', 0.35, 0.002);
    // flash hider
    bar(ctx, 0.54, 0.102, 0.6, 0.13, '#202225', 0.3, 0.003);
    vents(ctx, 0.56, 0.585, 0.116, 0.011, 0.0032, 0.016);
    // translucent magazine: smoky polymer, a double row of bullet tips showing through, ribbed floor
    const mg = [[0.2, 0.139], [0.49, 0.139], [0.495, 0.145], [0.495, 0.168], [0.2, 0.168]];
    part(ctx, vol(ctx, 0.139, 0.168, '#5a5a52', 0.25), mg, 'rgba(255,255,255,0.18)');
    ctx.save(); gpath(ctx, mg); ctx.clip();
    for (let i = 0; i < 26; i++) { const x = 0.212 + i * 0.0105; fillCircle(ctx, x, 0.1495, 0.0033, 'rgba(176,120,60,0.55)'); fillCircle(ctx, x + 0.005, 0.1575, 0.0033, 'rgba(176,120,60,0.45)'); }
    ctx.fillStyle = 'rgba(30,30,28,0.35)'; ctx.fillRect(0.2, 0.139, 0.3, 0.03);
    line(ctx, 0.2, 0.1655, 0.495, 0.1655, 'rgba(255,255,255,0.25)', 0.0016);
    ctx.restore();
    box(ctx, 0.155, 0.138, 0.205, 0.17, '#1c1d20', 0.25, 0.003);                          // magazine latch block
    knurl(ctx, 0.16, 0.2, 0.142, 0.166, 0.0035);
    // one-piece shell: butt, thumbhole grip, trigger loop and front hand-stop
    const shell = [[0.002, 0.168], [0.155, 0.168], [0.16, 0.14], [0.19, 0.138], [0.345, 0.138], [0.385, 0.1], [0.555, 0.1], [0.556, 0.046], [0.54, 0.045], [0.535, 0.08], [0.51, 0.075],
      [0.505, 0.035, 0.48, 0.02], [0.46, 0.003, 0.44, 0.003], [0.4, 0.003], [0.392, 0.02, 0.39, 0.04], [0.375, 0.04, 0.37, 0.03], [0.34, 0.002, 0.3, 0.0], [0.24, 0.008], [0.19, 0.022], [0.155, 0.03], [0.01, 0.028], [0.002, 0.04]];
    shpHoles(ctx, vol(ctx, 0.0, 0.17, pk, 0.2), shell, [ellPts(0.283, 0.071, 0.047, 0.029, -0.12), ellPts(0.432, 0.07, 0.025, 0.027, 0.1)]);
    box(ctx, 0.002, 0.03, 0.016, 0.166, '#141517', 0.15, 0.004);                          // butt plate
    seam(ctx, [0.155, 0.03, 0.155, 0.166]); seam(ctx, [0.02, 0.13, 0.15, 0.13], 'rgba(0,0,0,0.3)');
    line(ctx, 0.2, 0.026, 0.37, 0.026, 'rgba(255,255,255,0.06)', 0.002);
    line(ctx, 0.39, 0.098, 0.553, 0.098, 'rgba(255,255,255,0.12)', 0.0016);
    // rotary selector under the trigger, trigger in the front loop
    box(ctx, 0.384, 0.048, 0.416, 0.06, '#1a1b1d', 0.3, 0.004);
    blade(ctx, 0.428, 0.095, 0.03, '#121315', 0.005);
    pin(ctx, 0.37, 0.12, 0.0035, '#3a3d42'); pin(ctx, 0.11, 0.1, 0.0035, '#3a3d42');
    // sight bridge (side profile of the housing that carries the reflex sight) with its open window
    const br = [[0.34, 0.138], [0.355, 0.138], [0.378, 0.205], [0.5, 0.205], [0.5, 0.1], [0.54, 0.1], [0.542, 0.212], [0.37, 0.212]];
    shpHole(ctx, vol(ctx, 0.1, 0.215, '#202225', 0.25), br, [[0.385, 0.196], [0.495, 0.196], [0.495, 0.17], [0.375, 0.17]], EDGE, 0.0028);
    box(ctx, 0.41, 0.205, 0.52, 0.234, '#1b1c1f', 0.25, 0.004);                           // optic housing, side-on
    box(ctx, 0.415, 0.212, 0.515, 0.22, '#0e0f10', 0.1, 0.002);
    line(ctx, 0.415, 0.231, 0.515, 0.231, 'rgba(255,255,255,0.2)', 0.0015);
    pin(ctx, 0.465, 0.226, 0.003, '#3a3d42');
    engrave(ctx, '5.7×28', 0.27, 0.104, 0.0085, 'rgba(255,255,255,0.2)');
    bore(ctx, 0.6, 0.116, 0.005);
  },
});

/* ============================================================ RIFLES */
traced({
  id: 'ak47', name: 'AK-47', cat: 'rifles', cal: '762x39', rpm: 600, mass: 3.9,
  blurb: 'Milled-receiver Kalashnikov in red wood furniture with the steel banana magazine. Hits hard, climbs hard.',
  T: [0.38, 0.19],
  fix: [bx(0.33, 0.21, 1.06, 0.3), { poly: [[0.03, 0.225], [0.38, 0.262], [0.38, 0.21], [0.045, 0.095]], mat: 'wood' }, { poly: [[0.33, 0.21], [0.405, 0.21], [0.35, 0.1], [0.305, 0.11]], mat: 'wood' }, { poly: [[0.49, 0.21], [0.56, 0.21], [0.655, 0.07], [0.6, 0.0]] }],
  gun: { muzzle: [1.06, 0.253], eject: [0.56, 0.255], spread: 0.022, sound: 'ak', auto: true },
  draw(ctx, it) {
    const k = slideKick(it, 0.03);
    const W = '#7c2f14', M = '#1f2124';
    // magazine: 30-round steel banana mag, curving forward; ribbed sides
    curveMag(ctx, [0.49, 0.212], [0.485, 0.125], [0.6, 0.0], [0.562, 0.212], [0.5885, 0.116], [0.655, 0.07], vol(ctx, 0, 0.21, '#25272a', 0.22), 3, 'rgba(0,0,0,0.45)');
    ctx.save(); gpath(ctx, [[0.49, 0.212], [0.562, 0.212], [0.5885, 0.116, 0.655, 0.07], [0.6, 0.0], [0.485, 0.125, 0.49, 0.212]]); ctx.clip();
    line(ctx, 0.515, 0.2, 0.545, 0.2, 'rgba(255,255,255,0.15)', 0.002);
    ctx.restore();
    part(ctx, '#2c2f33', [[0.6, 0.0], [0.655, 0.07], [0.664, 0.064], [0.608, -0.008]]);   // floorplate lip
    // stock: wood with the steel butt plate and sling loop
    const st = [[0.03, 0.226], [0.29, 0.262], [0.33, 0.252], [0.38, 0.262], [0.38, 0.21], [0.3, 0.183], [0.23, 0.155], [0.048, 0.094]];
    wood(ctx, st, W, 0.32, 0.09, 0.26, 7);
    part(ctx, vol(ctx, 0.09, 0.23, M, 0.3), [[0.026, 0.228], [0.036, 0.229], [0.052, 0.095], [0.042, 0.091]]);
    pin(ctx, 0.2, 0.2, 0.0035, '#3a3d42');
    ctx.strokeStyle = '#2a2c30'; ctx.lineWidth = 0.004; ctx.beginPath(); ctx.ellipse(0.24, 0.17, 0.012, 0.008, 0.3, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
    // pistol grip
    wood(ctx, [[0.33, 0.212], [0.405, 0.212], [0.385, 0.16], [0.372, 0.118], [0.35, 0.1], [0.31, 0.1], [0.3, 0.125], [0.322, 0.18]], '#6e2a12', 1.2, 0.1, 0.21, 9);
    pin(ctx, 0.35, 0.155, 0.0035, '#3a3d42');
    // trigger guard and trigger
    triggerGuard(ctx, [[0.402, 0.212], [0.405, 0.182], [0.47, 0.18, 0.48, 0.212]], '#2a2d31', 0.006);
    blade(ctx, 0.428, 0.21, 0.024, '#16171a', 0.005);
    box(ctx, 0.477, 0.188, 0.492, 0.212, '#2a2d31', 0.3, 0.002);                          // magazine catch
    // milled receiver
    part(ctx, vol(ctx, 0.21, 0.272, M, 0.22), [[0.36, 0.212], [0.62, 0.212], [0.62, 0.272], [0.36, 0.272]]);
    box(ctx, 0.4, 0.222, 0.48, 0.24, '#191a1d', 0.15, 0.002);                             // lightening cut
    for (const p of [[0.4, 0.25], [0.45, 0.226], [0.47, 0.232], [0.39, 0.228], [0.6, 0.226]]) pin(ctx, p[0], p[1], 0.0028, '#3b3f45');
    box(ctx, 0.52, 0.24, 0.62, 0.256, '#0c0d0e', 0.1, 0.0015);                            // ejection port
    box(ctx, 0.54 - k, 0.243, 0.6 - k, 0.253, '#4a4f56', 0.3, 0.001);                     // bolt carrier
    box(ctx, 0.605 - k, 0.246, 0.628 - k, 0.258, '#3d4248', 0.35, 0.003);                 // charging handle
    // dust cover with its ribbed top and rounded rear
    part(ctx, cyl(ctx, 0.27, 0.302, '#26292d', 0.28), [[0.36, 0.272], [0.6, 0.272], [0.6, 0.296], [0.37, 0.302], [0.345, 0.3, 0.338, 0.288], [0.338, 0.274]]);
    for (let x = 0.395; x < 0.58; x += 0.05) line(ctx, x, 0.274, x, 0.298, 'rgba(0,0,0,0.35)', 0.002);
    // safety lever, long and stamped
    part(ctx, vol(ctx, 0.262, 0.28, '#2b2e32', 0.3), [[0.335, 0.274], [0.35, 0.28], [0.49, 0.268], [0.5, 0.262], [0.485, 0.26], [0.35, 0.268]]);
    // rear sight block
    part(ctx, vol(ctx, 0.27, 0.312, M, 0.3), [[0.59, 0.272], [0.67, 0.272], [0.67, 0.295], [0.64, 0.306], [0.6, 0.31], [0.59, 0.3]]);
    box(ctx, 0.6, 0.304, 0.66, 0.311, '#2b2e32', 0.3, 0.001);
    // lower handguard (wood) and the upper handguard over the gas tube
    wood(ctx, [[0.62, 0.222], [0.8, 0.222], [0.8, 0.274], [0.62, 0.276]], W, 0, 0.22, 0.28, 11);
    box(ctx, 0.62, 0.22, 0.632, 0.278, M, 0.3, 0.001); box(ctx, 0.795, 0.22, 0.806, 0.278, M, 0.3, 0.001);
    box(ctx, 0.67, 0.276, 0.8, 0.29, '#2a2c30', 0.3, 0.001);
    wood(ctx, [[0.672, 0.284], [0.8, 0.284], [0.8, 0.304], [0.682, 0.305]], W, 0, 0.28, 0.31, 13);
    for (let x = 0.69; x < 0.79; x += 0.024) line(ctx, x, 0.287, x + 0.003, 0.302, 'rgba(0,0,0,0.35)', 0.0018);
    // barrel, cleaning rod, gas tube and gas block
    bar(ctx, 0.8, 0.244, 1.04, 0.261, '#25282c', 0.4, 0.001);
    line(ctx, 0.806, 0.235, 1.0, 0.235, '#3a3e44', 0.003);
    bar(ctx, 0.8, 0.282, 0.905, 0.3, '#2a2d31', 0.35, 0.002);
    part(ctx, vol(ctx, 0.232, 0.306, '#25282c', 0.3), [[0.9, 0.232], [0.93, 0.232], [0.93, 0.306], [0.905, 0.306], [0.9, 0.296]]);
    // front sight post with its protective ears, muzzle nut
    part(ctx, vol(ctx, 0.24, 0.332, '#222528', 0.3), [[0.99, 0.244], [1.0, 0.31], [1.01, 0.332], [1.032, 0.332], [1.04, 0.3], [1.04, 0.244]]);
    box(ctx, 1.012, 0.3, 1.03, 0.318, '#0d0e0f', 0.1, 0.002);
    bar(ctx, 1.04, 0.245, 1.06, 0.261, '#2f3338', 0.35, 0.002);
    engrave(ctx, '7.62×39', 0.49, 0.257, 0.0085, 'rgba(255,255,255,0.18)');
    bore(ctx, 1.06, 0.253, 0.005);
  },
});

traced({
  id: 'm4a1s', name: 'M4A1-S', cat: 'rifles', cal: '556', rpm: 800, mass: 3.4,
  blurb: 'Carbine with a long screw-on suppressor: quiet, no muzzle flash, no tracer, fast and accurate.',
  T: [0.3, 0.235],
  fix: [bx(0.24, 0.235, 0.795, 0.345), bx(0.795, 0.28, 1.12, 0.332), bx(0.01, 0.15, 0.25, 0.3, 'plastic'), { poly: [[0.27, 0.235], [0.335, 0.235], [0.29, 0.105], [0.225, 0.12]], mat: 'plastic' }, { poly: [[0.405, 0.235], [0.48, 0.235], [0.505, 0.075], [0.43, 0.065]] }],
  gun: { muzzle: [1.12, 0.306], eject: [0.43, 0.31], spread: 0.012, sound: 'suppressed', auto: true, flash: 0, tracer: false },
  draw(ctx, it) {
    const k = slideKick(it, 0.022);
    const B = '#1f2124', A = '#25282c';
    // STANAG magazine: aluminium, gently curved forward
    curveMag(ctx, [0.405, 0.236], [0.4045, 0.1315], [0.43, 0.065], [0.48, 0.236], [0.4885, 0.1325], [0.505, 0.075], vol(ctx, 0.06, 0.24, '#2b2e32', 0.25), 0);
    for (const y of [0.16, 0.13]) line(ctx, 0.413, y, 0.488, y + 0.004, 'rgba(0,0,0,0.3)', 0.002);
    part(ctx, '#222428', [[0.428, 0.06], [0.508, 0.072], [0.505, 0.079], [0.43, 0.068]]);
    // collapsible stock on the buffer tube
    bar(ctx, 0.18, 0.268, 0.255, 0.296, '#26292d', 0.35, 0.002);
    part(ctx, vol(ctx, 0.148, 0.3, '#232528', 0.22), [[0.03, 0.298], [0.205, 0.298], [0.212, 0.29], [0.212, 0.266], [0.19, 0.246], [0.12, 0.228], [0.09, 0.2], [0.055, 0.155], [0.03, 0.148]]);
    line(ctx, 0.04, 0.293, 0.2, 0.293, 'rgba(255,255,255,0.14)', 0.0015);
    seam(ctx, [0.15, 0.24, 0.15, 0.296], 'rgba(0,0,0,0.35)');
    box(ctx, 0.008, 0.148, 0.032, 0.299, '#141517', 0.15, 0.004);                        // butt pad
    serr(ctx, 0.012, 0.028, 0.155, 0.292, 0.004, 'rgba(255,255,255,0.05)');
    box(ctx, 0.055, 0.22, 0.11, 0.232, '#0d0e0f', 0.1, 0.004);                            // sling slot
    box(ctx, 0.12, 0.25, 0.145, 0.262, '#1a1b1d', 0.2, 0.002);                            // adjustment lever
    // pistol grip
    part(ctx, vol(ctx, 0.1, 0.24, '#1c1d20', 0.2), [[0.27, 0.237], [0.335, 0.237], [0.312, 0.175], [0.295, 0.13], [0.29, 0.108], [0.255, 0.104], [0.228, 0.12], [0.268, 0.2]]);
    ctx.save(); gpath(ctx, [[0.27, 0.237], [0.335, 0.237], [0.312, 0.175], [0.295, 0.13], [0.29, 0.108], [0.255, 0.104], [0.228, 0.12], [0.268, 0.2]]); ctx.clip();
    for (let y = 0.125; y < 0.21; y += 0.011) line(ctx, 0.2, y, 0.34, y + 0.012, 'rgba(0,0,0,0.35)', 0.0016);
    ctx.restore();
    // trigger guard, trigger
    triggerGuard(ctx, [[0.335, 0.236], [0.337, 0.2], [0.405, 0.198], [0.405, 0.236]], '#24272b', 0.0055);
    blade(ctx, 0.36, 0.234, 0.026, '#141517', 0.005);
    // lower receiver with magazine well
    part(ctx, vol(ctx, 0.2, 0.292, A, 0.22), [[0.245, 0.292], [0.49, 0.292], [0.49, 0.24], [0.48, 0.2], [0.405, 0.2], [0.405, 0.236], [0.275, 0.236], [0.245, 0.262]]);
    seam(ctx, [0.405, 0.24, 0.48, 0.24], 'rgba(0,0,0,0.4)');
    box(ctx, 0.29, 0.255, 0.312, 0.266, '#2f3236', 0.3, 0.002);                           // selector
    box(ctx, 0.388, 0.252, 0.402, 0.266, '#2f3236', 0.3, 0.004);                          // magazine release
    pin(ctx, 0.262, 0.277, 0.0028, '#3a3d42'); pin(ctx, 0.345, 0.252, 0.0025, '#3a3d42'); pin(ctx, 0.375, 0.252, 0.0025, '#3a3d42'); pin(ctx, 0.475, 0.282, 0.0028, '#3a3d42');
    engrave(ctx, 'M4A1', 0.44, 0.268, 0.009, 'rgba(255,255,255,0.18)');
    // upper receiver: flat top rail, ejection port, forward assist, charging handle
    part(ctx, vol(ctx, 0.29, 0.336, B, 0.26), [[0.25, 0.292], [0.493, 0.292], [0.493, 0.336], [0.25, 0.336]]);
    rail(ctx, 0.255, 0.49, 0.336, 0.011, '#1b1c1f');
    box(ctx, 0.37, 0.298, 0.455, 0.318, '#0b0c0d', 0.1, 0.001);
    box(ctx, 0.38 - k, 0.302, 0.445 - k, 0.314, '#4b5057', 0.3, 0.001);                   // bolt carrier
    bar(ctx, 0.455, 0.3, 0.482, 0.318, '#2c2f33', 0.35, 0.006);                           // forward assist
    box(ctx, 0.235 - k * 0.3, 0.33, 0.262, 0.342, '#2a2d31', 0.3, 0.002);                 // charging handle
    gp(ctx, [0.262, 0.347, 0.285, 0.347, 0.284, 0.37, 0.27, 0.37], '#1d1e21', EDGE, 0.0015); // folding rear sight
    // quad-rail handguard with its vent ovals
    part(ctx, vol(ctx, 0.27, 0.345, '#1e2023', 0.22), [[0.495, 0.274], [0.715, 0.274], [0.715, 0.338], [0.495, 0.338]]);
    rail(ctx, 0.498, 0.712, 0.338, 0.01, '#1b1c1f');
    for (let x = 0.51; x < 0.7; x += 0.0105) box(ctx, x, 0.268, x + 0.006, 0.276, '#1b1c1f', 0.2, 0.0008);
    vents(ctx, 0.515, 0.69, 0.306, 0.016, 0.009, 0.029, '#08090a');
    box(ctx, 0.492, 0.272, 0.5, 0.34, '#2a2d31', 0.3, 0.002);                             // delta ring
    // barrel and A-frame front sight base
    bar(ctx, 0.715, 0.298, 0.83, 0.315, '#25282c', 0.4, 0.001);
    part(ctx, vol(ctx, 0.285, 0.398, '#222528', 0.3), [[0.725, 0.285], [0.79, 0.285], [0.79, 0.318], [0.768, 0.34], [0.762, 0.388], [0.75, 0.398], [0.744, 0.36], [0.725, 0.322]]);
    box(ctx, 0.75, 0.34, 0.758, 0.39, '#0d0e0f', 0.1, 0.001);
    pin(ctx, 0.735, 0.296, 0.0025, '#3a3d42'); pin(ctx, 0.78, 0.296, 0.0025, '#3a3d42');
    // suppressor: long, matte, with its locking collar and end cap
    const sy0 = 0.28, sy1 = 0.332;
    bar(ctx, 0.83, sy0 + 0.004, 0.86, sy1 - 0.004, '#2c2f33', 0.35, 0.004);
    knurl(ctx, 0.833, 0.857, sy0 + 0.007, sy1 - 0.007, 0.0028);
    bar(ctx, 0.86, sy0, 1.115, sy1, '#232528', 0.32, 0.008);
    for (const x of [0.9, 1.07]) line(ctx, x, sy0 + 0.002, x, sy1 - 0.002, 'rgba(0,0,0,0.45)', 0.002);
    bar(ctx, 1.105, sy0 + 0.003, 1.12, sy1 - 0.003, '#2a2c30', 0.3, 0.005);
    engrave(ctx, '5.56', 0.985, 0.306, 0.0095, 'rgba(255,255,255,0.15)');
    bore(ctx, 1.12, 0.306, 0.004);
  },
});

traced({
  id: 'aug', name: 'AUG', cat: 'rifles', cal: '556', rpm: 700, mass: 3.6,
  blurb: 'Austrian bullpup in army olive with the 1.5× optic cast into its carry handle and the folding foregrip.',
  T: [0.43, 0.19],
  fix: [bx(0.01, 0.13, 0.49, 0.256, 'plastic'), bx(0.49, 0.2, 0.95, 0.27), bx(0.34, 0.26, 0.66, 0.34), { poly: [[0.39, 0.06], [0.5, 0.06], [0.66, 0.2], [0.4, 0.2]], mat: 'plastic' }, { poly: [[0.23, 0.145], [0.32, 0.15], [0.345, 0.03], [0.26, 0.0]], mat: 'plastic' }],
  gun: { muzzle: [0.95, 0.236], eject: [0.21, 0.225], spread: 0.012, sound: 'rifle', auto: true },
  draw(ctx, it) {
    const k = slideKick(it, 0.02);
    const O = '#5b6240', O2 = '#4c5236';
    // translucent magazine
    const mg = [[0.232, 0.15], [0.322, 0.152], [0.346, 0.032], [0.262, 0.0]];
    part(ctx, vol(ctx, 0, 0.15, '#6a6e52', 0.2), mg, 'rgba(255,255,255,0.15)');
    ctx.save(); gpath(ctx, mg); ctx.clip();
    for (let i = 0; i < 9; i++) { const y = 0.03 + i * 0.013; cartridge(ctx, 0.29 - (0.15 - y) * 0.22, y, 0.05, 0.0045, 0.0, 'rgba(184,104,58,0.5)'); }
    ctx.fillStyle = 'rgba(70,74,50,0.72)'; ctx.fillRect(0.22, -0.01, 0.14, 0.17);
    for (let y = 0.02; y < 0.15; y += 0.02) line(ctx, 0.22, y, 0.36, y + 0.004, 'rgba(255,255,255,0.08)', 0.0015);
    ctx.restore();
    part(ctx, vol(ctx, -0.01, 0.03, O2, 0.25), [[0.259, 0.002], [0.347, 0.034], [0.343, 0.044], [0.257, 0.012]]);
    // folding vertical foregrip
    part(ctx, vol(ctx, 0.06, 0.21, O, 0.2), [[0.69, 0.21], [0.738, 0.21], [0.735, 0.16], [0.742, 0.07], [0.735, 0.06], [0.7, 0.06], [0.694, 0.07], [0.698, 0.16]]);
    for (let y = 0.08; y < 0.155; y += 0.01) line(ctx, 0.7, y, 0.737, y, 'rgba(0,0,0,0.25)', 0.0016);
    pin(ctx, 0.714, 0.198, 0.004, '#2a2c25');
    // barrel with the gas cylinder, flash hider
    bar(ctx, 0.7, 0.224, 0.86, 0.248, '#1f2124', 0.4, 0.001);
    part(ctx, vol(ctx, 0.2, 0.272, '#25272a', 0.3), [[0.69, 0.205], [0.74, 0.205], [0.75, 0.22], [0.79, 0.22], [0.79, 0.252], [0.74, 0.268], [0.69, 0.27]]);
    box(ctx, 0.755, 0.252, 0.775, 0.274, '#222427', 0.3, 0.002);                          // gas regulator
    bar(ctx, 0.86, 0.222, 0.95, 0.25, '#25282b', 0.35, 0.002);
    vents(ctx, 0.88, 0.925, 0.236, 0.014, 0.004, 0.022);
    // receiver group: the steel/alloy frame that runs from the stock into the barrel
    part(ctx, vol(ctx, 0.2, 0.275, O2, 0.22), [[0.47, 0.205], [0.7, 0.205], [0.7, 0.268], [0.49, 0.268]]);
    box(ctx, 0.5, 0.232, 0.66, 0.242, '#141512', 0.1, 0.002);                             // charging handle slot
    box(ctx, 0.62 - k, 0.228, 0.636 - k, 0.247, '#30331f', 0.35, 0.003);                  // charging handle
    // scope and carry handle cast as one piece: two legs, a long window, the optic tube on top
    shpHole(ctx, vol(ctx, 0.25, 0.345, O2, 0.24), [[0.39, 0.256], [0.44, 0.256], [0.47, 0.268], [0.6, 0.268], [0.64, 0.262], [0.66, 0.286], [0.66, 0.338], [0.36, 0.338], [0.36, 0.3], [0.375, 0.285]],
      [[0.48, 0.274], [0.595, 0.274], [0.61, 0.286], [0.47, 0.29]], EDGE, 0.0028);
    bar(ctx, 0.36, 0.292, 0.66, 0.338, O2, 0.28, 0.006);
    // objective bell and eyepiece, side-on
    part(ctx, cyl(ctx, 0.285, 0.346, '#2a2d24', 0.3), [[0.62, 0.29], [0.645, 0.286], [0.672, 0.284], [0.672, 0.346], [0.645, 0.344], [0.62, 0.34]]);
    part(ctx, cyl(ctx, 0.288, 0.342, '#2a2d24', 0.3), [[0.338, 0.29], [0.37, 0.292], [0.37, 0.338], [0.338, 0.342]]);
    box(ctx, 0.33, 0.29, 0.34, 0.342, '#151614', 0.2, 0.002);
    gp(ctx, [0.43, 0.338, 0.45, 0.338, 0.446, 0.352, 0.434, 0.352], O2, EDGE, 0.0015);       // emergency sights on top
    gp(ctx, [0.6, 0.338, 0.615, 0.338, 0.612, 0.35, 0.603, 0.35], O2, EDGE, 0.0015);
    line(ctx, 0.37, 0.333, 0.62, 0.333, 'rgba(255,255,255,0.2)', 0.0016);
    // polymer stock shell: butt, the grip and the full-hand trigger guard
    const sh = [[0.035, 0.256], [0.49, 0.256], [0.5, 0.236], [0.5, 0.205], [0.66, 0.205], [0.555, 0.088], [0.535, 0.058, 0.495, 0.057], [0.41, 0.057], [0.387, 0.058, 0.39, 0.085],
      [0.395, 0.125, 0.415, 0.16], [0.42, 0.18, 0.41, 0.192], [0.33, 0.192], [0.32, 0.152], [0.232, 0.15], [0.2, 0.128], [0.15, 0.104], [0.128, 0.098, 0.122, 0.078], [0.118, 0.06, 0.1, 0.06], [0.04, 0.06], [0.02, 0.062, 0.02, 0.085], [0.012, 0.24], [0.014, 0.256, 0.035, 0.256]];
    shpHole(ctx, vol(ctx, 0.05, 0.26, O, 0.2), sh, [[0.478, 0.193], [0.588, 0.195], [0.52, 0.115], [0.5, 0.088, 0.472, 0.082], [0.456, 0.1, 0.462, 0.135], [0.468, 0.18, 0.478, 0.193]], EDGE, 0.0028);
    line(ctx, 0.04, 0.25, 0.48, 0.25, 'rgba(255,255,255,0.14)', 0.0018);
    seam(ctx, [0.035, 0.07, 0.035, 0.245], 'rgba(0,0,0,0.35)');                          // butt plate
    stipple(ctx, [[0.4, 0.17], [0.44, 0.17], [0.45, 0.1], [0.448, 0.07], [0.4, 0.07], [0.397, 0.12]], 'rgba(0,0,0,0.25)', 0.0055);
    // ejection port cover, takedown and safety buttons, sling swivel
    box(ctx, 0.17, 0.188, 0.235, 0.232, '#50573a', 0.25, 0.004);
    seam(ctx, [0.175, 0.21, 0.23, 0.21], 'rgba(0,0,0,0.25)');
    box(ctx, 0.325, 0.205, 0.345, 0.225, '#3e432c', 0.3, 0.003);
    fillCircle(ctx, 0.47, 0.215, 0.005, '#3e432c', EDGE, 0.0015);
    fillCircle(ctx, 0.07, 0.205, 0.008, '#4d5338', 'rgba(0,0,0,0.4)', 0.0015);
    pin(ctx, 0.07, 0.07, 0.003, '#3a3d2c'); pin(ctx, 0.22, 0.165, 0.003, '#3a3d2c');
    blade(ctx, 0.48, 0.2, 0.026, '#1b1c18', 0.005);
    engrave(ctx, 'STEYR', 0.12, 0.17, 0.011, 'rgba(255,255,255,0.15)');
    bore(ctx, 0.95, 0.236, 0.005);
  },
});

/* ============================================================ SHOTGUNS */
traced({
  id: 'spas', name: 'SPAS-12', cat: 'shotguns', cal: '12ap', cycle: 0.28, action: 'semi-auto', mass: 4.4,
  blurb: 'Dual-mode combat shotgun, run semi-auto here and loaded with armour-piercing slugs: one hardened-steel penetrator instead of a spread of pellets, punching through soft armour, helmets and level III plates.',
  T: [0.09, 0.13],
  fix: [bx(0.09, 0.13, 0.42, 0.215), bx(0.41, 0.115, 0.97, 0.21), { poly: [[0.03, 0.2], [0.1, 0.14], [0.075, 0.0], [0.0, 0.0]], mat: 'plastic' }, { poly: [[-0.31, 0.03], [0.05, 0.17], [0.05, 0.21], [-0.31, 0.17]] }],
  gun: { muzzle: [0.97, 0.194], eject: [0.26, 0.19], sound: 'shotgun', shellCol: '#2c3a30', shellSize: 0.022, label: 'AP slug wound' },
  draw(ctx, it) {
    const k = slideKick(it, 0.025);
    const P = '#2e3135', Bk = '#1c1d20';
    // folding stock, drawn as it lies folded and swung 180° about its hinge into the extended position
    ctx.save(); ctx.translate(0.05, 0.19); ctx.rotate(Math.PI); ctx.translate(-0.05, -0.19);
    ctx.strokeStyle = vol(ctx, 0.3, 0.41, P, 0.3); ctx.lineWidth = 0.011; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.396, 0.33); ctx.bezierCurveTo(0.4, 0.42, 0.25, 0.425, 0.244, 0.36); ctx.lineTo(0.241, 0.302); ctx.stroke(); ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 0.002; ctx.stroke();
    part(ctx, vol(ctx, 0.215, 0.355, P, 0.25), [[0.365, 0.215], [0.412, 0.215], [0.41, 0.35], [0.366, 0.352]]);
    pin(ctx, 0.39, 0.33, 0.004, '#4a4f55'); pin(ctx, 0.39, 0.236, 0.003, '#4a4f55');
    shpHoles(ctx, vol(ctx, 0.18, 0.265, P, 0.25), [[0.05, 0.205], [0.21, 0.262], [0.405, 0.262], [0.405, 0.216], [0.33, 0.218], [0.2, 0.218], [0.062, 0.176]],
      [[[0.08, 0.196], [0.2, 0.242], [0.205, 0.234], [0.085, 0.188]], ellPts(0.25, 0.24, 0.011, 0.012), ellPts(0.285, 0.24, 0.011, 0.012), ellPts(0.32, 0.24, 0.011, 0.012), ellPts(0.355, 0.24, 0.011, 0.012)]);
    line(ctx, 0.21, 0.259, 0.4, 0.259, 'rgba(255,255,255,0.14)', 0.0015);
    ctx.restore();
    // pistol grip with finger slots
    part(ctx, vol(ctx, 0.0, 0.2, Bk, 0.22), [[0.03, 0.205], [0.01, 0.17], [0.002, 0.06], [0.0, 0.012], [0.012, 0.0], [0.07, 0.0], [0.077, 0.012], [0.076, 0.04], [0.098, 0.09], [0.115, 0.13], [0.105, 0.15], [0.07, 0.205]]);
    for (const y of [0.025, 0.045, 0.065, 0.085]) fillRR(ctx, 0.02, y, 0.04, 0.005, 0.0025, '#0c0d0e');
    pin(ctx, 0.04, 0.055, 0.0028, '#3a3d42');
    // hinge boss (its axis runs through the gun, so it reads as round from the side)
    fillCircle(ctx, 0.05, 0.19, 0.013, vol(ctx, 0.177, 0.203, P, 0.35), 'rgba(0,0,0,0.5)', 0.002); fillCircle(ctx, 0.05, 0.19, 0.005, '#1a1b1d');
    // trigger guard, safety lever and trigger
    triggerGuard(ctx, [[0.1, 0.145], [0.105, 0.105], [0.115, 0.098, 0.15, 0.1], [0.18, 0.112], [0.19, 0.145]], '#2b2e32', 0.0055);
    part(ctx, vol(ctx, 0.118, 0.142, '#33363a', 0.3), [[0.162, 0.145], [0.2, 0.145], [0.205, 0.132], [0.185, 0.12], [0.17, 0.128]]);
    blade(ctx, 0.135, 0.142, 0.03, '#141517', 0.005);
    // receiver
    part(ctx, vol(ctx, 0.14, 0.218, P, 0.22), [[0.07, 0.205], [0.085, 0.215], [0.33, 0.215], [0.33, 0.145], [0.1, 0.145], [0.075, 0.17]]);
    line(ctx, 0.1, 0.146, 0.33, 0.146, 'rgba(255,255,255,0.22)', 0.0018);
    box(ctx, 0.19, 0.175, 0.3, 0.2, '#0c0d0e', 0.1, 0.002);                               // ejection port
    box(ctx, 0.2 - k, 0.18, 0.29 - k, 0.196, '#4d5258', 0.3, 0.001);                      // bolt
    box(ctx, 0.28 - k * 1.2, 0.183, 0.3 - k * 1.2, 0.195, '#3a3e44', 0.35, 0.003);        // cocking handle
    pin(ctx, 0.12, 0.16, 0.003, '#4a4f55'); pin(ctx, 0.3, 0.16, 0.003, '#4a4f55'); pin(ctx, 0.26, 0.158, 0.0035, '#4a4f55');
    engrave(ctx, 'SPAS-12', 0.14, 0.2, 0.009, 'rgba(255,255,255,0.18)');
    // ventilated barrel shroud (heat shield) running from the receiver to the muzzle end of the forend
    shpHoles(ctx, vol(ctx, 0.125, 0.218, '#2a2d31', 0.25), [[0.32, 0.13], [0.42, 0.13], [0.42, 0.195], [0.71, 0.195], [0.73, 0.2], [0.735, 0.208], [0.72, 0.216], [0.32, 0.216]],
      [[[0.335, 0.198], [0.36, 0.198], [0.36, 0.205], [0.335, 0.205]], [[0.37, 0.198], [0.41, 0.198], [0.41, 0.205], [0.37, 0.205]],
       [[0.34, 0.158], [0.405, 0.158], [0.405, 0.166], [0.34, 0.166]], [[0.34, 0.14], [0.405, 0.14], [0.405, 0.148], [0.34, 0.148]]]);
    vents(ctx, 0.43, 0.7, 0.205, 0.035, 0.0055, 0.046);
    // barrel, magazine tube and its knurled cap, front sight
    bar(ctx, 0.72, 0.187, 0.965, 0.201, '#2a2d31', 0.4, 0.001);
    bar(ctx, 0.935, 0.185, 0.97, 0.203, '#33373c', 0.35, 0.002);
    bar(ctx, 0.73, 0.151, 0.96, 0.179, '#25282b', 0.35, 0.003);
    bar(ctx, 0.745, 0.145, 0.79, 0.185, '#2f3237', 0.35, 0.004); knurl(ctx, 0.748, 0.787, 0.148, 0.182, 0.003);
    part(ctx, vol(ctx, 0.2, 0.232, '#1f2124', 0.3), [[0.882, 0.201], [0.902, 0.201], [0.902, 0.226], [0.89, 0.232], [0.884, 0.226]]);
    // ribbed polymer forend
    part(ctx, vol(ctx, 0.11, 0.197, Bk, 0.22), [[0.415, 0.197], [0.72, 0.197], [0.732, 0.19], [0.732, 0.14], [0.72, 0.118], [0.6, 0.112], [0.47, 0.118], [0.43, 0.125], [0.416, 0.135]]);
    for (let x = 0.43; x < 0.6; x += 0.013) line(ctx, x, 0.125, x, 0.19, 'rgba(0,0,0,0.55)', 0.003);
    line(ctx, 0.42, 0.193, 0.72, 0.193, 'rgba(255,255,255,0.12)', 0.0018);
    fillRR(ctx, 0.66, 0.135, 0.012, 0.007, 0.003, '#0b0c0d');
    bore(ctx, 0.97, 0.194, 0.0085);
  },
});

traced({
  id: 'mossberg', name: 'Mossberg 590', cat: 'shotguns', cal: '12buck', cycle: 0.8, action: 'pump-action', mass: 3.4,
  blurb: 'Pump-action riot gun: black synthetic stock, ribbed forend, heat shield over the barrel.',
  T: [0.31, 0.12],
  fix: [bx(0.34, 0.12, 1.155, 0.2), { poly: [[0.0, 0.005], [0.005, 0.135], [0.26, 0.152], [0.36, 0.18], [0.36, 0.13], [0.3, 0.075], [0.02, 0.0]], mat: 'plastic' }],
  gun: { muzzle: [1.15, 0.181], eject: [0.47, 0.18], sound: 'shotgun', pump: true, shellCol: '#b0302a', shellSize: 0.022 },
  draw(ctx, it) {
    const pm = cycleOff(it, 0.075, 0.35);
    const Bk = '#1d1e21', Bl = '#24282d';
    // synthetic stock with its recoil pad
    part(ctx, vol(ctx, 0.0, 0.18, Bk, 0.2), [[0.012, 0.004], [0.01, 0.135], [0.26, 0.152], [0.285, 0.148], [0.31, 0.16, 0.345, 0.183], [0.365, 0.185], [0.365, 0.128], [0.33, 0.12], [0.305, 0.1], [0.298, 0.08, 0.275, 0.068], [0.255, 0.068], [0.03, 0.0]]);
    line(ctx, 0.02, 0.131, 0.25, 0.148, 'rgba(255,255,255,0.12)', 0.0018);
    pad(ctx, -0.005, 0.0, 0.138, 0.02);
    fillCircle(ctx, 0.09, 0.022, 0.005, '#2c2e32', 'rgba(0,0,0,0.5)', 0.0015);           // sling stud
    stipple(ctx, [[0.25, 0.14], [0.3, 0.155], [0.33, 0.16], [0.335, 0.13], [0.3, 0.11], [0.285, 0.085], [0.26, 0.08], [0.24, 0.1]], 'rgba(0,0,0,0.35)', 0.0055);
    // trigger group
    triggerGuard(ctx, [[0.378, 0.13], [0.382, 0.105], [0.395, 0.1, 0.42, 0.102], [0.44, 0.11], [0.445, 0.128]], '#25282c', 0.0055);
    blade(ctx, 0.402, 0.128, 0.024, '#121315', 0.005);
    // receiver: rounded rear, loading port underneath, ejection port on the right
    part(ctx, vol(ctx, 0.12, 0.195, Bl, 0.25), [[0.345, 0.17], [0.36, 0.19, 0.39, 0.193], [0.57, 0.193], [0.57, 0.125], [0.37, 0.125], [0.345, 0.135]]);
    line(ctx, 0.39, 0.19, 0.565, 0.19, 'rgba(255,255,255,0.2)', 0.0016);
    box(ctx, 0.43, 0.158, 0.52, 0.18, '#0b0c0d', 0.1, 0.002);
    box(ctx, 0.44 + pm * 0.6, 0.162, 0.51 + pm * 0.6, 0.176, '#4a4f56', 0.3, 0.001);
    box(ctx, 0.455, 0.125, 0.55, 0.136, '#121315', 0.15, 0.001);
    box(ctx, 0.383, 0.19, 0.4, 0.199, '#2b2e33', 0.35, 0.003);                            // tang safety
    pin(ctx, 0.385, 0.14, 0.003, '#40454c'); pin(ctx, 0.43, 0.14, 0.003, '#40454c');
    engrave(ctx, 'MOSSBERG', 0.5, 0.144, 0.008, 'rgba(255,255,255,0.17)');
    // barrel, magazine tube and its cap, bayonet lug and front sight
    bar(ctx, 0.565, 0.167, 1.15, 0.195, Bl, 0.4, 0.001);
    bar(ctx, 0.565, 0.131, 1.12, 0.16, '#202327', 0.35, 0.002);
    bar(ctx, 1.115, 0.129, 1.155, 0.162, '#2a2e33', 0.35, 0.004);
    part(ctx, vol(ctx, 0.115, 0.2, '#26292d', 0.3), [[0.97, 0.125], [0.99, 0.125], [0.995, 0.2], [0.965, 0.2]]);
    gp(ctx, [1.12, 0.195, 1.135, 0.195, 1.133, 0.207, 1.124, 0.207], '#1d1f22', EDGE, 0.0015);
    // perforated heat shield
    part(ctx, vol(ctx, 0.17, 0.205, '#202225', 0.3), [[0.565, 0.176], [0.955, 0.176], [0.96, 0.188], [0.955, 0.203], [0.57, 0.203]]);
    holes(ctx, 0.59, 0.94, 0.192, 0.0035, 0.0175, '#07080a');
    // action bars and ribbed pump, sliding back on each cycle
    ctx.save(); ctx.translate(-pm, 0);
    box(ctx, 0.56, 0.148, 0.69, 0.158, '#3a3e44', 0.35, 0.001);
    part(ctx, vol(ctx, 0.118, 0.168, Bk, 0.22), [[0.68, 0.162], [0.9, 0.162], [0.912, 0.15], [0.912, 0.132], [0.9, 0.12], [0.68, 0.12], [0.672, 0.132], [0.672, 0.15]]);
    for (let x = 0.69; x < 0.895; x += 0.0115) line(ctx, x, 0.122, x, 0.16, 'rgba(0,0,0,0.6)', 0.0035);
    line(ctx, 0.68, 0.16, 0.9, 0.16, 'rgba(255,255,255,0.12)', 0.0016);
    ctx.restore();
    bore(ctx, 1.15, 0.181, 0.009);
  },
});

traced({
  id: 'saiga', name: 'Saiga-12 Dragon\'s Breath', cat: 'shotguns', cal: '12db', cycle: 0.3, action: 'semi-auto', mass: 3.6,
  blurb: 'AK-pattern semi-auto shotgun fed from a box of magnesium incendiary shells. Short range, sets everything alight.',
  T: [0.4, 0.255],
  fix: [bx(0.33, 0.255, 1.25, 0.35), { poly: [[0.0, 0.17], [0.42, 0.3], [0.42, 0.33], [0.0, 0.33]], mat: 'plastic' }, { poly: [[0.36, 0.27], [0.43, 0.27], [0.4, 0.12], [0.33, 0.13]], mat: 'plastic' }, { poly: [[0.54, 0.25], [0.65, 0.25], [0.705, 0.09], [0.6, 0.07]], mat: 'plastic' }],
  gun: { muzzle: [1.25, 0.3], eject: [0.6, 0.31], spread: 0.1, sound: 'shotgun', shellCol: '#c4581c', shellSize: 0.022, range: 14,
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
    const k = slideKick(it, 0.04);
    const Bk = '#1c1d20', M = '#222427';
    // Dragon's Breath magazine: black polymer box with an orange band, flame mark and a witness window showing the hulls
    const mg = [[0.54, 0.252], [0.65, 0.252], [0.706, 0.092], [0.6, 0.07]];
    part(ctx, vol(ctx, 0.07, 0.25, '#202124', 0.2), mg);
    ctx.save(); gpath(ctx, mg); ctx.clip();
    ctx.save(); ctx.translate(0.6, 0.07); ctx.rotate(Math.atan2(0.06, 0.18));
    // (in the magazine's own frame: x across, y up along it)
    fillRR(ctx, 0.0, 0.11, 0.1, 0.03, 0.0, '#d2561a');
    line(ctx, 0.0, 0.113, 0.1, 0.113, 'rgba(0,0,0,0.3)', 0.0015); line(ctx, 0.0, 0.137, 0.1, 0.137, 'rgba(255,255,255,0.25)', 0.0015);
    engrave(ctx, 'DRAGON\'S BREATH', 0.05, 0.125, 0.0068, 'rgba(25,10,0,0.85)');
    fillRR(ctx, 0.015, 0.02, 0.018, 0.08, 0.006, '#0b0b0c');                              // witness window
    for (let i = 0; i < 4; i++) { const y = 0.025 + i * 0.019; fillRR(ctx, 0.017, y, 0.014, 0.015, 0.002, '#c4581c'); line(ctx, 0.017, y + 0.0015, 0.031, y + 0.0015, '#c9a14a', 0.003); }
    ctx.fillStyle = '#e8762a'; ctx.beginPath();                                          // flame mark
    ctx.moveTo(0.065, 0.03); ctx.quadraticCurveTo(0.048, 0.05, 0.062, 0.08); ctx.quadraticCurveTo(0.064, 0.064, 0.072, 0.058);
    ctx.quadraticCurveTo(0.078, 0.07, 0.074, 0.088); ctx.quadraticCurveTo(0.09, 0.06, 0.065, 0.03); ctx.fill();
    ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.moveTo(0.067, 0.036); ctx.quadraticCurveTo(0.058, 0.05, 0.066, 0.062); ctx.quadraticCurveTo(0.072, 0.05, 0.067, 0.036); ctx.fill();
    ctx.restore();
    ctx.restore();
    part(ctx, '#2a2b2e', [[0.598, 0.068], [0.708, 0.09], [0.706, 0.1], [0.596, 0.078]]);
    // skeleton stock, folded out: butt plate, top tube with cheek riser, diagonal strut
    part(ctx, vol(ctx, 0.17, 0.335, Bk, 0.2), [[0.006, 0.17], [0.05, 0.17], [0.06, 0.185], [0.06, 0.325], [0.04, 0.334], [0.008, 0.332], [0.0, 0.32], [0.0, 0.18]]);
    box(ctx, 0.03, 0.22, 0.06, 0.26, '#141517', 0.2, 0.003);
    bar(ctx, 0.055, 0.298, 0.42, 0.322, '#26282b', 0.35, 0.004);
    box(ctx, 0.13, 0.318, 0.27, 0.35, '#1f2023', 0.25, 0.006);
    ctx.strokeStyle = vol(ctx, 0.19, 0.31, '#232528', 0.3); ctx.lineWidth = 0.02; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.05, 0.198); ctx.lineTo(0.3, 0.268); ctx.lineTo(0.38, 0.29); ctx.stroke(); ctx.lineCap = 'butt';
    box(ctx, 0.3, 0.27, 0.36, 0.33, '#1f2023', 0.25, 0.004);                              // hinge block
    pin(ctx, 0.33, 0.3, 0.005, '#3a3d42');
    // pistol grip, finger-grooved
    part(ctx, vol(ctx, 0.12, 0.27, Bk, 0.22), [[0.362, 0.27], [0.43, 0.27], [0.41, 0.22], [0.396, 0.18], [0.402, 0.15], [0.4, 0.125], [0.33, 0.13], [0.335, 0.16], [0.342, 0.205]]);
    for (const y of [0.15, 0.17, 0.19]) line(ctx, 0.343, y, 0.396, y + 0.004, 'rgba(0,0,0,0.4)', 0.0018);
    // trigger guard, trigger, magazine catch
    triggerGuard(ctx, [[0.43, 0.265], [0.432, 0.236], [0.49, 0.232], [0.505, 0.265]], '#2a2d31', 0.0055);
    blade(ctx, 0.455, 0.262, 0.026, '#141517', 0.005);
    box(ctx, 0.522, 0.228, 0.54, 0.262, '#2a2d31', 0.3, 0.002);
    // stamped receiver, dust cover, safety lever, ejection port
    part(ctx, vol(ctx, 0.255, 0.35, M, 0.22), [[0.34, 0.27], [0.355, 0.262], [0.668, 0.262], [0.668, 0.33], [0.36, 0.33], [0.338, 0.31]]);
    for (const p of [[0.39, 0.29], [0.42, 0.278], [0.45, 0.282], [0.48, 0.28], [0.64, 0.28]]) pin(ctx, p[0], p[1], 0.003, '#3b3f45');
    box(ctx, 0.55, 0.296, 0.665, 0.318, '#0b0c0d', 0.1, 0.002);
    box(ctx, 0.57 - k, 0.3, 0.65 - k, 0.314, '#4a4f56', 0.3, 0.001);
    box(ctx, 0.652 - k, 0.302, 0.676 - k, 0.318, '#3d4248', 0.35, 0.003);
    part(ctx, cyl(ctx, 0.33, 0.352, '#26292d', 0.28), [[0.36, 0.33], [0.64, 0.33], [0.64, 0.348], [0.37, 0.352], [0.355, 0.342]]);
    for (let x = 0.4; x < 0.63; x += 0.055) line(ctx, x, 0.332, x, 0.35, 'rgba(0,0,0,0.35)', 0.002);
    part(ctx, vol(ctx, 0.31, 0.33, '#2b2e32', 0.3), [[0.36, 0.326], [0.375, 0.333], [0.53, 0.318], [0.54, 0.312], [0.525, 0.31], [0.375, 0.322]]);
    part(ctx, vol(ctx, 0.33, 0.37, M, 0.3), [[0.64, 0.33], [0.72, 0.33], [0.72, 0.35], [0.69, 0.364], [0.65, 0.366], [0.64, 0.356]]);
    engrave(ctx, '12 GA', 0.47, 0.295, 0.009, 'rgba(255,255,255,0.2)');
    // black polymer handguards with the retaining ring
    part(ctx, vol(ctx, 0.262, 0.35, Bk, 0.22), [[0.67, 0.265], [0.955, 0.265], [0.97, 0.28], [0.97, 0.335], [0.955, 0.348], [0.67, 0.346]]);
    seam(ctx, [0.68, 0.318, 0.96, 0.318], 'rgba(0,0,0,0.5)');
    for (const x of [0.73, 0.8, 0.87]) fillRR(ctx, x, 0.327, 0.045, 0.008, 0.004, '#0b0c0d');
    for (const x of [0.72, 0.8, 0.88]) fillRR(ctx, x, 0.285, 0.05, 0.009, 0.0045, '#0b0c0d');
    box(ctx, 0.665, 0.262, 0.682, 0.35, M, 0.3, 0.001);
    ctx.strokeStyle = '#2a2d31'; ctx.lineWidth = 0.003; ctx.beginPath(); ctx.ellipse(0.9, 0.258, 0.008, 0.006, 0, Math.PI, TAU); ctx.stroke();
    // gas block, barrel, front sight with ears, muzzle brake
    part(ctx, vol(ctx, 0.28, 0.345, M, 0.3), [[0.965, 0.285], [1.0, 0.285], [1.0, 0.34], [0.97, 0.344]]);
    bar(ctx, 1.0, 0.29, 1.13, 0.31, '#25282c', 0.4, 0.001);
    part(ctx, vol(ctx, 0.29, 0.38, '#222528', 0.3), [[1.13, 0.288], [1.18, 0.288], [1.18, 0.32], [1.17, 0.345], [1.168, 0.378], [1.15, 0.382], [1.145, 0.34], [1.13, 0.32]]);
    box(ctx, 1.152, 0.33, 1.163, 0.37, '#0b0c0d', 0.1, 0.001);
    bar(ctx, 1.18, 0.284, 1.25, 0.316, '#2b2e33', 0.35, 0.003);
    vents(ctx, 1.19, 1.235, 0.3, 0.012, 0.004, 0.02);
    bore(ctx, 1.25, 0.3, 0.009);
  },
});

/* rifle scope seen side-on: eyepiece bell, main tube, elevation turret on top, objective bell. No lenses show from the side. */
function sideScope(ctx, x0, x1, yc, r, o = {}) {
  const col = o.col || '#1c1e21', eye = o.eye || 0.06, obj = o.obj || 0.1, er = o.er || r * 1.6, orr = o.or || r * 2.0, tx = o.tx != null ? o.tx : (x0 + x1) / 2;
  // main tube
  bar(ctx, x0 + eye * 0.8, yc - r, x1 - obj * 0.8, yc + r, col, 0.4, r * 0.4);
  // eyepiece: a short cone and the rubber eye-cup
  part(ctx, cyl(ctx, yc - er, yc + er, col, 0.4), [[x0, yc - er], [x0 + eye * 0.45, yc - er], [x0 + eye, yc - r], [x0 + eye, yc + r], [x0 + eye * 0.45, yc + er], [x0, yc + er]]);
  box(ctx, x0 - 0.008, yc - er * 0.95, x0 + 0.004, yc + er * 0.95, '#0f1011', 0.15, 0.003);
  for (const x of [x0 + eye * 0.2, x0 + eye * 0.35]) line(ctx, x, yc - er + 0.002, x, yc + er - 0.002, 'rgba(0,0,0,0.5)', 0.0018);
  // objective bell
  part(ctx, cyl(ctx, yc - orr, yc + orr, col, 0.4), [[x1 - obj, yc - r], [x1 - obj * 0.45, yc - orr], [x1, yc - orr], [x1, yc + orr], [x1 - obj * 0.45, yc + orr], [x1 - obj, yc + r]]);
  box(ctx, x1 - 0.006, yc - orr, x1 + 0.002, yc + orr, shade(col, -0.3), 0.2, 0.002);
  // turret block, elevation turret and its knurled cap
  box(ctx, tx - 0.028, yc - r * 1.25, tx + 0.028, yc + r * 1.25, col, 0.3, 0.004);
  bar(ctx, tx - 0.016, yc + r * 1.2, tx + 0.016, yc + r * 1.2 + 0.03, shade(col, 0.05), 0.35, 0.003);
  knurl(ctx, tx - 0.015, tx + 0.015, yc + r * 1.2 + 0.012, yc + r * 1.2 + 0.028, 0.003);
  line(ctx, x0 + eye, yc + r * 0.55, x1 - obj, yc + r * 0.55, 'rgba(255,255,255,0.2)', 0.0018);
}
/* bolt handle: a stem from the bolt and the round knob on its end (the knob reads round from any side) */
function boltKnob(ctx, x0, y0, x1, y1, kr, col = '#2b2e33') {
  ctx.strokeStyle = vol(ctx, y1, y0, col, 0.3); ctx.lineWidth = kr * 0.7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.lineCap = 'butt';
  const g = ctx.createRadialGradient(x1 - kr * 0.35, y1 + kr * 0.35, kr * 0.1, x1, y1, kr);
  g.addColorStop(0, shade(col, 0.45)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.5));
  fillCircle(ctx, x1, y1, kr, g, 'rgba(0,0,0,0.5)', 0.0015);
}

traced({
  id: 'awp', name: 'AWP', cat: 'rifles', cal: '338lm', cycle: 1.45, action: 'bolt-action', mass: 6.5,
  blurb: 'Arctic-warfare sniper rifle in its classic green thumbhole stock. One shot, through several people.',
  T: [0.37, 0.09],
  fix: [bx(0.38, 0.12, 1.4, 0.2), bx(0.34, 0.2, 0.76, 0.275), { poly: [[0.0, 0.02], [0.0, 0.19], [0.38, 0.19], [0.36, 0.0], [0.28, 0.0], [0.12, 0.02]], mat: 'plastic' }],
  gun: { muzzle: [1.4, 0.188], eject: [0.5, 0.195], spread: 0.002, sound: 'awp', bolt: true, apMul: 0.6, shellSize: 0.028 },
  draw(ctx, it) {
    const bo = cycleOff(it, 0.05, 0.4);
    const G1 = '#4a5a36', Bk = '#1d1f21';
    // barrel and muzzle brake
    bar(ctx, 0.62, 0.18, 1.335, 0.197, '#24272a', 0.4, 0.001);
    bar(ctx, 1.33, 0.174, 1.4, 0.202, '#26292d', 0.35, 0.003);
    vents(ctx, 1.345, 1.385, 0.188, 0.012, 0.004, 0.02);
    // magazine
    box(ctx, 0.48, 0.075, 0.525, 0.125, '#1a1b1d', 0.25, 0.003);
    // folded bipod under the forend
    box(ctx, 0.73, 0.1, 0.95, 0.118, '#1b1c1e', 0.3, 0.003);
    box(ctx, 0.72, 0.115, 0.76, 0.14, '#202124', 0.3, 0.003);
    pin(ctx, 0.74, 0.127, 0.004, '#3a3d42');
    // green stock: butt, cheek piece, thumbhole grip, trigger guard loop, long forend
    const st = [[0.03, 0.19], [0.1, 0.192], [0.2, 0.176], [0.3, 0.17], [0.36, 0.176], [0.39, 0.182], [0.63, 0.182], [0.95, 0.186], [0.962, 0.175], [0.96, 0.14], [0.95, 0.128], [0.6, 0.124], [0.53, 0.125], [0.47, 0.12],
      [0.468, 0.098, 0.445, 0.085], [0.41, 0.083], [0.39, 0.088], [0.372, 0.045], [0.362, 0.01], [0.35, 0.0], [0.29, 0.0], [0.275, 0.015], [0.255, 0.05], [0.24, 0.062], [0.15, 0.064], [0.13, 0.04], [0.12, 0.02], [0.03, 0.02]];
    shpHoles(ctx, vol(ctx, 0.0, 0.2, G1, 0.2), st, [ellPts(0.33, 0.105, 0.036, 0.026, -0.2), ellPts(0.43, 0.113, 0.025, 0.02, 0)]);
    line(ctx, 0.04, 0.186, 0.36, 0.172, 'rgba(255,255,255,0.12)', 0.0018);
    line(ctx, 0.63, 0.181, 0.94, 0.184, 'rgba(255,255,255,0.14)', 0.0018);
    for (let x = 0.66; x < 0.93; x += 0.045) fillRR(ctx, x, 0.137, 0.03, 0.007, 0.0035, shade(G1, -0.35));
    stipple(ctx, [[0.26, 0.06], [0.35, 0.07], [0.372, 0.045], [0.36, 0.01], [0.29, 0.005], [0.27, 0.03]], 'rgba(0,0,0,0.22)', 0.006);
    // butt: black recoil pad, spacers, adjustable cheek piece
    box(ctx, 0.0, 0.018, 0.03, 0.194, '#141517', 0.15, 0.005);
    for (const x of [0.04, 0.05]) line(ctx, x, 0.025, x, 0.185, 'rgba(0,0,0,0.45)', 0.002);
    seam(ctx, [0.07, 0.175, 0.2, 0.162], 'rgba(0,0,0,0.3)');
    fillCircle(ctx, 0.09, 0.05, 0.006, '#2a2d24', 'rgba(0,0,0,0.5)', 0.0015);             // sling stud
    // aluminium chassis/receiver (black)
    part(ctx, vol(ctx, 0.17, 0.208, Bk, 0.25), [[0.385, 0.172], [0.63, 0.172], [0.635, 0.182], [0.63, 0.207], [0.39, 0.207], [0.385, 0.19]]);
    box(ctx, 0.47, 0.18, 0.56, 0.198, '#0b0c0d', 0.1, 0.002);                             // ejection port
    box(ctx, 0.475 - bo, 0.183, 0.555 - bo, 0.195, '#4c5157', 0.3, 0.001);                // bolt
    rail(ctx, 0.4, 0.66, 0.207, 0.009, '#1b1c1e');
    // trigger
    blade(ctx, 0.425, 0.13, 0.024, '#121315', 0.005);
    // bolt handle, down and back
    boltKnob(ctx, 0.43 - bo, 0.19, 0.405 - bo, 0.155, 0.013);
    // scope rings and scope
    for (const x of [0.44, 0.6]) part(ctx, vol(ctx, 0.21, 0.25, Bk, 0.3), [[x - 0.016, 0.212], [x + 0.016, 0.212], [x + 0.014, 0.252], [x - 0.014, 0.252]]);
    sideScope(ctx, 0.35, 0.75, 0.243, 0.0115, { col: '#1b1d1f', eye: 0.065, obj: 0.13, er: 0.02, or: 0.026, tx: 0.535 });
    engrave(ctx, '.338 LAPUA', 0.53, 0.172, 0.0085, 'rgba(255,255,255,0.18)');
    bore(ctx, 1.4, 0.188, 0.006);
  },
});

/* ============================================================ MACHINE GUNS */
/* a run of linked cartridges along a curve: brass, copper tips, dark steel links */
function beltRun(ctx, pts, step = 0.014, len = 0.05, r = 0.0055, tip = GC.cu) {
  // pts: quadratic [x0,y0, cx,cy, x1,y1]; cartridges stand across the curve, pointing forward (+x)
  const [x0, y0, cx, cy, x1, y1] = pts;
  const L = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
  for (let s = 0; s <= L; s += step) {
    const t = s / L, x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    fillRR(ctx, x - len * 0.5, y - r * 0.9, len * 0.18, r * 1.8, 0.001, '#3c3f43', 'rgba(0,0,0,0.5)', 0.001);
    cartridge(ctx, x, y, len, r, 0, tip);
  }
}

traced({
  id: 'pkm', name: 'PKM', cat: 'heavy', cal: '762x54', rpm: 650, mass: 7.5,
  blurb: 'Belt-fed general-purpose machine gun: laminate skeleton stock, 100-round box hung on the right side.',
  T: [0.35, 0.12],
  fix: [bx(0.28, 0.12, 1.43, 0.25), { poly: [[0.0, 0.18], [0.28, 0.2], [0.285, 0.13], [0.05, 0.05], [0.015, 0.07]], mat: 'wood' }, bx(0.43, -0.05, 0.6, 0.12), bx(0.32, 0.04, 0.37, 0.12, 'plastic')],
  gun: { muzzle: [1.43, 0.203], eject: [0.5, 0.15], ejectDown: true, spread: 0.02, sound: 'lmg', auto: true, brake: 0.65 },
  draw(ctx, it) {
    const k = slideKick(it, 0.02);
    const M = '#1f2124', W = '#7a2c12';
    // 100-round box under the right side and the belt climbing into the feed
    part(ctx, vol(ctx, -0.05, 0.11, '#41463a', 0.2), [[0.43, 0.11], [0.6, 0.11], [0.6, -0.05], [0.43, -0.05]]);
    ribsY(ctx, 0.44, 0.59, -0.035, 0.09, 0.025, 'rgba(0,0,0,0.25)', 0.003);
    box(ctx, 0.43, 0.1, 0.6, 0.115, '#383c32', 0.3, 0.002);
    box(ctx, 0.5, -0.04, 0.56, -0.02, '#2f3329', 0.25, 0.002);
    beltRun(ctx, [0.47, 0.105, 0.462, 0.13, 0.475, 0.16], 0.012, 0.053, 0.0055);
    // skeleton stock in red laminate, steel butt plate
    shpHole(ctx, vol(ctx, 0.05, 0.2, W, 0.18), [[0.008, 0.184], [0.03, 0.196], [0.285, 0.202], [0.288, 0.13], [0.23, 0.088], [0.12, 0.08], [0.075, 0.07], [0.055, 0.052], [0.028, 0.05], [0.012, 0.07]],
      [[0.08, 0.157], [0.2, 0.16], [0.222, 0.148], [0.2, 0.112], [0.1, 0.103], [0.082, 0.115]], 'rgba(0,0,0,0.4)', 0.0022);
    wood(ctx, [[0.03, 0.196], [0.285, 0.202], [0.285, 0.16], [0.03, 0.158]], W, 0.02, 0.15, 0.2, 21);
    wood(ctx, [[0.06, 0.07], [0.12, 0.08], [0.23, 0.088], [0.26, 0.11], [0.2, 0.112], [0.1, 0.103], [0.07, 0.09]], W, 0.15, 0.06, 0.11, 22);
    part(ctx, vol(ctx, 0.05, 0.2, M, 0.3), [[0.0, 0.07], [0.012, 0.07], [0.022, 0.19], [0.008, 0.186]]);
    // pistol grip and trigger guard
    part(ctx, vol(ctx, 0.04, 0.125, '#1a1b1d', 0.2), [[0.32, 0.125], [0.372, 0.125], [0.37, 0.05], [0.36, 0.04], [0.33, 0.04], [0.322, 0.05]]);
    for (let y = 0.052; y < 0.115; y += 0.007) line(ctx, 0.326, y, 0.366, y, 'rgba(255,255,255,0.06)', 0.0018);
    triggerGuard(ctx, [[0.372, 0.125], [0.375, 0.093], [0.43, 0.09], [0.432, 0.125]], '#26292d', 0.0055);
    blade(ctx, 0.39, 0.122, 0.024, '#141517', 0.005);
    // receiver, feed tray, feed cover with the rear sight
    part(ctx, vol(ctx, 0.12, 0.215, M, 0.22), [[0.285, 0.13], [0.3, 0.122], [0.62, 0.122], [0.62, 0.212], [0.31, 0.212], [0.288, 0.2]]);
    for (const p of [[0.31, 0.14], [0.35, 0.19], [0.42, 0.14], [0.6, 0.14], [0.59, 0.19]]) pin(ctx, p[0], p[1], 0.0032, '#3b3f45');
    box(ctx, 0.33, 0.15, 0.42, 0.175, '#151618', 0.15, 0.002);
    box(ctx, 0.34 + k, 0.155, 0.36 + k, 0.17, '#3d4248', 0.3, 0.002);                     // charging handle
    box(ctx, 0.445, 0.14, 0.51, 0.18, '#141517', 0.15, 0.002);                            // belt entry
    part(ctx, cyl(ctx, 0.21, 0.252, '#232528', 0.28), [[0.31, 0.212], [0.6, 0.212], [0.6, 0.238], [0.56, 0.25], [0.34, 0.25], [0.31, 0.235]]);
    box(ctx, 0.3, 0.215, 0.322, 0.238, '#2d3034', 0.3, 0.002);                            // cover latch
    part(ctx, vol(ctx, 0.245, 0.27, M, 0.3), [[0.41, 0.25], [0.46, 0.25], [0.458, 0.262], [0.445, 0.27], [0.415, 0.268]]);
    engrave(ctx, '7.62', 0.53, 0.195, 0.0085, 'rgba(255,255,255,0.18)');
    // barrel, gas cylinder and regulator, folded bipod, carry handle
    bar(ctx, 0.62, 0.193, 1.375, 0.213, '#26292d', 0.4, 0.001);
    for (const y of [0.199, 0.207]) line(ctx, 0.66, y, 0.9, y, 'rgba(0,0,0,0.35)', 0.0015);   // flutes
    bar(ctx, 0.6, 0.152, 1.0, 0.172, '#232528', 0.35, 0.002);
    part(ctx, vol(ctx, 0.145, 0.215, M, 0.3), [[0.99, 0.145], [1.045, 0.145], [1.045, 0.2], [1.03, 0.213], [0.99, 0.213]]);
    // bipod folded back under the gas tube: far leg, near leg, clamp at the gas block, splayed feet
    bar(ctx, 0.66, 0.128, 0.99, 0.138, '#17181a', 0.25, 0.001);
    bar(ctx, 0.64, 0.137, 0.99, 0.148, '#25272b', 0.35, 0.001);
    part(ctx, vol(ctx, 0.12, 0.16, '#1b1c1f', 0.3), [[0.62, 0.128], [0.655, 0.128], [0.66, 0.15], [0.63, 0.152], [0.615, 0.14]]);
    for (const x of [0.75, 0.86]) line(ctx, x, 0.138, x, 0.148, 'rgba(0,0,0,0.5)', 0.0015);
    part(ctx, vol(ctx, 0.125, 0.16, M, 0.3), [[0.975, 0.125], [1.01, 0.125], [1.012, 0.152], [0.975, 0.152]]);
    pin(ctx, 0.993, 0.138, 0.006, '#3a3d42');
    part(ctx, vol(ctx, 0.2, 0.28, M, 0.3), [[0.6, 0.212], [0.625, 0.212], [0.62, 0.27], [0.6, 0.27]]);
    wood(ctx, [[0.57, 0.268], [0.67, 0.268], [0.678, 0.28], [0.67, 0.298], [0.575, 0.298], [0.565, 0.285]], W, 0, 0.26, 0.3, 23);
    // front sight and flash hider
    part(ctx, vol(ctx, 0.19, 0.3, '#222528', 0.3), [[1.24, 0.19], [1.3, 0.19], [1.3, 0.215], [1.285, 0.225], [1.282, 0.3], [1.262, 0.3], [1.258, 0.225], [1.24, 0.215]]);
    bar(ctx, 1.37, 0.19, 1.43, 0.216, '#2a2d31', 0.35, 0.003);
    vents(ctx, 1.385, 1.415, 0.203, 0.014, 0.0035, 0.02);
    bore(ctx, 1.43, 0.203, 0.005);
  },
});

traced({
  id: 'aa12', name: 'AA-12', cat: 'shotguns', cal: '12buck', rpm: 300, mass: 5.2,
  blurb: 'Fully automatic open-bolt shotgun whose long recoil system soaks up the kick. Straight-line stock, 8-round box.',
  T: [0.36, 0.17],
  fix: [bx(0.03, 0.2, 0.93, 0.335), bx(0.93, 0.25, 1.16, 0.285), { poly: [[0.31, 0.23], [0.41, 0.2], [0.36, 0.06], [0.3, 0.07]], mat: 'plastic' }, bx(0.49, 0.0, 0.58, 0.245, 'plastic'), bx(0.0, 0.175, 0.03, 0.34, 'plastic')],
  gun: { muzzle: [1.16, 0.268], eject: [0.75, 0.31], spread: 0.07, sound: 'shotgun', auto: true, brake: 0.55, shellCol: '#b0302a', shellSize: 0.022 },
  draw(ctx, it) {
    const k = slideKick(it, 0.03);
    const Bk = '#1d1f22';
    // 8-round box magazine
    part(ctx, vol(ctx, 0.0, 0.245, '#202225', 0.2), [[0.492, 0.245], [0.578, 0.245], [0.578, 0.01], [0.57, 0.0], [0.5, 0.0], [0.492, 0.01]]);
    for (let y = 0.04; y < 0.22; y += 0.045) line(ctx, 0.5, y, 0.57, y, 'rgba(0,0,0,0.35)', 0.0022);
    line(ctx, 0.497, 0.2, 0.497, 0.02, 'rgba(255,255,255,0.1)', 0.002);
    box(ctx, 0.488, -0.004, 0.582, 0.012, '#1a1b1d', 0.25, 0.003);
    // barrel and muzzle nut
    bar(ctx, 0.92, 0.255, 1.145, 0.281, '#27292d', 0.4, 0.002);
    bar(ctx, 1.14, 0.252, 1.16, 0.284, '#2f3236', 0.35, 0.003);
    // pistol grip
    const gr = [[0.31, 0.232], [0.33, 0.2], [0.33, 0.17], [0.31, 0.135], [0.3, 0.1], [0.3, 0.07], [0.315, 0.06], [0.355, 0.06], [0.362, 0.075], [0.37, 0.11], [0.39, 0.145], [0.41, 0.175], [0.41, 0.21]];
    part(ctx, vol(ctx, 0.06, 0.23, '#191a1c', 0.2), gr);
    ctx.save(); gpath(ctx, gr); ctx.clip();
    for (let y = 0.075; y < 0.17; y += 0.012) line(ctx, 0.29, y, 0.4, y + 0.025, 'rgba(0,0,0,0.4)', 0.0016);
    ctx.restore();
    // trigger guard and trigger
    triggerGuard(ctx, [[0.405, 0.2], [0.405, 0.163], [0.49, 0.16], [0.49, 0.2]], '#25282c', 0.0055);
    blade(ctx, 0.43, 0.198, 0.026, '#141517', 0.005);
    // the long receiver that runs straight back into the stock
    part(ctx, vol(ctx, 0.17, 0.34, Bk, 0.2), [[0.03, 0.335], [0.3, 0.331], [0.93, 0.326], [0.932, 0.25], [0.58, 0.248], [0.58, 0.245], [0.49, 0.245], [0.49, 0.2], [0.405, 0.2], [0.41, 0.21],
      [0.31, 0.232], [0.29, 0.226], [0.15, 0.19], [0.03, 0.175]]);
    line(ctx, 0.035, 0.329, 0.92, 0.321, 'rgba(255,255,255,0.13)', 0.0018);
    seam(ctx, [0.3, 0.33, 0.3, 0.232], 'rgba(0,0,0,0.4)');
    box(ctx, 0.64, 0.255, 0.87, 0.31, '#141517', 0.15, 0.006);                             // recessed side panel
    box(ctx, 0.66 - k, 0.286, 0.72 - k, 0.302, '#3a3e44', 0.3, 0.003);                     // charging handle
    box(ctx, 0.73, 0.29, 0.8, 0.31, '#0b0c0d', 0.1, 0.002);                               // ejection port
    for (const p of [[0.33, 0.29], [0.45, 0.29], [0.9, 0.29], [0.9, 0.265], [0.45, 0.22]]) pin(ctx, p[0], p[1], 0.0035, '#3a3d42');
    box(ctx, 0.375, 0.255, 0.4, 0.27, '#2c2f33', 0.3, 0.003);                             // selector
    engrave(ctx, 'AA-12', 0.55, 0.29, 0.011, 'rgba(255,255,255,0.18)');
    // butt pad
    box(ctx, 0.0, 0.172, 0.032, 0.343, '#121314', 0.15, 0.006);
    serr(ctx, 0.006, 0.026, 0.18, 0.335, 0.005, 'rgba(255,255,255,0.05)');
    fillCircle(ctx, 0.12, 0.2, 0.006, '#2a2c30', 'rgba(0,0,0,0.5)', 0.0015);
    // top rail with flip-up sights
    rail(ctx, 0.32, 0.92, 0.329, 0.01, '#1b1c1f');
    gp(ctx, [0.345, 0.339, 0.375, 0.339, 0.372, 0.372, 0.35, 0.372], '#1b1c1f', EDGE, 0.0015);
    gp(ctx, [0.892, 0.339, 0.922, 0.339, 0.914, 0.385, 0.904, 0.385], '#1b1c1f', EDGE, 0.0015);
    bore(ctx, 1.16, 0.268, 0.009);
  },
});

traced({
  id: 'deagle', name: 'Desert Eagle', cat: 'pistols', cal: '50ae', cycle: 0.34, action: 'semi-auto', mass: 2.0,
  blurb: 'Gas-operated .50 AE hand cannon in brushed stainless. Heavy, loud, and it hits like a rifle.',
  T: [0.07, 0.12],
  fix: [bx(0.02, 0.135, 0.36, 0.2), { poly: [[0.0, 0.14], [0.135, 0.14], [0.11, 0.0], [0.005, 0.0]], mat: 'plastic' }, bx(0.135, 0.088, 0.215, 0.135)],
  gun: { muzzle: [0.36, 0.178], eject: [0.16, 0.195], spread: 0.012, sound: 'deagle', shellSize: 0.02 },
  draw(ctx, it) {
    const k = slideKick(it, 0.035);
    const S = '#a9adb2', S2 = '#8d9298';
    // grip: wraparound black rubber with the IWI-style pebble texture
    const g = [[0.03, 0.14], [0.13, 0.14], [0.135, 0.105], [0.12, 0.07], [0.106, 0.014], [0.012, 0.014], [0.02, 0.06], [0.034, 0.112]];
    part(ctx, vol(ctx, 0.0, 0.14, '#1d1e20', 0.15), g);
    stipple(ctx, [[0.04, 0.128], [0.115, 0.128], [0.112, 0.095], [0.1, 0.06], [0.094, 0.03], [0.024, 0.03], [0.03, 0.07], [0.042, 0.11]], 'rgba(0,0,0,0.5)', 0.004);
    stipple(ctx, [[0.04, 0.128], [0.115, 0.128], [0.112, 0.095], [0.1, 0.06], [0.094, 0.03], [0.024, 0.03], [0.03, 0.07], [0.042, 0.11]], 'rgba(255,255,255,0.05)', 0.0052);
    // magazine base plate
    box(ctx, 0.008, 0.0, 0.11, 0.015, S2, 0.3, 0.003);
    // frame: backstrap and beavertail, trigger guard with its squared hooked front, dust cover
    shpHole(ctx, vol(ctx, 0.085, 0.152, S, 0.25), [[0.0, 0.142], [0.016, 0.155], [0.028, 0.15], [0.32, 0.15], [0.322, 0.138], [0.31, 0.126], [0.218, 0.126], [0.218, 0.096], [0.21, 0.087], [0.145, 0.087], [0.136, 0.094], [0.13, 0.14], [0.03, 0.14], [0.022, 0.134]],
      [[0.146, 0.135], [0.208, 0.135], [0.208, 0.1], [0.203, 0.096], [0.152, 0.096], [0.146, 0.104]], EDGE, 0.0025);
    part(ctx, vol(ctx, 0.01, 0.14, S, 0.25), [[0.012, 0.014], [0.02, 0.06], [0.034, 0.112], [0.03, 0.14], [0.022, 0.134], [0.016, 0.1], [0.004, 0.04], [0.004, 0.016]]);
    line(ctx, 0.14, 0.148, 0.315, 0.148, 'rgba(255,255,255,0.35)', 0.0015);
    box(ctx, 0.118, 0.1, 0.13, 0.116, '#6e7379', 0.3, 0.002);                             // magazine release
    blade(ctx, 0.16, 0.134, 0.028, '#2a2c2f', 0.0055);
    pin(ctx, 0.11, 0.142, 0.0028, '#6e7379'); pin(ctx, 0.23, 0.136, 0.003, '#6e7379');
    part(ctx, vol(ctx, 0.14, 0.152, '#7c8187', 0.3), [[0.115, 0.146], [0.18, 0.146], [0.185, 0.15], [0.12, 0.155]]);   // slide stop
    // fixed barrel, full length, with its triangular profile, top rib and the front sight
    part(ctx, vol(ctx, 0.14, 0.205, S, 0.3), [[0.2, 0.15], [0.31, 0.15], [0.322, 0.138], [0.36, 0.138], [0.362, 0.198], [0.2, 0.198]]);
    line(ctx, 0.205, 0.168, 0.358, 0.168, 'rgba(0,0,0,0.18)', 0.0015);
    line(ctx, 0.2, 0.196, 0.36, 0.196, 'rgba(255,255,255,0.45)', 0.0015);
    for (let x = 0.215; x < 0.34; x += 0.008) line(ctx, x, 0.198, x, 0.203, 'rgba(0,0,0,0.35)', 0.0012);
    box(ctx, 0.2, 0.198, 0.36, 0.204, S2, 0.25, 0.001);
    gp(ctx, [0.338, 0.204, 0.355, 0.204, 0.352, 0.214, 0.343, 0.214], '#505459', EDGE, 0.0012);
    engrave(ctx, '.50 AE', 0.3, 0.158, 0.008, 'rgba(30,32,36,0.5)');
    // slide: rides under the barrel's rib, slanted serrations, the hammer and sights at the rear
    ctx.save(); ctx.translate(-k, 0);
    part(ctx, vol(ctx, 0.148, 0.2, S, 0.3), [[0.025, 0.15], [0.23, 0.15], [0.23, 0.19], [0.215, 0.198], [0.035, 0.198], [0.025, 0.188]]);
    for (let x = 0.045; x < 0.14; x += 0.0085) { line(ctx, x, 0.155, x + 0.012, 0.192, 'rgba(0,0,0,0.5)', 0.0022); line(ctx, x + 0.002, 0.155, x + 0.014, 0.192, 'rgba(255,255,255,0.25)', 0.0012); }
    box(ctx, 0.15, 0.176, 0.215, 0.196, '#2a2c30', 0.15, 0.0015);                        // ejection port
    box(ctx, 0.155, 0.179, 0.21, 0.193, '#8f949a', 0.3, 0.001);
    part(ctx, vol(ctx, 0.16, 0.19, '#5c6167', 0.3), [[0.035, 0.168], [0.06, 0.172], [0.072, 0.168], [0.07, 0.18], [0.04, 0.18]]);   // safety lever
    gp(ctx, [0.04, 0.198, 0.062, 0.198, 0.06, 0.21, 0.042, 0.21], '#3c4045', EDGE, 0.0012);   // rear sight
    engrave(ctx, 'DESERT EAGLE', 0.19, 0.163, 0.0072, 'rgba(30,32,36,0.45)');
    ctx.restore();
    // hammer
    part(ctx, vol(ctx, 0.16, 0.2, '#6a6f75', 0.3), [[0.026, 0.165], [0.012, 0.18], [0.008, 0.192], [0.016, 0.196], [0.03, 0.185], [0.035, 0.168]]);
    knurl(ctx, 0.01, 0.022, 0.185, 0.194, 0.0022);
    if (k > 0.015) cartridge(ctx, 0.18, 0.19, 0.03, 0.0055, 0.5);
    bore(ctx, 0.362, 0.178, 0.0075);
  },
});

traced({
  id: 'mosin', name: 'Mosin-Nagant', cat: 'rifles', cal: '762x54', cycle: 1.6, action: 'bolt-action', mass: 4.0,
  blurb: 'Century-old Russian infantry rifle in shellacked birch. Long, heavy, and it still hits like a train.',
  T: [0.42, 0.14],
  fix: [bx(0.45, 0.13, 1.48, 0.205), { poly: [[0.0, 0.12], [0.3, 0.14], [0.48, 0.2], [0.48, 0.12], [0.2, 0.06], [0.02, 0.0]], mat: 'wood' }],
  gun: { muzzle: [1.48, 0.188], eject: [0.6, 0.2], spread: 0.004, sound: 'sniper', bolt: true, shellSize: 0.026 },
  draw(ctx, it) {
    const bo = cycleOff(it, 0.06, 0.45);
    const W = '#8c3d14', M = '#25272b';
    // barrel, cleaning rod, front sight hood
    bar(ctx, 1.3, 0.18, 1.48, 0.196, M, 0.4, 0.001);
    line(ctx, 1.3, 0.166, 1.452, 0.166, '#5d6168', 0.0035);
    part(ctx, vol(ctx, 0.19, 0.212, M, 0.3), [[1.425, 0.195], [1.455, 0.195], [1.452, 0.207], [1.44, 0.212], [1.43, 0.207]]);
    // magazine box and trigger guard (steel)
    part(ctx, vol(ctx, 0.085, 0.14, '#3a3c40', 0.3), [[0.44, 0.122], [0.6, 0.135], [0.6, 0.125], [0.555, 0.105], [0.47, 0.092], [0.45, 0.1]]);
    triggerGuard(ctx, [[0.405, 0.122], [0.41, 0.098], [0.44, 0.092, 0.462, 0.1]], '#3a3c40', 0.006);
    blade(ctx, 0.43, 0.12, 0.022, '#18191b', 0.005);
    // one-piece stock with the upper handguard, finished in orange shellac
    const st = [[0.0, 0.122], [0.12, 0.142], [0.27, 0.142], [0.3, 0.135], [0.4, 0.17], [0.47, 0.19], [0.47, 0.2], [0.82, 0.2], [0.82, 0.192], [1.345, 0.19], [1.35, 0.17], [1.0, 0.162], [0.8, 0.152], [0.6, 0.132], [0.47, 0.12], [0.4, 0.11], [0.2, 0.058], [0.025, 0.0], [0.004, 0.006]];
    wood(ctx, st, W, 0.24, 0.0, 0.2, 31);
    ctx.save(); gpath(ctx, st); ctx.clip();
    const sh = ctx.createLinearGradient(0, 0.0, 0, 0.2); sh.addColorStop(0, 'rgba(0,0,0,0.25)'); sh.addColorStop(0.6, 'rgba(255,200,140,0.0)'); sh.addColorStop(1, 'rgba(255,220,170,0.12)');
    ctx.fillStyle = sh; ctx.fillRect(0, 0, 1.4, 0.21);
    ctx.restore();
    seam(ctx, [0.82, 0.183, 1.345, 0.181], 'rgba(40,12,0,0.6)');                          // handguard joint
    box(ctx, 0.0, 0.0, 0.012, 0.124, '#2b2d31', 0.25, 0.002);                             // butt plate
    fillRR(ctx, 0.19, 0.083, 0.035, 0.009, 0.0045, '#2c1608');                            // sling slot
    fillRR(ctx, 1.08, 0.168, 0.03, 0.007, 0.0035, '#2c1608');
    // barrel bands and nose cap
    for (const [x0, x1] of [[0.85, 0.865], [1.27, 1.287], [1.338, 1.36]]) box(ctx, x0, 0.16, x1, 0.2, M, 0.3, 0.002);
    // receiver, rear sight, bolt
    part(ctx, vol(ctx, 0.188, 0.21, M, 0.25), [[0.475, 0.19], [0.82, 0.192], [0.82, 0.208], [0.48, 0.209], [0.47, 0.2]]);
    part(ctx, vol(ctx, 0.205, 0.222, M, 0.3), [[0.7, 0.205], [0.8, 0.205], [0.8, 0.214], [0.71, 0.222]]);
    box(ctx, 0.5 - bo, 0.194, 0.6 - bo, 0.206, '#6e7379', 0.35, 0.002);                   // bolt body
    boltKnob(ctx, 0.5 - bo, 0.196, 0.505 - bo, 0.212, 0.012, '#5a5f66');
    pin(ctx, 0.62, 0.18, 0.004, '#3c3f44');
    engrave(ctx, '7.62×54R', 1.0, 0.176, 0.0085, 'rgba(40,12,0,0.5)');
    bore(ctx, 1.48, 0.188, 0.005);
  },
});

traced({
  id: 'm40', name: 'M40', cat: 'rifles', cal: '762x51', cycle: 1.3, action: 'bolt-action', mass: 6.6,
  blurb: 'Marine Corps sniper rifle: short-action bolt in a mottled OD-green fibreglass stock, long fixed-power scope.',
  T: [0.36, 0.11],
  fix: [bx(0.45, 0.12, 1.32, 0.21), bx(0.39, 0.21, 0.78, 0.27), { poly: [[0.045, 0.17], [0.45, 0.185], [0.45, 0.1], [0.33, 0.05], [0.06, 0.0], [0.045, 0.0]], mat: 'plastic' }],
  gun: { muzzle: [1.32, 0.197], eject: [0.53, 0.205], spread: 0.003, sound: 'sniper', bolt: true, shellSize: 0.026 },
  draw(ctx, it) {
    const bo = cycleOff(it, 0.05, 0.4);
    const O = '#56603f', M = '#232528';
    // heavy barrel
    bar(ctx, 0.6, 0.186, 1.32, 0.205, M, 0.4, 0.001);
    bar(ctx, 1.3, 0.185, 1.32, 0.207, '#2a2c2f', 0.35, 0.002);
    // trigger guard and floorplate
    box(ctx, 0.43, 0.112, 0.53, 0.122, M, 0.3, 0.002);
    triggerGuard(ctx, [[0.418, 0.118], [0.42, 0.1], [0.435, 0.088, 0.46, 0.09], [0.485, 0.1], [0.49, 0.118]], M, 0.0055);
    blade(ctx, 0.445, 0.118, 0.022, '#141517', 0.0045);
    // McMillan-pattern stock: straight comb, vertical-ish pistol grip, flat-bottomed forend; moulded mottled green
    const st = [[0.05, 0.172], [0.32, 0.172], [0.345, 0.162], [0.375, 0.152], [0.41, 0.165], [0.46, 0.188], [0.6, 0.19], [0.935, 0.19], [0.945, 0.18], [0.945, 0.146], [0.93, 0.138], [0.53, 0.118], [0.49, 0.12],
      [0.415, 0.118], [0.395, 0.105], [0.38, 0.075], [0.37, 0.05], [0.32, 0.05], [0.3, 0.058], [0.068, 0.0], [0.05, 0.002]];
    part(ctx, vol(ctx, 0.0, 0.19, O, 0.2), st);
    speckle(ctx, st, ['rgba(20,24,14,0.45)', 'rgba(98,86,56,0.4)', 'rgba(10,10,8,0.4)', 'rgba(120,130,90,0.3)'], 1400, 9);
    line(ctx, 0.06, 0.168, 0.32, 0.168, 'rgba(255,255,255,0.14)', 0.0018);
    line(ctx, 0.6, 0.183, 0.93, 0.183, 'rgba(255,255,255,0.12)', 0.0018);
    box(ctx, 0.04, 0.0, 0.058, 0.175, '#141517', 0.15, 0.004);                            // recoil pad
    for (const [x, y] of [[0.13, 0.024], [0.86, 0.137]]) { fillCircle(ctx, x, y, 0.005, '#2a2d24', 'rgba(0,0,0,0.5)', 0.0015); }
    // receiver, bolt and its swept-down handle
    part(ctx, vol(ctx, 0.18, 0.214, M, 0.25), [[0.45, 0.184], [0.62, 0.184], [0.62, 0.21], [0.46, 0.212], [0.445, 0.2]]);
    box(ctx, 0.5, 0.196, 0.58, 0.21, '#0b0c0d', 0.1, 0.0015);
    box(ctx, 0.47 - bo, 0.198, 0.575 - bo, 0.208, '#5a5f65', 0.35, 0.002);
    boltKnob(ctx, 0.478 - bo, 0.198, 0.468 - bo, 0.145, 0.012, '#2f3236');
    // scope bases, rings and the long fixed-power scope
    box(ctx, 0.47, 0.212, 0.6, 0.22, M, 0.3, 0.002);
    for (const x of [0.49, 0.585]) part(ctx, vol(ctx, 0.215, 0.256, M, 0.3), [[x - 0.014, 0.218], [x + 0.014, 0.218], [x + 0.013, 0.258], [x - 0.013, 0.258]]);
    sideScope(ctx, 0.4, 0.775, 0.246, 0.011, { col: '#1c1e20', eye: 0.06, obj: 0.11, er: 0.018, or: 0.022, tx: 0.54 });
    engrave(ctx, 'USMC', 0.75, 0.163, 0.009, 'rgba(255,255,255,0.12)');
    bore(ctx, 1.32, 0.197, 0.005);
  },
});

traced({
  id: 'barrett', name: 'Barrett M82', cat: 'rifles', cal: '50bmg', cycle: 0.5, action: 'semi-auto', mass: 13,
  blurb: 'Semi-automatic anti-materiel rifle with a 10× scope and the famous double-chamber muzzle brake. Removes limbs, walls and cover.',
  T: [0.4, 0.16],
  fix: [bx(0.04, 0.12, 1.2, 0.26), bx(1.2, 0.19, 1.74, 0.24), bx(0.47, 0.26, 1.0, 0.345), bx(0.0, 0.07, 0.04, 0.245, 'plastic'), { poly: [[0.39, 0.17], [0.44, 0.17], [0.4, 0.03], [0.35, 0.03]], mat: 'plastic' }, bx(0.53, 0.0, 0.69, 0.15)],
  gun: { muzzle: [1.74, 0.215], eject: [0.62, 0.225], spread: 0.004, sound: 'sniper', brake: 0.5, apMul: 0.5, shellSize: 0.034 },
  draw(ctx, it) {
    const k = slideKick(it, 0.05);
    const P = '#36383a', P2 = '#2b2d2f';
    // fluted barrel and the double-chamber muzzle brake
    bar(ctx, 1.19, 0.204, 1.63, 0.226, P2, 0.4, 0.001);
    for (const y of [0.21, 0.219]) line(ctx, 1.23, y, 1.6, y, 'rgba(0,0,0,0.35)', 0.0018);
    shpHoles(ctx, vol(ctx, 0.188, 0.242, P, 0.3), [[1.62, 0.192], [1.74, 0.195], [1.742, 0.235], [1.62, 0.238]], [[[1.64, 0.2], [1.672, 0.2], [1.672, 0.23], [1.64, 0.23]], [[1.69, 0.2], [1.725, 0.2], [1.725, 0.23], [1.69, 0.23]]]);
    box(ctx, 1.672, 0.193, 1.69, 0.237, P2, 0.3, 0.002);
    // magazine
    box(ctx, 0.53, 0.0, 0.69, 0.155, '#242628', 0.2, 0.004);
    for (let y = 0.03; y < 0.14; y += 0.03) line(ctx, 0.54, y, 0.68, y, 'rgba(0,0,0,0.3)', 0.0022);
    box(ctx, 0.525, -0.004, 0.695, 0.012, '#1c1d1f', 0.25, 0.003);
    // folded bipod
    box(ctx, 0.82, 0.14, 1.1, 0.158, '#26282a', 0.3, 0.003);
    box(ctx, 0.84, 0.158, 1.08, 0.2, '#1e1f21', 0.2, 0.002);
    for (let x = 0.86; x < 1.07; x += 0.018) fillCircle(ctx, x, 0.148, 0.0025, '#4a4d50');
    // pistol grip, trigger guard
    part(ctx, vol(ctx, 0.03, 0.18, '#1d1e20', 0.2), [[0.385, 0.175], [0.445, 0.175], [0.43, 0.13], [0.4, 0.045], [0.39, 0.03], [0.355, 0.03], [0.35, 0.045], [0.37, 0.11]]);
    for (let y = 0.05; y < 0.16; y += 0.01) line(ctx, 0.355 + (y - 0.03) * 0.3, y, 0.395 + (y - 0.03) * 0.3, y, 'rgba(255,255,255,0.06)', 0.0016);
    triggerGuard(ctx, [[0.445, 0.14], [0.448, 0.105], [0.53, 0.1], [0.53, 0.14]], '#2b2d2f', 0.006);
    blade(ctx, 0.47, 0.14, 0.026, '#141517', 0.005);
    // lower receiver running back into the skeleton stock
    shpHole(ctx, vol(ctx, 0.08, 0.205, P, 0.22), [[0.04, 0.205], [0.76, 0.205], [0.76, 0.12], [0.69, 0.12], [0.69, 0.14], [0.53, 0.14], [0.53, 0.15], [0.44, 0.17], [0.39, 0.2], [0.225, 0.165], [0.2, 0.1], [0.06, 0.082], [0.04, 0.085]],
      [[0.08, 0.19], [0.205, 0.19], [0.19, 0.115], [0.095, 0.11]], EDGE, 0.0028);
    pin(ctx, 0.45, 0.185, 0.004, '#4a4d50'); pin(ctx, 0.73, 0.185, 0.004, '#4a4d50');
    box(ctx, 0.48, 0.17, 0.5, 0.185, '#232426', 0.3, 0.002);                              // safety
    // butt pad and the rear monopod socket
    box(ctx, 0.0, 0.07, 0.042, 0.248, '#151617', 0.15, 0.006);
    serr(ctx, 0.006, 0.036, 0.08, 0.24, 0.006, 'rgba(255,255,255,0.05)');
    // upper receiver: long box with lightening slots, the charging-handle cut and bolt
    part(ctx, vol(ctx, 0.2, 0.255, P, 0.25), [[0.04, 0.205], [1.19, 0.205], [1.205, 0.215], [1.2, 0.25], [0.06, 0.25], [0.04, 0.24]]);
    line(ctx, 0.06, 0.247, 1.19, 0.247, 'rgba(255,255,255,0.18)', 0.0018);
    box(ctx, 0.44, 0.208, 0.76, 0.238, '#121314', 0.12, 0.003);
    box(ctx, 0.5 - k, 0.212, 0.7 - k, 0.234, '#46494c', 0.3, 0.002);                       // bolt carrier
    box(ctx, 0.72 - k, 0.214, 0.75 - k, 0.232, '#55595d', 0.35, 0.003);                    // charging handle
    vents(ctx, 0.88, 1.15, 0.228, 0.022, 0.009, 0.034, '#101112');
    for (const x of [0.1, 0.3, 0.8, 1.17]) pin(ctx, x, 0.226, 0.0035, '#4a4d50');
    rail(ctx, 0.5, 1.17, 0.25, 0.011, '#2a2c2e');
    engrave(ctx, 'CAL .50', 0.25, 0.226, 0.011, 'rgba(255,255,255,0.18)');
    // scope rings and a long 10× scope
    for (const x of [0.62, 0.86]) part(ctx, vol(ctx, 0.255, 0.32, '#1f2022', 0.3), [[x - 0.02, 0.258], [x + 0.02, 0.258], [x + 0.018, 0.322], [x - 0.018, 0.322]]);
    sideScope(ctx, 0.47, 1.0, 0.31, 0.015, { col: '#1d1e20', eye: 0.08, obj: 0.15, er: 0.024, or: 0.032, tx: 0.74 });
    bore(ctx, 1.742, 0.215, 0.007);
  },
});

traced({
  id: 'mg42', name: 'MG 42', cat: 'heavy', cal: '792x57', rpm: 1200, mass: 11.6,
  blurb: 'Stamped-steel machine gun with a ripping 1200-round-a-minute cyclic rate. Grey steel, black bakelite butt, ventilated barrel jacket.',
  T: [0.42, 0.13],
  fix: [bx(0.2, 0.15, 1.46, 0.22), { poly: [[0.0, 0.235], [0.05, 0.24], [0.2, 0.2], [0.2, 0.155], [0.06, 0.09], [0.02, 0.09]], mat: 'plastic' }, { poly: [[0.41, 0.15], [0.47, 0.15], [0.43, 0.0], [0.37, 0.0]], mat: 'plastic' }],
  gun: { muzzle: [1.46, 0.183], eject: [0.62, 0.155], ejectDown: true, spread: 0.024, sound: 'lmg', auto: true, brake: 0.55 },
  draw(ctx, it) {
    const k = slideKick(it, 0.015);
    const S = '#565b61', S2 = '#474b50';
    // belt hanging out of the feed tray
    beltRun(ctx, [0.635, 0.16, 0.63, 0.12, 0.6, 0.07], 0.011, 0.07, 0.0055);
    // pistol grip in brown bakelite, trigger housing and its round guard
    const gp2 = [[0.41, 0.152], [0.472, 0.152], [0.46, 0.12], [0.45, 0.08], [0.435, 0.03], [0.43, 0.004], [0.375, 0.0], [0.372, 0.02], [0.385, 0.07], [0.4, 0.12]];
    part(ctx, vol(ctx, 0.0, 0.15, '#5a2a18', 0.2), gp2);
    checker(ctx, [[0.405, 0.135], [0.455, 0.135], [0.44, 0.07], [0.428, 0.02], [0.385, 0.02], [0.395, 0.07]], 'rgba(20,6,0,0.45)', 0.0055);
    pin(ctx, 0.42, 0.1, 0.003, '#6a6f75');
    part(ctx, vol(ctx, 0.12, 0.16, S2, 0.25), [[0.35, 0.16], [0.56, 0.16], [0.56, 0.13], [0.48, 0.125], [0.36, 0.13]]);
    ctx.strokeStyle = vol(ctx, 0.09, 0.15, S, 0.3); ctx.lineWidth = 0.006; ctx.beginPath(); ctx.arc(0.52, 0.12, 0.024, Math.PI * 0.95, Math.PI * 2.4); ctx.stroke();
    blade(ctx, 0.5, 0.128, 0.022, '#1b1c1e', 0.005);
    // fishtail butt in black bakelite with its steel ring
    part(ctx, vol(ctx, 0.08, 0.245, '#1b1c1e', 0.2), [[0.0, 0.236], [0.025, 0.243], [0.05, 0.24], [0.1, 0.212], [0.2, 0.203], [0.2, 0.155], [0.13, 0.14], [0.07, 0.1], [0.055, 0.088], [0.022, 0.087], [0.018, 0.1], [0.02, 0.15], [0.012, 0.2]]);
    line(ctx, 0.03, 0.236, 0.19, 0.2, 'rgba(255,255,255,0.1)', 0.002);
    box(ctx, 0.185, 0.152, 0.2, 0.206, '#b6babf', 0.3, 0.001);
    // receiver
    part(ctx, vol(ctx, 0.15, 0.21, S, 0.22), [[0.2, 0.155], [0.71, 0.155], [0.71, 0.207], [0.2, 0.207]]);
    for (const p of [[0.32, 0.18], [0.4, 0.172], [0.42, 0.195], [0.52, 0.18], [0.56, 0.195], [0.68, 0.175]]) pin(ctx, p[0], p[1], 0.0045, '#3c4045');
    box(ctx, 0.43, 0.162, 0.6, 0.172, '#232528', 0.15, 0.002);                            // charging handle slot
    box(ctx, 0.44 + k * 2, 0.16, 0.46 + k * 2, 0.175, '#6a6f75', 0.35, 0.003);
    engrave(ctx, '7.92', 0.27, 0.18, 0.009, 'rgba(255,255,255,0.18)');
    // top cover, cover catch and the feed mechanism box
    part(ctx, cyl(ctx, 0.205, 0.222, S2, 0.3), [[0.29, 0.207], [0.71, 0.207], [0.71, 0.22], [0.3, 0.222]]);
    ctx.strokeStyle = S; ctx.lineWidth = 0.004; ctx.beginPath(); ctx.arc(0.3, 0.228, 0.008, 0, TAU); ctx.stroke();
    part(ctx, vol(ctx, 0.205, 0.25, S2, 0.3), [[0.575, 0.207], [0.695, 0.207], [0.695, 0.243], [0.58, 0.245]]);
    for (const x of [0.6, 0.63, 0.66]) pin(ctx, x, 0.236, 0.0045, '#2f3236');
    box(ctx, 0.59, 0.21, 0.68, 0.225, '#1f2124', 0.15, 0.002);
    // ventilated barrel jacket, barrel-change door, leaf rear sight, front sight
    part(ctx, vol(ctx, 0.15, 0.215, S, 0.25), [[0.7, 0.155], [1.27, 0.158], [1.3, 0.168], [1.3, 0.198], [1.27, 0.21], [0.7, 0.211]]);
    line(ctx, 0.71, 0.207, 1.26, 0.207, 'rgba(255,255,255,0.22)', 0.0018);
    for (const x of [0.81, 0.87, 0.935, 1.0, 1.065, 1.13]) fillRR(ctx, x, 0.174, 0.045, 0.016, 0.008, '#101112', 'rgba(255,255,255,0.1)', 0.0015);
    fillRR(ctx, 1.195, 0.174, 0.02, 0.016, 0.008, '#101112');
    box(ctx, 0.705, 0.158, 0.79, 0.208, S2, 0.25, 0.002);
    seam(ctx, [0.79, 0.158, 0.79, 0.208]);
    part(ctx, vol(ctx, 0.207, 0.245, S2, 0.3), [[0.74, 0.208], [0.86, 0.208], [0.86, 0.222], [0.84, 0.235], [0.77, 0.238], [0.75, 0.225]]);
    part(ctx, vol(ctx, 0.205, 0.262, S2, 0.3), [[1.24, 0.208], [1.27, 0.208], [1.262, 0.262], [1.248, 0.262]]);
    // folded bipod along the jacket
    box(ctx, 0.88, 0.143, 1.2, 0.153, '#33363a', 0.3, 0.003);
    box(ctx, 1.18, 0.14, 1.22, 0.16, '#3a3d42', 0.3, 0.003);
    // muzzle booster: finned collar and cone
    bar(ctx, 1.3, 0.164, 1.37, 0.202, S2, 0.35, 0.003);
    for (let x = 1.305; x < 1.37; x += 0.011) line(ctx, x, 0.166, x, 0.2, 'rgba(0,0,0,0.5)', 0.003);
    part(ctx, cyl(ctx, 0.17, 0.197, S, 0.35), [[1.37, 0.17], [1.44, 0.172], [1.46, 0.175], [1.46, 0.192], [1.44, 0.195], [1.37, 0.197]]);
    bore(ctx, 1.46, 0.183, 0.006);
  },
});

traced({
  id: 'm2', name: 'M2 Browning', cat: 'heavy', cal: '50bmg', rpm: 550, mass: 58,
  blurb: 'The "Ma Deuce": .50 calibre heavy machine gun on its M3 tripod. Shreds vehicles, walls and anything behind them.',
  T: [0.4, 0.48],
  fix: [bx(0.38, 0.42, 1.25, 0.55), bx(1.25, 0.49, 2.0, 0.53), { poly: [[0.9, 0.4], [0.95, 0.4], [0.07, 0.0], [0.03, 0.0]] }, { poly: [[0.95, 0.41], [1.0, 0.39], [1.33, 0.0], [1.28, 0.0]] }, bx(0.58, 0.38, 1.0, 0.42)],
  gun: { muzzle: [2.0, 0.51], eject: [0.85, 0.42], ejectDown: true, spread: 0.012, sound: 'hmg', auto: true, brake: 0.4, shellSize: 0.032 },
  draw(ctx, it) {
    const k = slideKick(it, 0.02);
    const P = '#3d4139', P2 = '#30332d', T = '#3a3d36';
    // M3 tripod: rear leg, front leg, traversing bar, the cradle and pintle
    const leg = (x0, y0, x1, y1, w) => { ctx.strokeStyle = cyl(ctx, Math.min(y0, y1), Math.max(y0, y1), T, 0.3); ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.lineCap = 'butt'; };
    leg(0.95, 0.395, 1.3, 0.02, 0.026);
    part(ctx, vol(ctx, 0.0, 0.04, P2, 0.3), [[1.27, 0.0], [1.34, 0.0], [1.33, 0.03], [1.29, 0.035]]);
    leg(0.93, 0.395, 0.06, 0.02, 0.03);
    part(ctx, vol(ctx, 0.0, 0.05, P2, 0.3), [[0.01, 0.0], [0.1, 0.0], [0.09, 0.03], [0.04, 0.045], [0.02, 0.03]]);
    ctx.strokeStyle = '#2c2f29'; ctx.lineWidth = 0.006; ctx.beginPath(); ctx.moveTo(0.12, 0.065); ctx.quadraticCurveTo(0.13, 0.1, 0.1, 0.11); ctx.stroke();   // spade grip on the rear foot
    leg(0.42, 0.205, 0.93, 0.38, 0.014);                                                  // traversing bar
    box(ctx, 0.6, 0.27, 0.64, 0.42, P2, 0.3, 0.004);                                      // elevating screw
    knurl(ctx, 0.602, 0.638, 0.28, 0.33, 0.004);
    fillCircle(ctx, 0.96, 0.39, 0.026, vol(ctx, 0.364, 0.416, T, 0.3), 'rgba(0,0,0,0.5)', 0.002);   // tripod head hinge
    fillCircle(ctx, 0.96, 0.39, 0.009, '#22241f');
    box(ctx, 0.58, 0.39, 1.0, 0.422, P2, 0.25, 0.003);                                    // cradle
    // spade grips and the butterfly trigger
    part(ctx, vol(ctx, 0.42, 0.545, '#1f201d', 0.25), [[0.37, 0.43], [0.395, 0.43], [0.395, 0.54], [0.37, 0.54]]);
    box(ctx, 0.395, 0.46, 0.41, 0.51, '#2b2d29', 0.3, 0.002);
    // receiver: back plate, side plate rivets, top cover, rear sight leaf
    part(ctx, vol(ctx, 0.42, 0.55, P, 0.22), [[0.405, 0.425], [1.0, 0.425], [1.0, 0.545], [0.405, 0.545]]);
    box(ctx, 0.405, 0.425, 0.43, 0.548, P2, 0.25, 0.002);
    for (let x = 0.47; x < 0.98; x += 0.06) { pin(ctx, x, 0.437, 0.004, '#555a50'); pin(ctx, x, 0.533, 0.004, '#555a50'); }
    box(ctx, 0.47, 0.475, 0.82, 0.492, '#1b1c19', 0.15, 0.002);                           // side slot
    box(ctx, 0.84 - k, 0.47, 0.93 - k, 0.5, '#4b4f46', 0.3, 0.004);                       // retracting slide handle
    box(ctx, 0.92 - k, 0.465, 0.95 - k, 0.505, '#555a50', 0.35, 0.006);
    part(ctx, cyl(ctx, 0.543, 0.562, P2, 0.3), [[0.5, 0.545], [1.0, 0.545], [1.0, 0.556], [0.52, 0.56]]);
    part(ctx, vol(ctx, 0.55, 0.6, P2, 0.3), [[0.52, 0.556], [0.57, 0.556], [0.568, 0.585], [0.555, 0.598], [0.53, 0.59]]);
    part(ctx, vol(ctx, 0.55, 0.59, P2, 0.3), [[0.975, 0.556], [1.0, 0.556], [0.995, 0.588], [0.98, 0.588]]);
    engrave(ctx, 'CAL .50 M2', 0.65, 0.512, 0.012, 'rgba(255,255,255,0.16)');
    // perforated barrel support, barrel, carrying handle
    shpHoles(ctx, cyl(ctx, 0.47, 0.535, P, 0.3), [[1.0, 0.47], [1.25, 0.474], [1.25, 0.53], [1.0, 0.535]], [0, 1, 2, 3, 4].map((i) => ellPts(1.03 + i * 0.045, 0.503, 0.012, 0.012, 0, 12)));
    bar(ctx, 1.25, 0.494, 2.0, 0.527, '#2e312b', 0.4, 0.002);
    for (let x = 1.27; x < 1.33; x += 0.007) line(ctx, x, 0.496, x, 0.525, 'rgba(0,0,0,0.35)', 0.002);
    part(ctx, vol(ctx, 0.44, 0.5, P2, 0.3), [[1.3, 0.494], [1.31, 0.455], [1.37, 0.455], [1.375, 0.494]]);
    box(ctx, 1.96, 0.49, 2.0, 0.531, '#33362f', 0.35, 0.003);
    bore(ctx, 2.0, 0.51, 0.009);
  },
});

traced({
  id: 'mp9', name: 'MP9', cat: 'pistols', cal: '9x19', rpm: 1000, mass: 1.4,
  blurb: 'Compact Swiss machine pistol: magazine in the grip, integral front grip, skeleton stock folded out.',
  T: [0.34, 0.17],
  fix: [bx(0.24, 0.175, 0.68, 0.245), bx(0.0, 0.08, 0.25, 0.215, 'plastic'), { poly: [[0.31, 0.18], [0.375, 0.18], [0.36, 0.0], [0.298, 0.0]], mat: 'plastic' }, bx(0.46, 0.06, 0.52, 0.18, 'plastic')],
  gun: { muzzle: [0.68, 0.207], eject: [0.44, 0.215], spread: 0.03, sound: 'smg', auto: true },
  draw(ctx, it) {
    const k = slideKick(it, 0.015);
    const Bk = '#1c1d20', R = '#232528';
    // skeleton stock, folded out
    shpHole(ctx, vol(ctx, 0.08, 0.215, Bk, 0.2), [[0.0, 0.21], [0.245, 0.215], [0.245, 0.17], [0.03, 0.088], [0.0, 0.084]], [[0.035, 0.195], [0.215, 0.198], [0.215, 0.178], [0.04, 0.112]], EDGE, 0.0028);
    box(ctx, -0.004, 0.08, 0.014, 0.214, '#121314', 0.15, 0.004);
    pin(ctx, 0.235, 0.19, 0.005, '#3a3d42');
    // magazine below the grip
    box(ctx, 0.302, 0.0, 0.36, 0.07, '#202124', 0.2, 0.002);
    box(ctx, 0.298, -0.004, 0.364, 0.01, '#18191b', 0.25, 0.002);
    // polymer lower: grip, trigger guard and the integral front grip
    const lw = [[0.3, 0.182], [0.56, 0.182], [0.56, 0.17], [0.525, 0.165], [0.52, 0.07], [0.51, 0.058], [0.47, 0.058], [0.462, 0.07], [0.465, 0.12], [0.44, 0.115], [0.385, 0.115], [0.372, 0.128], [0.36, 0.07], [0.302, 0.07], [0.31, 0.14]];
    shpHole(ctx, vol(ctx, 0.05, 0.19, Bk, 0.2), lw, [[0.385, 0.165], [0.452, 0.165], [0.455, 0.128], [0.388, 0.128]], EDGE, 0.0028);
    stipple(ctx, [[0.315, 0.165], [0.365, 0.165], [0.352, 0.08], [0.31, 0.08]], 'rgba(0,0,0,0.4)', 0.0045);
    for (let y = 0.08; y < 0.16; y += 0.012) line(ctx, 0.468, y, 0.517, y, 'rgba(0,0,0,0.4)', 0.0018);
    blade(ctx, 0.402, 0.163, 0.024, '#121315', 0.0045);
    box(ctx, 0.365, 0.15, 0.38, 0.16, '#2d3034', 0.3, 0.002);                             // selector button
    // upper receiver, rail, ejection port, rear charging handle
    part(ctx, vol(ctx, 0.18, 0.236, R, 0.25), [[0.25, 0.182], [0.585, 0.182], [0.6, 0.192], [0.6, 0.226], [0.585, 0.234], [0.25, 0.234]]);
    rail(ctx, 0.27, 0.58, 0.234, 0.009, '#1b1c1f');
    box(ctx, 0.4, 0.2, 0.48, 0.222, '#0b0c0d', 0.1, 0.0015);
    box(ctx, 0.405 - k, 0.203, 0.475 - k, 0.219, '#4a4f56', 0.3, 0.001);
    box(ctx, 0.235 - k * 2, 0.222, 0.26, 0.236, '#2b2e33', 0.3, 0.002);
    for (const p of [[0.28, 0.2], [0.55, 0.2]]) pin(ctx, p[0], p[1], 0.0035, '#3a3d42');
    gp(ctx, [0.28, 0.243, 0.295, 0.243, 0.293, 0.258, 0.282, 0.258], '#1b1c1f', EDGE, 0.0015);
    gp(ctx, [0.56, 0.243, 0.572, 0.243, 0.57, 0.258, 0.562, 0.258], '#1b1c1f', EDGE, 0.0015);
    engrave(ctx, 'MP9', 0.52, 0.208, 0.009, 'rgba(255,255,255,0.2)');
    // barrel and threaded muzzle
    bar(ctx, 0.6, 0.199, 0.66, 0.215, '#2a2d31', 0.4, 0.001);
    bar(ctx, 0.655, 0.198, 0.68, 0.216, '#30343a', 0.35, 0.002); knurl(ctx, 0.657, 0.678, 0.2, 0.214, 0.0022);
    bore(ctx, 0.68, 0.207, 0.0045);
  },
});
