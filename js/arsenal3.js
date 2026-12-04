'use strict';
/* ============================================================
   Arsenal 3: side-profile models for the non-firearm weapons and explosives,
   plus the grenade launcher, the flashbang and the flare gun's detonator.
   Every part is drawn as it looks from the side: anything whose axle or face points
   at the viewer (crossbow limbs, cams on a crossbow, scope lenses) is shown edge-on.
   ============================================================ */

const A3 = {
  blk: '#1d1f22', poly: '#26292d', alu: '#3b4047', steel: '#8b9198', olive: '#56603e', oliveD: '#3e4630',
  wood: '#7a3e1c', rope: '#d6cfb8', brass: '#b8892f',
};
/* a filled strip along a polyline (legs, levers, wires) */
function strip(ctx, pts, w, col, cap = 'round') {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = cap; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke(); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
function curveWire(ctx, x0, y0, cx, cy, x1, y1, col, w) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke(); ctx.lineCap = 'butt';
}
/* a sphere lit from the upper left */
function ball(ctx, x, y, r, col) {
  const g = ctx.createRadialGradient(x - r * 0.35, y + r * 0.4, r * 0.08, x, y, r);
  g.addColorStop(0, shade(col, 0.35)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, -0.55));
  fillCircle(ctx, x, y, r, g, 'rgba(0,0,0,0.5)', 0.0025);
}
/* an upright cylinder lit from the left (grenade bodies) */
function upCyl(ctx, x0, x1, base) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, shade(base, -0.35)); g.addColorStop(0.22, shade(base, 0.3)); g.addColorStop(0.45, base); g.addColorStop(1, shade(base, -0.6));
  return g;
}
function txt(ctx, s, x, y, size, col, font = 'bold') {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 100, -size / 100);
  ctx.fillStyle = col; ctx.font = `${font} 100px monospace`; ctx.textBaseline = 'middle'; ctx.fillText(s, 0, 0);
  ctx.restore();
}

/* ============================================================ CROSSBOW (modern compound) */
(function () {
  const d = ITEM.crossbow;
  d.desc = 'Compound crossbow. Fires heavy carbon bolts that pin targets to walls.';
  d.fix = [bx(-0.445, -0.06, 0.3, 0.055, 'plastic'), bx(0.3, -0.035, 0.47, 0.075, 'metal'),
    { poly: [[-0.105, 0.0], [-0.05, 0.0], [-0.068, -0.1], [-0.12, -0.106]], mat: 'plastic' }];
  d.bb = [-0.45, -0.12, 0.48, 0.13];
  d.draw = function (ctx, it) {
    const loaded = it.st.loaded !== false;
    const K = A3.blk, AL = '#33373d';
    // foot stirrup at the front, seen edge-on as a bent strap
    strip(ctx, [0.335, -0.028, 0.4, -0.07, 0.465, -0.088], 0.011, '#2b2e33');
    strip(ctx, [0.44, -0.093, 0.5, -0.093], 0.008, '#1a1b1e');
    // skeleton butt stock and rubber pad
    shpHole(ctx, vol(ctx, -0.075, 0.06, K, 0.22),
      [[-0.43, 0.058], [-0.3, 0.062], [-0.14, 0.056], [-0.12, -0.005], [-0.2, -0.03], [-0.32, -0.05], [-0.43, -0.072]],
      [[-0.385, 0.036], [-0.215, 0.036], [-0.19, 0.012], [-0.3, -0.026], [-0.37, -0.04], [-0.392, -0.012]], EDGE, 0.0025);
    box(ctx, -0.447, -0.078, -0.43, 0.062, '#111214', 0.15, 0.004);
    for (let y = -0.065; y < 0.055; y += 0.012) line(ctx, -0.446, y, -0.431, y, 'rgba(255,255,255,0.05)', 0.002);
    line(ctx, -0.42, 0.052, -0.16, 0.05, 'rgba(255,255,255,0.12)', 0.002);
    // pistol grip, trigger guard and trigger
    part(ctx, vol(ctx, -0.11, 0.0, K, 0.2), [[-0.105, 0.0], [-0.05, 0.0], [-0.06, -0.05], [-0.068, -0.1], [-0.08, -0.11], [-0.12, -0.106], [-0.122, -0.095]]);
    for (let y = -0.09; y < -0.01; y += 0.008) line(ctx, -0.112 + (y + 0.1) * 0.15, y, -0.07 + (y + 0.1) * 0.15, y, 'rgba(255,255,255,0.05)', 0.002);
    triggerGuard(ctx, [[-0.05, -0.004], [-0.05, -0.045], [0.035, -0.05], [0.05, -0.004]], '#18191b', 0.006);
    blade(ctx, -0.02, -0.004, 0.032, '#0f1012', 0.006);
    // trigger housing and the long aluminium barrel with lightening cuts
    part(ctx, vol(ctx, -0.012, 0.058, K, 0.2), [[-0.14, 0.058], [0.06, 0.058], [0.06, -0.006], [-0.12, -0.006], [-0.14, 0.01]]);
    shpHoles(ctx, vol(ctx, 0.005, 0.047, AL, 0.3), [[-0.06, 0.047], [0.31, 0.047], [0.31, 0.005], [-0.06, 0.005]],
      [ellPts(0.11, 0.025, 0.022, 0.009), ellPts(0.175, 0.025, 0.022, 0.009), ellPts(0.24, 0.025, 0.022, 0.009)]);
    line(ctx, -0.06, 0.046, 0.31, 0.046, 'rgba(255,255,255,0.25)', 0.0018);   // flight groove
    box(ctx, -0.035, 0.008, -0.01, 0.02, '#6e2a20', 0.2, 0.002);                // safety slider
    // foregrip with the finger-guard wing that keeps fingers below the string
    part(ctx, vol(ctx, -0.04, 0.005, K, 0.2), [[0.08, 0.005], [0.23, 0.005], [0.23, -0.028], [0.1, -0.034], [0.08, -0.02]]);
    for (let x = 0.1; x < 0.22; x += 0.012) line(ctx, x, -0.026, x, -0.002, 'rgba(255,255,255,0.06)', 0.002);
    part(ctx, vol(ctx, -0.07, 0.005, K, 0.2), [[0.23, 0.005], [0.255, 0.005], [0.262, -0.065], [0.24, -0.07]]);
    // scope on two rings
    for (const x of [-0.02, 0.085]) box(ctx, x - 0.01, 0.047, x + 0.01, 0.09, '#17181b', 0.2, 0.002);
    sideScope(ctx, -0.075, 0.135, 0.1, 0.017, { col: '#1b1d20', eye: 0.045, obj: 0.06, tx: 0.035 });
    // riser and limb pockets
    shpHoles(ctx, vol(ctx, -0.035, 0.078, AL, 0.3), [[0.3, 0.078], [0.345, 0.078], [0.35, 0.06], [0.35, -0.012], [0.345, -0.035], [0.3, -0.035]], [ellPts(0.325, 0.022, 0.009, 0.02)]);
    // split limbs swept forward, seen edge-on (they reach out toward the viewer), cam between them
    const LM = '#232528';
    part(ctx, vol(ctx, 0.045, 0.072, LM, 0.3), [[0.335, 0.072], [0.44, 0.06], [0.44, 0.048], [0.335, 0.057]]);
    part(ctx, vol(ctx, -0.012, 0.014, LM, 0.3), [[0.335, -0.012], [0.44, 0.0], [0.44, 0.012], [0.335, 0.003]]);
    box(ctx, 0.325, 0.052, 0.36, 0.08, '#141517', 0.2, 0.003);
    box(ctx, 0.325, -0.016, 0.36, 0.008, '#141517', 0.2, 0.003);
    fillRR(ctx, 0.405, 0.016, 0.064, 0.028, 0.012, vol(ctx, 0.016, 0.044, '#5b6169', 0.35), 'rgba(0,0,0,0.5)', 0.002);  // cam, edge-on
    line(ctx, 0.437, -0.004, 0.437, 0.064, '#8a9098', 0.004);                                                         // axle
    // the string lies along the rail: back to the latch when cocked, at the cams when loosed
    const sx = loaded ? -0.042 : 0.405;
    line(ctx, sx, 0.048, 0.437, 0.048, '#c9c1ad', 0.004);
    line(ctx, sx, 0.0505, 0.437, 0.0505, 'rgba(0,0,0,0.25)', 0.0012);
    box(ctx, -0.065, 0.044, -0.035, 0.066, '#141517', 0.2, 0.003);              // latch / anti-dry-fire
    if (loaded) {
      // carbon bolt on the rail: lighted nock, two visible vanes, broadhead
      bar(ctx, -0.04, 0.049, 0.39, 0.059, '#1a1b1d', 0.4, 0.004);
      box(ctx, -0.048, 0.048, -0.038, 0.06, '#e2533a', 0.3, 0.002);
      part(ctx, '#e8641e', [[-0.028, 0.059], [0.04, 0.059], [0.028, 0.072], [-0.018, 0.075]], 'rgba(0,0,0,0.3)', 0.0015);
      part(ctx, '#f0eee6', [[-0.028, 0.05], [0.035, 0.05], [0.025, 0.043], [-0.02, 0.042]], 'rgba(0,0,0,0.3)', 0.0015);
      bar(ctx, 0.385, 0.049, 0.4, 0.059, '#9aa1a9', 0.4, 0.002);
      part(ctx, vol(ctx, 0.043, 0.065, '#b9c0c8', 0.3), [[0.4, 0.065], [0.445, 0.054], [0.4, 0.043]], 'rgba(0,0,0,0.4)', 0.0015);
    }
    engrave(ctx, '370 FPS', 0.13, 0.013, 0.008, 'rgba(255,255,255,0.22)');
  };
  // the bolt in flight: carbon shaft, two vanes, broadhead
  ITEM.bolt.draw = function (ctx) {
    bar(ctx, -0.225, -0.0065, 0.19, 0.0065, '#1a1b1d', 0.45, 0.004);
    box(ctx, -0.238, -0.007, -0.222, 0.007, '#e2533a', 0.3, 0.002);
    part(ctx, '#e8641e', [[-0.215, 0.006], [-0.13, 0.006], [-0.145, 0.022], [-0.205, 0.026]], 'rgba(0,0,0,0.3)', 0.0015);
    part(ctx, '#f0eee6', [[-0.215, -0.006], [-0.135, -0.006], [-0.148, -0.016], [-0.205, -0.018]], 'rgba(0,0,0,0.3)', 0.0015);
    bar(ctx, 0.185, -0.007, 0.205, 0.007, '#9aa1a9', 0.4, 0.002);
    part(ctx, vol(ctx, -0.016, 0.016, '#b9c0c8', 0.3), [[0.2, 0.016], [0.26, 0.0], [0.2, -0.016]], 'rgba(0,0,0,0.4)', 0.0015);
  };
})();

/* ============================================================ COMPOUND BOW (riser, cams, cables, string) */
(function () {
  const d = ITEM.bow;
  d.bb = [-0.52, -0.46, 0.32, 0.46];
  const AX = -0.13, AY = 0.395, CR = 0.042;
  function cam(ctx, x, y, ang, top) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const outer = ellPts(-0.006, 0.0, CR, CR * 0.88, 0, 28).map((p) => p);
    shpHoles(ctx, vol(ctx, -CR, CR, '#4a5058', 0.35), outer,
      [ellPts(0.012, 0.012, 0.009, 0.009), ellPts(0.012, -0.014, 0.008, 0.008), ellPts(-0.024, 0.0, 0.006, 0.011)], 'rgba(0,0,0,0.55)', 0.002);
    // string track groove and the module
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.003; ctx.beginPath(); ctx.ellipse(-0.006, 0, CR * 0.93, CR * 0.82, 0, 0, TAU); ctx.stroke();
    part(ctx, '#2a2d31', [[-0.006, 0.0], [0.03, 0.02], [0.034, -0.006], [0.018, -0.024]], 'rgba(255,255,255,0.1)', 0.0015);
    ctx.restore();
    pin(ctx, x, y, 0.006, '#a0a7af');
  }
  d.draw = function (ctx, it) {
    const k = (it.st && it.st.drawT) || 0;
    const ax = AX + 0.02 * k, ay = AY - 0.025 * k, sx = ax - CR - 0.33 * k;
    const RS = '#1c1e21', LM = '#2a2d31';
    // stabiliser screwed into the riser below the grip, with its damper and end weight
    bar(ctx, 0.045, -0.11, 0.25, -0.094, '#17181a', 0.4, 0.006);
    bar(ctx, 0.12, -0.114, 0.15, -0.09, '#3b3f45', 0.3, 0.004);
    bar(ctx, 0.25, -0.118, 0.3, -0.086, '#2b2e33', 0.35, 0.006);
    // cables (behind the string, pushed aside by the cable guard)
    const cgx = -0.07, cgy = 0.06;
    for (const o of [0, 0.006]) {
      seam(ctx, [ax + 0.022 - o, ay - 0.03, cgx - o, cgy, ax + 0.03 - o, -ay + 0.025], '#3a3a36', 0.0026);
    }
    bar(ctx, -0.09, 0.066, 0.02, 0.078, '#2b2e33', 0.35, 0.004);                     // cable rod
    box(ctx, -0.082, 0.058, -0.062, 0.086, '#141517', 0.2, 0.003);                     // cable slide
    // limbs: split parallel limbs from the pockets back to the cam axles
    for (const s of [1, -1]) {
      const p = [[0.055, s * 0.322], [ax + 0.012, s * (ay + 0.01)], [ax - 0.006, s * (ay - 0.006)], [0.04, s * 0.3]];
      part(ctx, vol(ctx, s > 0 ? ay - 0.1 : -ay, s > 0 ? ay + 0.02 : -ay + 0.1, LM, 0.3), p, 'rgba(255,255,255,0.12)', 0.0022);
      line(ctx, 0.045, s * 0.315, ax + 0.004, s * (ay + 0.003), 'rgba(255,255,255,0.08)', 0.002);
    }
    // riser: deflexed grip, sight window, skeleton cut-outs
    const riser = [[0.04, 0.33], [0.068, 0.22], [0.06, 0.12], [0.047, 0.04], [0.042, -0.02], [0.03, -0.09], [0.052, -0.18], [0.062, -0.245], [0.04, -0.33],
      [0.006, -0.33], [0.024, -0.245], [0.016, -0.18], [-0.01, -0.13], [-0.044, -0.112], [-0.056, -0.065], [-0.044, 0.008], [-0.004, 0.028], [0.024, 0.055], [0.03, 0.12], [0.036, 0.22], [0.01, 0.33]];
    shpHoles(ctx, vol(ctx, -0.33, 0.33, RS, 0.25), riser, [ellPts(0.05, 0.17, 0.008, 0.042), ellPts(0.04, -0.215, 0.008, 0.03)], 'rgba(255,255,255,0.14)', 0.0025);
    line(ctx, 0.056, 0.3, 0.06, 0.14, 'rgba(255,255,255,0.12)', 0.002);
    // limb pockets
    for (const s of [1, -1]) part(ctx, vol(ctx, s > 0 ? 0.29 : -0.34, s > 0 ? 0.34 : -0.29, '#2c2f34', 0.3), [[-0.002, s * 0.32], [0.06, s * 0.33], [0.066, s * 0.302], [0.004, s * 0.29]]);
    // grip panel
    part(ctx, vol(ctx, -0.12, 0.025, '#33302b', 0.2), [[-0.041, 0.006], [-0.053, -0.064], [-0.042, -0.108], [-0.012, -0.12], [0.022, -0.096], [0.035, -0.03], [0.012, 0.018], [-0.006, 0.024]]);
    for (let y = -0.1; y < 0.0; y += 0.009) line(ctx, -0.046, y, 0.02, y + 0.01, 'rgba(0,0,0,0.25)', 0.0018);
    // arrow rest on the shelf
    box(ctx, 0.01, 0.026, 0.04, 0.04, '#141517', 0.2, 0.003);
    // sight: bar forward from the riser, pin guard seen edge-on
    bar(ctx, 0.06, 0.098, 0.165, 0.11, '#2a2d31', 0.35, 0.003);
    fillRR(ctx, 0.162, 0.058, 0.016, 0.092, 0.006, vol(ctx, 0.058, 0.15, '#1b1d20', 0.3), 'rgba(255,255,255,0.12)', 0.002);
    for (const [y, c] of [[0.115, '#5cff6a'], [0.104, '#ffd44a'], [0.093, '#ff5a4a']]) line(ctx, 0.17, y, 0.17, y - 0.004, c, 0.004);
    // cams turn as the bow is drawn
    cam(ctx, ax, ay, k * 2.6, true);
    cam(ctx, ax, -ay, -k * 2.6, false);
    // string: off the back of the cams to the nocking point; peep sight and D-loop
    const ny = 0.02;
    ctx.strokeStyle = '#1b1b1a'; ctx.lineWidth = 0.0045; ctx.beginPath(); ctx.moveTo(ax - CR, ay); ctx.lineTo(sx, ny); ctx.lineTo(ax - CR, -ay); ctx.stroke();
    ctx.strokeStyle = '#b8ad8a'; ctx.lineWidth = 0.0055;
    const tA = (0.07 - ny) / (ay - ny), tB = (-0.05 - ny) / (-ay - ny);
    ctx.beginPath(); ctx.moveTo(sx + (ax - CR - sx) * tA, 0.07); ctx.lineTo(sx, ny); ctx.lineTo(sx + (ax - CR - sx) * tB, -0.05); ctx.stroke();
    const py = 0.13, tp = (py - ny) / (ay - ny);
    fillRR(ctx, sx + (ax - CR - sx) * tp - 0.005, py - 0.007, 0.01, 0.014, 0.004, '#111', 'rgba(255,255,255,0.2)', 0.0015);
    ctx.strokeStyle = '#d8572e'; ctx.lineWidth = 0.004; ctx.beginPath(); ctx.ellipse(sx - 0.012, ny, 0.012, 0.009, 0, 0, TAU); ctx.stroke();
    if (it.st && it.st.drawing) arrowShape(ctx, sx, ny);
  };
  // arrow drawn back on the string: carbon shaft, orange and white vanes, nock, field point
  function arrowShape(ctx, x, y) {
    bar(ctx, x, y - 0.006, x + 0.69, y + 0.006, '#1a1b1d', 0.45, 0.004);
    box(ctx, x - 0.012, y - 0.007, x + 0.002, y + 0.007, '#e8641e', 0.3, 0.002);
    part(ctx, '#e8641e', [[x + 0.01, y + 0.006], [x + 0.08, y + 0.006], [x + 0.065, y + 0.024], [x + 0.022, y + 0.028]], 'rgba(0,0,0,0.3)', 0.0015);
    part(ctx, '#f0eee6', [[x + 0.01, y - 0.006], [x + 0.075, y - 0.006], [x + 0.062, y - 0.017], [x + 0.022, y - 0.02]], 'rgba(0,0,0,0.3)', 0.0015);
    part(ctx, vol(ctx, y - 0.008, y + 0.008, '#b9c0c8', 0.3), [[x + 0.69, y + 0.008], [x + 0.72, y + 0.006], [x + 0.745, y], [x + 0.72, y - 0.006], [x + 0.69, y - 0.008]], 'rgba(0,0,0,0.4)', 0.0015);
  }
  ITEM.arrow.draw = function (ctx) { arrowShape(ctx, -0.37, 0); };
})();

/* ============================================================ TASER (X26-style conducted energy weapon) */
(function () {
  const d = ITEM.taser;
  d.bb = [-0.1, -0.11, 0.19, 0.08];
  const Y = '#efc21a';
  d.draw = function (ctx, it) {
    // grip: yellow frame, black rubber panel, battery pack in the butt
    part(ctx, vol(ctx, -0.085, 0.015, Y, 0.2), [[-0.075, 0.015], [-0.012, 0.015], [-0.03, -0.072], [-0.038, -0.083], [-0.083, -0.079], [-0.08, -0.02]]);
    part(ctx, vol(ctx, -0.06, 0.0, '#1b1c1e', 0.15), [[-0.068, 0.0], [-0.028, 0.0], [-0.04, -0.06], [-0.074, -0.058]]);
    for (let y = -0.052; y < -0.004; y += 0.007) for (let x = -0.066; x < -0.036; x += 0.007) fillCircle(ctx, x + (y + 0.06) * 0.2, y, 0.0015, 'rgba(255,255,255,0.08)');
    part(ctx, vol(ctx, -0.1, -0.078, '#18191b', 0.2), [[-0.085, -0.078], [-0.037, -0.082], [-0.033, -0.098], [-0.083, -0.1]]);
    line(ctx, -0.06, -0.086, -0.06, -0.097, 'rgba(255,255,255,0.15)', 0.002);
    // trigger guard and trigger
    triggerGuard(ctx, [[0.022, -0.004], [0.022, -0.04], [-0.016, -0.046], [-0.022, -0.012]], '#1d1e20', 0.006);
    blade(ctx, 0.0, -0.004, 0.026, '#111', 0.0055);
    // main body: flat top, angled rear, laser housing under the front
    part(ctx, vol(ctx, -0.006, 0.066, Y, 0.22), [[-0.078, 0.05], [-0.068, 0.064], [0.04, 0.067], [0.112, 0.064], [0.12, 0.058], [0.12, 0.0], [0.06, -0.006], [0.022, -0.004], [-0.02, 0.0], [-0.075, 0.015]]);
    box(ctx, 0.07, -0.014, 0.118, 0.001, '#1b1c1e', 0.15, 0.003);
    line(ctx, -0.06, 0.062, 0.11, 0.063, 'rgba(255,255,255,0.3)', 0.0018);
    seam(ctx, [-0.075, 0.03, 0.12, 0.03], 'rgba(0,0,0,0.25)', 0.0015);
    txt(ctx, 'TASER', -0.025, 0.046, 0.017, '#151515');
    // safety switch and sights
    box(ctx, -0.058, 0.038, -0.036, 0.05, '#18191b', 0.2, 0.003);
    box(ctx, -0.07, 0.064, -0.058, 0.072, '#18191b', 0.2, 0.002);
    box(ctx, 0.1, 0.064, 0.108, 0.072, '#18191b', 0.2, 0.002);
    // cartridge: black, slight taper, coloured range band, release tabs
    part(ctx, vol(ctx, 0.0, 0.062, '#1b1c1e', 0.22), [[0.12, 0.062], [0.172, 0.058], [0.176, 0.052], [0.176, 0.008], [0.172, 0.002], [0.12, 0.0]]);
    box(ctx, 0.13, 0.008, 0.142, 0.054, '#9aa0a7', 0.25, 0.002);
    box(ctx, 0.15, 0.026, 0.168, 0.036, '#2c2e31', 0.2, 0.002);
    seam(ctx, [0.172, 0.006, 0.172, 0.056], 'rgba(255,255,255,0.15)', 0.0012);
    if (it.st && it.st.probe) line(ctx, 0.176, 0.02, 0.176, 0.04, '#7fd0ff', 0.004);
  };
})();

/* ============================================================ DET FLARE GUN (flare pistol with a bolted-on detonator) */
(function () {
  const d = ITEM.flaregun;
  d.name = 'Det Flare Gun';
  d.desc = 'Flare pistol with a home-made detonator taped on. Press again while the flare is flying to burst it in a ball of fire.';
  d.bb = [-0.1, -0.11, 0.21, 0.17];
  const fire = d.activate;
  d.activate = function (it) {
    const fl = it.st.flare;
    if (fl && !fl.dead && G.time - fl.born > 0.08 && G.time - fl.born < 4.5) {
      const p = fl.body.getPosition();
      fl.remove(); it.st.flare = null; it.st.detT = G.time;
      Sound.play('detonate', 0.9); Sound.play('fire', 0.6);
      Combat.explode(p.x, p.y, { r: 1.7, power: 13, dmg: 13, fire: true });
      for (const b of queryBodies(p.x, p.y, 1.7)) {
        const u = b.getUserData();
        if (u && u.part) { u.ent.ignitePart(u.part, 6); u.ent.addBurn(u.part, p, 1.6, 0.02); } else Combat.ignite(b, 5);
      }
      for (let i = 0; i < 26; i++) { const a = rand(0, TAU), s = rand(1, 5); addP({ type: 'fire', x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.25, 0.6), size: rand(0.12, 0.24) }); }
      G.lights.push({ x: p.x, y: p.y, r: 5, col: '255,120,50', a: 1, life: 0.35, max: 0.35 });
      return;
    }
    const before = it.cool;
    fire.call(this, it);
    if (it.cool > 0 && it.cool !== before) {
      for (let i = G.entities.length - 1; i >= 0; i--) if (G.entities[i].def === ITEM.flare) { it.st.flare = G.entities[i]; break; }
      it.cool = 0.9;
    }
  };
  d.draw = function (ctx, it) {
    const O = '#ee7a1e';
    const live = it.st && it.st.flare && !it.st.flare.dead;
    // antenna on the detonator box
    strip(ctx, [0.01, 0.1, -0.02, 0.158], 0.0035, '#222');
    ball(ctx, -0.021, 0.16, 0.006, '#c8302a');
    // grip with chequering
    part(ctx, vol(ctx, -0.095, 0.015, O, 0.2), [[-0.062, 0.015], [-0.006, 0.015], [-0.022, -0.04], [-0.03, -0.09], [-0.04, -0.097], [-0.08, -0.094], [-0.086, -0.085], [-0.074, -0.03]]);
    ctx.save(); gpath(ctx, [[-0.06, 0.0], [-0.018, 0.0], [-0.033, -0.08], [-0.075, -0.08]]); ctx.clip();
    for (let i = -0.2; i < 0.2; i += 0.008) { line(ctx, -0.1 + i, -0.1, 0.0 + i, 0.02, 'rgba(0,0,0,0.18)', 0.0015); line(ctx, 0.0 + i, -0.1, -0.1 + i, 0.02, 'rgba(0,0,0,0.18)', 0.0015); }
    ctx.restore();
    // trigger guard, trigger, hammer
    triggerGuard(ctx, [[0.038, 0.016], [0.036, -0.03], [0.02, -0.042], [-0.008, -0.04], [-0.014, 0.012]], shade(O, -0.1), 0.008);
    blade(ctx, 0.012, 0.012, 0.03, '#1d1e20', 0.006);
    part(ctx, vol(ctx, 0.04, 0.09, '#2a2c2f', 0.3), [[-0.06, 0.05], [-0.07, 0.072], [-0.092, 0.088], [-0.096, 0.08], [-0.078, 0.066], [-0.066, 0.042]]);
    // frame and big 26.5 mm barrel
    part(ctx, vol(ctx, 0.0, 0.072, O, 0.22), [[-0.072, 0.058], [-0.064, 0.072], [0.01, 0.072], [0.01, 0.012], [-0.07, 0.012]]);
    bar(ctx, 0.005, 0.018, 0.196, 0.072, O, 0.32, 0.006);
    bar(ctx, 0.183, 0.015, 0.2, 0.075, '#d0651a', 0.3, 0.004);
    pin(ctx, 0.03, 0.02, 0.006, '#5b5e62');                       // break-open hinge
    seam(ctx, [0.008, 0.016, 0.008, 0.074], SEAM, 0.0018);
    line(ctx, 0.02, 0.064, 0.18, 0.064, 'rgba(255,255,255,0.25)', 0.0025);
    txt(ctx, '12GA', 0.1, 0.036, 0.011, 'rgba(60,25,5,0.6)');
    // detonator: a steel box taped on top of the barrel, toggle lever, status lamp, wires down to the grip
    box(ctx, 0.0, 0.072, 0.11, 0.104, '#3d4044', 0.3, 0.004);
    for (const x of [0.008, 0.102]) { pin(ctx, x, 0.08, 0.0026, '#7a8088'); pin(ctx, x, 0.096, 0.0026, '#7a8088'); }
    for (let x = 0.02; x < 0.09; x += 0.012) part(ctx, '#e8c21a', [[x, 0.077], [x + 0.006, 0.077], [x + 0.012, 0.087], [x + 0.006, 0.087]], null);
    box(ctx, 0.018, 0.075, 0.092, 0.077, '#e8c21a', 0, 0.001);
    box(ctx, 0.018, 0.087, 0.092, 0.089, '#e8c21a', 0, 0.001);
    const on = live && Math.floor(G.time * 8) % 2;
    fillCircle(ctx, 0.098, 0.099, 0.004, live ? (on ? '#ff3b2f' : '#7a1a14') : '#3e6b2e', 'rgba(0,0,0,0.6)', 0.001);
    const la = live ? 0.55 : -0.55;
    ctx.save(); ctx.translate(0.07, 0.104); ctx.rotate(la);
    strip(ctx, [0, 0, 0, 0.03], 0.005, '#9aa0a7'); ball(ctx, 0, 0.032, 0.0055, '#c8302a');
    ctx.restore();
    box(ctx, 0.06, 0.103, 0.08, 0.109, '#2a2c2f', 0.2, 0.002);
    // duct tape bands holding the box on
    for (const x of [0.022, 0.085]) {
      fillRR(ctx, x - 0.012, 0.016, 0.024, 0.093, 0.003, vol(ctx, 0.016, 0.109, '#8e9298', 0.25), 'rgba(0,0,0,0.3)', 0.0015);
      for (let y = 0.03; y < 0.1; y += 0.018) line(ctx, x - 0.011, y, x + 0.011, y + 0.004, 'rgba(0,0,0,0.12)', 0.0015);
    }
    curveWire(ctx, 0.0, 0.08, -0.05, 0.05, -0.07, -0.03, '#b3261e', 0.0035);
    curveWire(ctx, 0.0, 0.086, -0.06, 0.06, -0.078, -0.02, '#151515', 0.0035);
  };
})();

/* ============================================================ HARPOON GUN (pneumatic, with a cable reel) */
(function () {
  const d = ITEM.harpoongun;
  d.fix = [{ box: [0.36, 0.035, 0.08, 0.04] }, { box: [0.03, 0.07, -0.08, -0.05] }, { box: [0.16, 0.04, -0.4, 0.02], mat: 'wood' }, { circle: [0.046, 0.18, -0.035] }];
  d.bb = [-0.58, -0.13, 0.75, 0.1];
  const upd = d.update;
  d.update = function (it, dt) {
    upd.call(this, it, dt);
    const h = it.st.harpoon;
    let w = 0;
    if (it.st.reel) w = 14;
    else if (h && !h.dead && !it.st.loaded) w = -Math.min(40, h.body.getLinearVelocity().length()) * 1.4;
    it.st.ra = (it.st.ra || 0) + w * dt;
  };
  const O = '#e0741f';
  function drum(ctx, it) {
    const cx = 0.18, cy = -0.035, ra = (it.st && it.st.ra) || 0;
    const rope = it.st && it.st.rope;
    const frac = it.st && it.st.loaded === false && rope && !rope._dead ? clamp(1 - rope.getMaxLength() / 15, 0.1, 1) : 1;
    // bracket down from the barrel
    part(ctx, vol(ctx, -0.04, 0.008, '#2b2e33', 0.3), [[0.15, 0.008], [0.21, 0.008], [0.195, -0.035], [0.165, -0.035]]);
    fillCircle(ctx, cx, cy, 0.047, '#20262c', 'rgba(0,0,0,0.6)', 0.002);                    // far flange
    const rr = 0.016 + 0.024 * frac;
    fillCircle(ctx, cx, cy, rr, A3.rope);                                                       // wound cable
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.clip();
    for (let i = 0; i < 18; i++) { const a = ra + i * TAU / 18; line(ctx, cx + Math.cos(a) * 0.012, cy + Math.sin(a) * 0.012, cx + Math.cos(a + 0.5) * rr, cy + Math.sin(a + 0.5) * rr, 'rgba(90,80,60,0.35)', 0.0018); }
    ctx.restore();
    // near flange with four windows, turning with the drum
    const holes = [];
    for (let i = 0; i < 4; i++) { const a = ra + i * TAU / 4; holes.push(ellPts(cx + Math.cos(a) * 0.028, cy + Math.sin(a) * 0.028, 0.01, 0.007, a, 12)); }
    shpHoles(ctx, vol(ctx, cy - 0.047, cy + 0.047, O, 0.3), ellPts(cx, cy, 0.047, 0.047, 0, 32), holes, 'rgba(0,0,0,0.55)', 0.0022);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.002; ctx.beginPath(); ctx.arc(cx, cy, 0.042, 0, TAU); ctx.stroke();
    fillCircle(ctx, cx, cy, 0.012, '#9aa1a9', 'rgba(0,0,0,0.6)', 0.0015);
    // crank arm and knob
    const kx = cx + Math.cos(ra) * 0.04, ky = cy + Math.sin(ra) * 0.04;
    strip(ctx, [cx, cy, kx, ky], 0.008, '#2b2e33');
    ball(ctx, kx, ky, 0.008, '#1a1b1d');
    pin(ctx, cx, cy, 0.004, '#c9cfd6');
    // the line climbs off the drum to the guide ring under the muzzle
    line(ctx, cx + 0.01, cy + rr, 0.44, -0.002, A3.rope, 0.003);
  }
  d.draw = function (ctx, it) {
    // wooden stock and butt pad
    const stock = [[-0.57, 0.062], [-0.42, 0.064], [-0.3, 0.07], [-0.25, 0.066], [-0.24, 0.005], [-0.3, -0.008], [-0.44, -0.03], [-0.57, -0.042]];
    part(ctx, vol(ctx, -0.042, 0.07, '#6a3f22', 0.2), stock);
    wood(ctx, stock, '#6a3f22', 0.03, -0.042, 0.07, 41);
    box(ctx, -0.585, -0.046, -0.568, 0.066, '#141517', 0.15, 0.004);
    // pistol grip, trigger guard and trigger
    part(ctx, vol(ctx, -0.12, 0.006, A3.blk, 0.2), [[-0.11, 0.006], [-0.05, 0.006], [-0.064, -0.1], [-0.074, -0.118], [-0.113, -0.114], [-0.112, -0.096]]);
    for (let y = -0.1; y < -0.01; y += 0.009) line(ctx, -0.106, y, -0.064, y, 'rgba(255,255,255,0.05)', 0.002);
    triggerGuard(ctx, [[-0.048, 0.004], [-0.048, -0.04], [0.02, -0.044], [0.03, 0.004]], '#18191b', 0.006);
    blade(ctx, -0.02, 0.004, 0.03, '#101113', 0.0055);
    drum(ctx, it);
    // pneumatic body tube, rear collar, pressure marking
    bar(ctx, -0.29, 0.006, 0.41, 0.074, '#2a3138', 0.35, 0.01);
    box(ctx, -0.3, 0.0, -0.24, 0.08, '#1b1e22', 0.25, 0.006);
    for (const x of [-0.12, 0.05, 0.3]) seam(ctx, [x, 0.008, x, 0.072], 'rgba(0,0,0,0.4)', 0.0018);
    engrave(ctx, 'MAX 25 BAR', -0.08, 0.03, 0.011, 'rgba(255,255,255,0.3)');
    // muzzle head in hi-vis orange with the line guide
    part(ctx, cyl(ctx, -0.002, 0.082, O, 0.3), [[0.4, 0.074], [0.46, 0.082], [0.47, 0.072], [0.47, 0.008], [0.46, -0.002], [0.4, 0.006]]);
    seam(ctx, [0.43, 0.0, 0.43, 0.08], 'rgba(0,0,0,0.35)', 0.0018);
    ctx.strokeStyle = '#9aa1a9'; ctx.lineWidth = 0.003; ctx.beginPath(); ctx.ellipse(0.445, -0.008, 0.004, 0.009, 0, 0, TAU); ctx.stroke();
    if (it.st.loaded !== false) {
      harpoonShape(ctx, 0.47, 0.04, 0.2);
      line(ctx, 0.445, -0.004, 0.52, 0.032, A3.rope, 0.0025);
    }
  };
  // stainless shaft, line slide, flopper barbs, cone tip
  function harpoonShape(ctx, x0, y, len) {
    const x1 = x0 + len;
    bar(ctx, x0, y - 0.009, x1, y + 0.009, '#9aa1a9', 0.45, 0.004);
    ctx.strokeStyle = '#6b7178'; ctx.lineWidth = 0.003; ctx.beginPath(); ctx.ellipse(x0 + len * 0.22, y, 0.005, 0.013, 0, 0, TAU); ctx.stroke();
    for (const s of [1, -1]) part(ctx, '#b9c0c8', [[x1 - 0.005, y + s * 0.008], [x1 - 0.05, y + s * 0.034], [x1 - 0.046, y + s * 0.022], [x1 - 0.015, y + s * 0.008]], 'rgba(0,0,0,0.4)', 0.0015);
    part(ctx, vol(ctx, y - 0.016, y + 0.016, '#c9cfd6', 0.3), [[x1 - 0.01, y + 0.013], [x1 + 0.03, y + 0.013], [x1 + 0.09, y], [x1 + 0.03, y - 0.013], [x1 - 0.01, y - 0.013]], 'rgba(0,0,0,0.4)', 0.0018);
  }
  ITEM.harpoon.draw = function (ctx) {
    fillCircle(ctx, -0.36, 0, 0.012, '#555b63', 'rgba(0,0,0,0.5)', 0.002);
    harpoonShape(ctx, -0.36, 0, 0.6);
  };
})();

/* ============================================================ FLAMETHROWER (chunky stage-prop style, original design) */
(function () {
  const d = ITEM.flamethrower;
  d.bb = [-0.3, -0.15, 0.72, 0.11];
  d.draw = function (ctx, it) {
    const GM = '#4b5058', RED = '#a3301f', BR = A3.brass;
    const on = it.st && it.st.on > 0;
    // fuel tank: capsule with domed ends, straps, filler cap and pressure gauge
    fillRR(ctx, -0.285, -0.128, 0.345, 0.172, 0.08, cyl(ctx, -0.128, 0.044, RED, 0.32), 'rgba(0,0,0,0.5)', 0.003);
    for (const x of [-0.25, 0.025]) seam(ctx, [x, -0.12, x, 0.036], 'rgba(0,0,0,0.3)', 0.002);
    for (const x of [-0.19, -0.04]) bar(ctx, x - 0.012, -0.132, x + 0.012, 0.048, '#3a3e44', 0.25, 0.003);
    for (const x of [-0.19, -0.04]) pin(ctx, x, -0.04, 0.004, '#7a8088');
    txt(ctx, 'FUEL', -0.155, -0.045, 0.028, 'rgba(250,230,200,0.75)');
    box(ctx, -0.245, 0.04, -0.22, 0.058, BR, 0.3, 0.003);
    box(ctx, -0.252, 0.056, -0.213, 0.064, '#93702a', 0.3, 0.002);
    bar(ctx, -0.125, 0.04, -0.113, 0.064, BR, 0.3, 0.002);
    part(ctx, vol(ctx, 0.062, 0.09, '#d9d5c8', 0.25), [[-0.145, 0.062], [-0.093, 0.062], [-0.093, 0.074], [-0.1, 0.086], [-0.138, 0.086], [-0.145, 0.074]], 'rgba(0,0,0,0.5)', 0.002);
    box(ctx, -0.148, 0.06, -0.09, 0.066, BR, 0.3, 0.002);
    // feed hose looping from the tank to the valve body
    ctx.strokeStyle = '#151618'; ctx.lineWidth = 0.02; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.05, -0.07); ctx.quadraticCurveTo(0.19, -0.15, 0.2, 0.0); ctx.stroke();
    ctx.setLineDash([0.004, 0.006]); ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 0.016; ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = 'butt';
    // rear pistol grip and trigger
    part(ctx, vol(ctx, -0.12, 0.01, '#2a2c2f', 0.2), [[0.075, 0.01], [0.128, 0.01], [0.118, -0.06], [0.112, -0.118], [0.07, -0.114], [0.072, -0.05]]);
    for (let y = -0.1; y < 0.0; y += 0.01) line(ctx, 0.075, y, 0.118, y, 'rgba(255,255,255,0.05)', 0.002);
    triggerGuard(ctx, [[0.128, 0.0], [0.13, -0.04], [0.18, -0.045], [0.185, 0.0]], '#232528', 0.006);
    blade(ctx, 0.148, 0.0, 0.03, '#141517', 0.0065);
    // valve body / manifold with the regulator knob
    part(ctx, vol(ctx, 0.0, 0.09, GM, 0.25), [[0.04, 0.0], [0.21, 0.0], [0.22, 0.02], [0.22, 0.07], [0.2, 0.088], [0.06, 0.088], [0.04, 0.07]]);
    for (const p of [[0.055, 0.012], [0.055, 0.076], [0.205, 0.012], [0.205, 0.076]]) pin(ctx, p[0], p[1], 0.0045, '#8a9098');
    bar(ctx, 0.15, 0.088, 0.185, 0.104, BR, 0.35, 0.003);
    knurl(ctx, 0.152, 0.183, 0.09, 0.102, 0.004);
    seam(ctx, [0.11, 0.004, 0.11, 0.084]);
    // barrel with finned heat collars
    bar(ctx, 0.22, 0.022, 0.6, 0.06, '#8c939b', 0.4, 0.004);
    for (let i = 0; i < 6; i++) bar(ctx, 0.255 + i * 0.045, 0.013, 0.275 + i * 0.045, 0.069, '#2b2e33', 0.3, 0.003);
    // front handle
    part(ctx, vol(ctx, -0.085, 0.022, '#2a2c2f', 0.2), [[0.345, 0.022], [0.385, 0.022], [0.378, -0.075], [0.37, -0.085], [0.34, -0.083], [0.336, -0.07]]);
    for (let y = -0.07; y < 0.01; y += 0.012) line(ctx, 0.34, y, 0.38, y, 'rgba(255,255,255,0.05)', 0.002);
    // pilot light tube and flared nozzle bell
    bar(ctx, 0.55, 0.004, 0.672, 0.016, BR, 0.35, 0.003);
    part(ctx, cyl(ctx, -0.004, 0.086, '#7b828b', 0.4), [[0.585, 0.062], [0.64, 0.068], [0.7, 0.085], [0.705, 0.08], [0.705, 0.002], [0.7, -0.003], [0.64, 0.014], [0.585, 0.02]], 'rgba(0,0,0,0.45)', 0.0022);
    line(ctx, 0.7, 0.0, 0.7, 0.082, 'rgba(0,0,0,0.6)', 0.003);
    line(ctx, 0.59, 0.056, 0.695, 0.077, 'rgba(255,255,255,0.3)', 0.0022);
    const fl = on ? 0.02 : 0.012;
    part(ctx, 'rgba(110,170,255,0.85)', [[0.672, 0.006], [0.672 + fl, 0.01], [0.672, 0.016]], null);
  };
})();

/* ============================================================ RPG-7 and the PG-7V rocket */
function pg7v(ctx, flying) {
  const OD = '#55603d', MOT = '#2f3328';
  // sustainer motor and (in flight) the tail fins
  bar(ctx, -0.22, -0.026, 0.004, 0.026, MOT, 0.35, 0.004);
  for (const x of [-0.17, -0.09]) seam(ctx, [x, -0.026, x, 0.026], 'rgba(0,0,0,0.4)', 0.0018);
  if (flying) {
    for (const s of [1, -1]) part(ctx, '#2a2e24', [[-0.22, s * 0.026], [-0.16, s * 0.026], [-0.19, s * 0.064], [-0.232, s * 0.064]], 'rgba(255,255,255,0.12)', 0.0018);
    box(ctx, -0.215, -0.004, -0.16, 0.004, '#1f221b', 0.2, 0.001);
  }
  // warhead: base cone, body, ogive, piezo fuze tip
  const segs = [[0.0, 0.026], [0.05, 0.068], [0.12, 0.068], [0.24, 0.062, 0.29, 0.013], [0.322, 0.006], [0.322, -0.006], [0.29, -0.013], [0.24, -0.062, 0.12, -0.068], [0.05, -0.068], [0.0, -0.026]];
  part(ctx, cyl(ctx, -0.068, 0.068, OD, 0.35), segs, 'rgba(0,0,0,0.5)', 0.0025);
  seam(ctx, [0.05, -0.068, 0.05, 0.068], 'rgba(0,0,0,0.35)', 0.002);
  seam(ctx, [0.12, -0.068, 0.12, 0.068], 'rgba(0,0,0,0.35)', 0.002);
  box(ctx, 0.07, -0.068, 0.085, 0.068, '#20231a', 0.2, 0.001);
  part(ctx, cyl(ctx, -0.013, 0.013, '#a9aeb3', 0.4), [[0.29, 0.013], [0.322, 0.006], [0.322, -0.006], [0.29, -0.013]], 'rgba(0,0,0,0.5)', 0.0015);
  txt(ctx, 'ПГ-7В', 0.135, 0.0, 0.018, 'rgba(0,0,0,0.55)');
}
(function () {
  const r = ITEM.rocket;
  r.fix = [{ box: [0.11, 0.026, -0.11, 0] }, { poly: [[0, 0.026], [0.05, 0.068], [0.12, 0.068], [0.32, 0.0], [0.12, -0.068], [0.05, -0.068], [0, -0.026]] }];
  r.bb = [-0.24, -0.07, 0.33, 0.07];
  r.draw = function (ctx) { pg7v(ctx, true); };
  const d = ITEM.rpg;
  d.name = 'RPG-7';
  d.bb = [-0.64, -0.13, 1.03, 0.15];
  d.draw = function (ctx, it) {
    const T = '#2e3230', W = '#7a3a1a', K = '#18191b';
    // PG-7 optic sits on the left side: only its top shows above the tube
    box(ctx, -0.3, 0.07, -0.08, 0.135, '#1e2022', 0.28, 0.008);
    bar(ctx, -0.36, 0.1, -0.296, 0.138, '#121314', 0.3, 0.006);
    box(ctx, -0.08, 0.075, -0.05, 0.132, '#151617', 0.25, 0.004);
    bar(ctx, -0.205, 0.133, -0.175, 0.148, '#2a2c2f', 0.3, 0.002);
    knurl(ctx, -0.204, -0.176, 0.136, 0.146, 0.004);
    // grips and trigger group under the tube
    part(ctx, vol(ctx, -0.115, 0.02, K, 0.2), [[-0.148, 0.02], [-0.098, 0.02], [-0.104, -0.08], [-0.112, -0.112], [-0.152, -0.11], [-0.15, -0.08]]);
    for (let y = -0.1; y < 0.0; y += 0.01) line(ctx, -0.148, y, -0.103, y, 'rgba(255,255,255,0.05)', 0.002);
    box(ctx, -0.1, -0.006, 0.0, 0.022, '#232528', 0.25, 0.003);
    triggerGuard(ctx, [[-0.096, -0.004], [-0.095, -0.04], [-0.035, -0.042], [-0.03, -0.004]], '#1d1f22', 0.006);
    blade(ctx, -0.075, -0.006, 0.026, '#0f1012', 0.0055);
    part(ctx, vol(ctx, -0.1, 0.02, K, 0.2), [[0.1, 0.02], [0.142, 0.02], [0.138, -0.09], [0.13, -0.1], [0.104, -0.098], [0.1, -0.085]]);
    // launcher tube, venturi and blast cone
    bar(ctx, -0.5, 0.02, 0.6, 0.1, T, 0.35, 0.006);
    part(ctx, cyl(ctx, -0.008, 0.128, '#262927', 0.38), [[-0.5, 0.02], [-0.535, 0.02], [-0.63, -0.008], [-0.636, -0.004], [-0.636, 0.124], [-0.63, 0.128], [-0.535, 0.1], [-0.5, 0.1]], 'rgba(0,0,0,0.5)', 0.0025);
    seam(ctx, [-0.535, 0.022, -0.535, 0.098], 'rgba(255,255,255,0.12)', 0.002);
    bar(ctx, 0.585, 0.016, 0.605, 0.104, '#242725', 0.3, 0.003);
    // wooden heat guards held by steel bands
    for (const [x0, x1, s] of [[-0.43, -0.21, 51], [0.0, 0.24, 52]]) {
      const g = [[x0, 0.106], [x1, 0.106], [x1 + 0.006, 0.094], [x1 + 0.006, 0.026], [x1, 0.014], [x0, 0.014], [x0 - 0.006, 0.026], [x0 - 0.006, 0.094]];
      part(ctx, cyl(ctx, 0.014, 0.106, W, 0.3), g, 'rgba(0,0,0,0.45)', 0.0025);
      wood(ctx, g, W, 0, 0.014, 0.106, s);
      for (const x of [x0 + 0.01, x1 - 0.01]) bar(ctx, x - 0.007, 0.01, x + 0.007, 0.11, '#2a2d2b', 0.3, 0.002);
    }
    // iron sights
    part(ctx, vol(ctx, 0.1, 0.14, K, 0.3), [[0.49, 0.1], [0.52, 0.1], [0.512, 0.112], [0.508, 0.138], [0.5, 0.138], [0.496, 0.112]]);
    part(ctx, vol(ctx, 0.1, 0.13, K, 0.3), [[-0.05, 0.1], [-0.01, 0.1], [-0.014, 0.112], [-0.03, 0.128], [-0.046, 0.112]]);
    // sling swivels
    for (const x of [-0.37, 0.4]) { ctx.strokeStyle = '#3b3f45'; ctx.lineWidth = 0.004; ctx.beginPath(); ctx.ellipse(x, 0.012, 0.012, 0.008, 0, 0, TAU); ctx.stroke(); }
    // loaded: the PG-7V's warhead sticks out of the muzzle
    if (it.st.loaded !== false) {
      ctx.save(); ctx.beginPath(); ctx.rect(0.6, -0.1, 0.5, 0.3); ctx.clip();
      ctx.translate(0.7, 0.06); pg7v(ctx, false);
      ctx.restore();
    }
  };
})();

/* ============================================================ GRENADE LAUNCHER (M320-style, 40 mm) */
defItem({
  id: 'gl40', name: '40mm Grenade', hidden: true, cat: 'explosives', mat: 'metal', mass: 0.23, bullet: true, life: 10, noSheen: true,
  fix: [{ box: [0.028, 0.021, -0.01, 0] }, { poly: [[0.018, 0.021], [0.044, 0.013], [0.052, 0.0], [0.044, -0.013], [0.018, -0.021]] }],
  init(it) {
    it.body.getUserData().onTouch = () => {
      if (it.st.boom || G.time - it.born < 0.06) return;     // arming distance: a dud bounces
      it.st.boom = true;
      defer(() => { if (!it.dead) { const p = it.body.getPosition(); it.remove(); Combat.explode(p.x, p.y, { r: 3.5, power: 60, dmg: 75, shrapnel: 22 }); } });
    };
  },
  update(it) {
    const b = it.body, v = b.getLinearVelocity();
    if (v.length() > 4) { const err = angNorm(Math.atan2(v.y, v.x) - b.getAngle()); b.setAngularVelocity(err * 10); }
    if (Math.random() < 0.3) { const p = b.getPosition(); smoke(p.x, p.y, 1, 0.05, 'rgba(170,170,170,', 0.8, 0, 0.2); }
  },
  draw(ctx) {
    bar(ctx, -0.038, -0.021, 0.02, 0.021, '#4d5638', 0.35, 0.004);
    bar(ctx, -0.03, -0.022, -0.02, 0.022, '#b0703a', 0.35, 0.002);        // rotating band
    box(ctx, -0.012, -0.021, -0.004, 0.021, '#d9b92a', 0.2, 0.001);        // HE marking
    part(ctx, cyl(ctx, -0.021, 0.021, '#a4925a', 0.35), [[0.018, 0.021], [0.04, 0.015], [0.052, 0.004], [0.052, -0.004], [0.04, -0.015], [0.018, -0.021]], 'rgba(0,0,0,0.5)', 0.002);
  },
});
defItem({
  id: 'glm', name: 'M320 Grenade Launcher', desc: 'Single-shot 40 mm launcher. Grenades arm a few metres out and burst on impact.', cat: 'explosives', mat: 'plastic', mass: 3.3, bullet: true,
  fix: [bx(-0.12, 0.028, 0.335, 0.118), { poly: [[-0.062, 0.03], [-0.008, 0.03], [-0.026, -0.08], [-0.072, -0.08]] }, bx(-0.43, -0.035, -0.12, 0.1, 'plastic')],
  bb: [-0.44, -0.1, 0.34, 0.13],
  init(it) { it.st.loaded = true; },
  activate(it) {
    if (!it.st.loaded) return;
    it.st.loaded = false;
    const f = it.fwd(), m = it.wp(0.36, 0.062), v = it.body.getLinearVelocity();
    const g = new Item(ITEM.gl40, m.x, m.y, false, Math.atan2(f.y, f.x));
    g.body.setLinearVelocity(v2(v.x + f.x * 30, v.y + f.y * 30));
    G.noCollide.set(pairKey(g.body, it.body), G.time + 0.3);
    it.body.applyLinearImpulse(v2(-f.x * 3, -f.y * 3), m, true);
    smoke(m.x, m.y, 5, 0.12, 'rgba(180,180,180,', 1.2, f.x * 1.5, f.y * 1.5);
    addP({ type: 'flash', x: m.x, y: m.y, life: 0.05, size: 0.25 });
    Sound.play('thump', 1);
    defer(() => { if (!it.dead) { it.st.loaded = true; Sound.play('pump', 0.4); } }, 1.6);
  },
  draw(ctx, it) {
    const K = '#2a2c2f', AL = '#3a3e44';
    // collapsible stock on its tube
    bar(ctx, -0.33, 0.055, -0.1, 0.08, '#1d1f22', 0.35, 0.004);
    shpHole(ctx, vol(ctx, -0.038, 0.1, K, 0.2), [[-0.425, 0.1], [-0.31, 0.094], [-0.3, 0.07], [-0.31, 0.04], [-0.38, 0.0], [-0.425, -0.035]],
      [[-0.405, 0.075], [-0.33, 0.072], [-0.33, 0.055], [-0.39, 0.03], [-0.405, 0.025]], EDGE, 0.0025);
    box(ctx, -0.438, -0.04, -0.423, 0.104, '#141517', 0.15, 0.004);
    // grip and the big gloved-hand trigger guard
    part(ctx, vol(ctx, -0.085, 0.03, K, 0.2), [[-0.062, 0.03], [-0.008, 0.03], [-0.022, -0.06], [-0.03, -0.082], [-0.07, -0.078], [-0.074, -0.06]]);
    for (let y = -0.07; y < 0.02; y += 0.009) line(ctx, -0.066 + (0.03 - y) * 0.12, y, -0.024 + (0.03 - y) * 0.12, y, 'rgba(255,255,255,0.05)', 0.002);
    triggerGuard(ctx, [[-0.005, 0.03], [-0.005, -0.03], [0.075, -0.032], [0.08, 0.03]], '#202225', 0.007);
    blade(ctx, 0.02, 0.03, 0.03, '#111214', 0.006);
    // receiver, selector, top rail
    part(ctx, vol(ctx, 0.028, 0.106, K, 0.22), [[-0.12, 0.04], [-0.1, 0.028], [0.09, 0.028], [0.09, 0.04], [0.2, 0.04], [0.2, 0.106], [-0.12, 0.106]]);
    box(ctx, -0.085, 0.058, -0.055, 0.074, '#3f4348', 0.3, 0.003);
    for (let x = -0.11; x < 0.19; x += 0.014) box(ctx, x, 0.106, x + 0.009, 0.116, '#1c1e21', 0.2, 0.001);
    // barrel, muzzle ring, folded leaf sight
    bar(ctx, 0.09, 0.03, 0.33, 0.096, AL, 0.4, 0.006);
    bar(ctx, 0.315, 0.026, 0.336, 0.1, '#2b2e33', 0.35, 0.004);
    seam(ctx, [0.2, 0.033, 0.2, 0.094]);
    part(ctx, vol(ctx, 0.106, 0.124, K, 0.3), [[0.15, 0.106], [0.19, 0.106], [0.19, 0.114], [0.155, 0.124]]);
    engrave(ctx, '40MM', 0.24, 0.06, 0.012, 'rgba(255,255,255,0.22)');
    engrave(ctx, 'M320', -0.04, 0.09, 0.011, 'rgba(255,255,255,0.22)');
  },
});

/* ============================================================ C4 (taped charge with a keypad timer) */
(function () {
  const d = ITEM.c4;
  d.fix = [{ box: [0.15, 0.04, 0, -0.01] }, { box: [0.07, 0.025, 0.03, 0.05] }];
  d.bb = [-0.16, -0.06, 0.16, 0.1];
  d.draw = function (ctx, it) {
    const TAN = '#c8ad74';
    // two layers of wrapped blocks
    for (const [y0, y1] of [[-0.05, -0.011], [-0.009, 0.03]]) {
      fillRR(ctx, -0.15, y0, 0.3, y1 - y0, 0.006, vol(ctx, y0, y1, TAN, 0.2), 'rgba(0,0,0,0.4)', 0.002);
      line(ctx, -0.145, y1 - 0.005, 0.145, y1 - 0.005, 'rgba(255,255,255,0.18)', 0.0015);
      for (let x = -0.13; x < 0.14; x += 0.05) line(ctx, x, y0 + 0.004, x + 0.01, y1 - 0.004, 'rgba(90,60,20,0.12)', 0.003);
    }
    txt(ctx, 'COMP C-4', -0.055, -0.03, 0.014, 'rgba(60,40,10,0.55)');
    // duct tape bands
    for (const x of [-0.105, 0.125]) {
      fillRR(ctx, x - 0.016, -0.053, 0.032, 0.087, 0.003, vol(ctx, -0.053, 0.034, '#55585c', 0.25), 'rgba(0,0,0,0.4)', 0.0015);
      for (let y = -0.045; y < 0.03; y += 0.016) line(ctx, x - 0.015, y, x + 0.015, y + 0.005, 'rgba(255,255,255,0.08)', 0.0015);
    }
    // wires from the keypad into the charge
    curveWire(ctx, -0.04, 0.05, -0.07, 0.06, -0.075, 0.025, '#c0281e', 0.004);
    curveWire(ctx, -0.04, 0.042, -0.06, 0.05, -0.06, 0.025, '#e5c021', 0.004);
    curveWire(ctx, -0.04, 0.058, -0.085, 0.075, -0.09, 0.025, '#2a5fc0', 0.004);
    // keypad timer: housing, key tops along the upper edge, red LCD on the angled end
    part(ctx, vol(ctx, 0.028, 0.075, '#2c2e31', 0.25), [[-0.04, 0.03], [0.1, 0.03], [0.1, 0.06], [0.086, 0.075], [-0.04, 0.075]], 'rgba(255,255,255,0.12)', 0.002);
    for (let x = -0.032; x < 0.075; x += 0.013) fillRR(ctx, x, 0.074, 0.009, 0.005, 0.002, '#8d9389', 'rgba(0,0,0,0.5)', 0.001);
    fillRR(ctx, -0.03, 0.035, 0.105, 0.03, 0.003, '#160404', 'rgba(255,255,255,0.15)', 0.0015);
    const armed = it.st && it.st.armed;
    const left = armed ? Math.max(0, it.st.fuseAt - G.time) : 0;
    const on = it.st && it.st.blink && G.time - it.st.blink < 0.06;
    txt(ctx, armed ? '00:0' + left.toFixed(1) : '--:---', -0.026, 0.05, 0.02, armed ? '#ff3b2b' : 'rgba(255,60,40,0.25)');
    fillCircle(ctx, 0.092, 0.048, 0.004, armed ? (on ? '#ff4a3a' : '#5a1410') : '#244a24', 'rgba(0,0,0,0.6)', 0.001);
    for (const x of [-0.035, 0.095]) pin(ctx, x, 0.069, 0.0025, '#7a8088');
  };
})();

/* ============================================================ FRAG (M67-style) */
(function () {
  const d = ITEM.grenade;
  d.bb = [-0.075, -0.07, 0.08, 0.11];
  d.draw = function (ctx, it) {
    ball(ctx, 0, 0, 0.063, '#4e5636');
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 0.063, 0, TAU); ctx.clip();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.0025; ctx.beginPath(); ctx.ellipse(0, 0.035, 0.063, 0.012, 0, Math.PI, TAU); ctx.stroke();
    txt(ctx, 'M67', -0.022, -0.01, 0.016, 'rgba(225,200,60,0.75)');
    ctx.restore();
    // fuze: neck, body
    bar(ctx, -0.017, 0.052, 0.017, 0.068, '#3c4130', 0.3, 0.002);
    box(ctx, -0.022, 0.066, 0.022, 0.094, '#5a5f4c', 0.3, 0.004);
    seam(ctx, [-0.022, 0.08, 0.022, 0.08], 'rgba(0,0,0,0.35)', 0.0015);
    if (!(it.st && it.st.armed)) {
      // spoon along the body, pin through the fuze, pull ring hanging off it
      strip(ctx, [-0.01, 0.097, 0.024, 0.097, 0.031, 0.064], 0.008, '#6b7158');
      ctx.strokeStyle = '#6b7158'; ctx.lineWidth = 0.008; ctx.beginPath(); ctx.arc(0, 0, 0.069, 1.13, -0.55, true); ctx.stroke();
      line(ctx, -0.03, 0.084, 0.015, 0.084, '#b9bec4', 0.003);
      ctx.strokeStyle = '#b9bec4'; ctx.lineWidth = 0.0035; ctx.beginPath(); ctx.ellipse(-0.042, 0.078, 0.01, 0.022, 0.25, 0, TAU); ctx.stroke();
    }
  };
})();

/* ============================================================ MOLOTOV: the fuel stays level as the bottle tips */
(function () {
  const d = ITEM.molotov;
  d.bb = [-0.11, -0.07, 0.27, 0.06];
  const bottle = [[-0.092, 0.052], [0.055, 0.052], [0.09, 0.05, 0.1, 0.02], [0.18, 0.02], [0.18, 0.023], [0.188, 0.023], [0.188, -0.023], [0.18, -0.023], [0.18, -0.02], [0.1, -0.02], [0.09, -0.05, 0.055, -0.052], [-0.092, -0.052], [-0.102, -0.05, -0.102, -0.04], [-0.102, 0.04], [-0.102, 0.05, -0.092, 0.052]];
  // interior sample points to find the level that holds 45 % of the volume
  const pts = [];
  for (let x = -0.098; x < 0.18; x += 0.006) for (let y = -0.05; y < 0.05; y += 0.006) {
    const r = x < 0.055 ? 0.05 : x < 0.1 ? lerp(0.05, 0.019, (x - 0.055) / 0.045) : 0.018;
    if (Math.abs(y) < r) pts.push([x, y]);
  }
  d.draw = function (ctx, it) {
    const a = it.body ? it.body.getAngle() : 0, sy = it.sy || 1;
    it.st.la = it.st.la == null ? a : it.st.la + angNorm(a - it.st.la) * 0.12;
    const dx = -Math.sin(it.st.la), dy = -Math.cos(it.st.la) * sy;    // world "down" in bottle space
    const pr = pts.map((p) => p[0] * dx + p[1] * dy).sort((p, q) => q - p);
    const t = pr[Math.floor(pr.length * 0.45)];
    // glass back wall
    part(ctx, 'rgba(70,110,75,0.35)', bottle, null);
    // fuel
    ctx.save(); gpath(ctx, bottle); ctx.clip();
    const lx = dx * t, ly = dy * t, px = -dy, py = dx;
    ctx.fillStyle = 'rgba(214,128,34,0.82)';
    ctx.beginPath(); ctx.moveTo(lx + px, ly + py); ctx.lineTo(lx - px, ly - py); ctx.lineTo(lx - px + dx, ly - py + dy); ctx.lineTo(lx + px + dx, ly + py + dy); ctx.closePath(); ctx.fill();
    line(ctx, lx + px, ly + py, lx - px, ly - py, 'rgba(255,220,150,0.7)', 0.003);
    // the rag stuffed down the neck, seen through the glass
    fillRR(ctx, 0.118, -0.014, 0.07, 0.028, 0.006, 'rgba(216,205,176,0.75)');
    ctx.restore();
    // paper label
    fillRR(ctx, -0.07, -0.04, 0.085, 0.08, 0.002, vol(ctx, -0.04, 0.04, '#d8cfa8', 0.15), 'rgba(0,0,0,0.25)', 0.0015);
    line(ctx, -0.06, 0.02, 0.005, 0.02, 'rgba(150,40,30,0.6)', 0.006);
    for (const y of [0.0, -0.012, -0.024]) line(ctx, -0.06, y, -0.01, y, 'rgba(60,50,30,0.35)', 0.0025);
    // glass front: rim highlight and edge
    part(ctx, null, bottle, 'rgba(160,210,170,0.8)', 0.003);
    line(ctx, -0.09, 0.04, 0.06, 0.04, 'rgba(255,255,255,0.35)', 0.004);
    line(ctx, 0.11, 0.013, 0.175, 0.013, 'rgba(255,255,255,0.3)', 0.0025);
    // the rag hanging out of the neck
    const lit = it.st && it.st.lit;
    part(ctx, vol(ctx, -0.05, 0.03, lit ? '#6d5a40' : '#d8cdb0', 0.2), [[0.186, 0.02], [0.212, 0.032], [0.248, 0.018], [0.244, -0.026], [0.228, -0.052], [0.214, -0.04], [0.205, -0.018], [0.186, -0.018]], 'rgba(0,0,0,0.3)', 0.0018);
    for (const [x0, y0, x1, y1] of [[0.2, 0.02, 0.235, -0.04], [0.215, 0.026, 0.242, -0.01]]) line(ctx, x0, y0, x1, y1, 'rgba(0,0,0,0.18)', 0.002);
    fillCircle(ctx, 0.225, -0.005, 0.008, 'rgba(120,80,30,0.3)');
  };
})();

/* ============================================================ FLASHBANG (M84-style stun grenade) */
defItem({
  id: 'flashbang', name: 'Flashbang', desc: 'Pull the pin: 1.5 s later a blinding flash and a deafening bang. Anyone who sees it is stunned.', cat: 'explosives', mat: 'metal', mass: 0.45, bullet: true,
  fix: [{ box: [0.038, 0.07, 0, -0.015] }, { box: [0.02, 0.018, 0, 0.073] }],
  bb: [-0.07, -0.095, 0.06, 0.105],
  activate(it) {
    fuseItem(it, 1.5, (x, y) => {
      Sound.play('bang', 1);
      Combat.explode(x, y, { r: 1.3, power: 12, dmg: 4 });
      addP({ type: 'flash', x, y, life: 0.18, size: 3.5 });
      G.lights.push({ x, y, r: 16, col: '255,255,255', a: 1.8, life: 0.45, max: 0.45 });
      smoke(x, y, 10, 0.25, 'rgba(200,200,205,', 2.5, 0, 0.4);
      const cd = Math.hypot(x - Cam.x, y - Cam.y);
      G.whiteout = Math.max(G.whiteout || 0, clamp(2.2 - cd / 10, 0, 2.2));
      for (const dm of G.dummies) {
        if (!dm.alive || dm.parts.head.detached) continue;
        const hp = dm.parts.head.body.getPosition(), dd = Math.hypot(hp.x - x, hp.y - y);
        if (dd > 10) continue;
        const wall = rayFirst(v2(x, y), hp, (fx) => { const b = fx.getBody(), u = b.getUserData(); return !(u && u.ent === dm) && (b.isStatic() || b.getMass() > 20); });
        if (wall) continue;
        const s = 6 * (1 - dd / 12);
        dm.stun = Math.max(dm.stun, s);
        dm.pain += 12;
        dm.log('Blinded and deafened by a flashbang');
      }
    });
  },
  update(it) { if (it.st.armed && !it.st.spoon) { it.st.spoon = true; const p = it.wp(0.04, 0.08); addP({ type: 'debris', x: p.x, y: p.y, vx: rand(-1, 1), vy: 3, life: 3, size: 0.05, color: '#6b7158', rot: 0, w: 20 }); } },
  draw(ctx, it) {
    const OD = '#5a6142';
    // perforated body: rows of slots, narrower toward the edges of the cylinder
    fillRR(ctx, -0.038, -0.085, 0.076, 0.14, 0.004, upCyl(ctx, -0.038, 0.038, OD), 'rgba(0,0,0,0.5)', 0.0025);
    for (const y of [-0.062, -0.032, -0.002, 0.028]) for (const th of [-1.1, -0.4, 0.3, 1.0]) {
      const cx = Math.sin(th) * 0.038, w = 0.016 * Math.cos(th);
      fillRR(ctx, cx - w / 2, y - 0.009, w, 0.018, 0.002, '#101110', 'rgba(255,255,255,0.08)', 0.001);
    }
    // end caps
    fillRR(ctx, -0.04, 0.048, 0.08, 0.012, 0.003, upCyl(ctx, -0.04, 0.04, '#474d35'), 'rgba(0,0,0,0.5)', 0.0018);
    fillRR(ctx, -0.04, -0.092, 0.08, 0.012, 0.003, upCyl(ctx, -0.04, 0.04, '#474d35'), 'rgba(0,0,0,0.5)', 0.0018);
    txt(ctx, 'M84', -0.016, -0.077, 0.011, 'rgba(235,235,225,0.8)');
    // fuze
    bar(ctx, -0.014, 0.06, 0.014, 0.068, '#3c4130', 0.3, 0.002);
    box(ctx, -0.02, 0.066, 0.02, 0.092, '#6a6f5a', 0.3, 0.004);
    if (!(it.st && it.st.armed)) {
      strip(ctx, [-0.008, 0.095, 0.024, 0.095, 0.044, 0.06, 0.044, -0.03], 0.008, '#6b7158');
      line(ctx, -0.03, 0.082, 0.014, 0.082, '#b9bec4', 0.003);
      ctx.strokeStyle = '#b9bec4'; ctx.lineWidth = 0.0035; ctx.beginPath(); ctx.ellipse(-0.042, 0.076, 0.01, 0.022, 0.25, 0, TAU); ctx.stroke();
    }
  },
});

/* ============================================================ CLAYMORE, side-on: thin slab on scissor legs */
(function () {
  const d = ITEM.claymore;
  d.minY = 0.19;
  d.fix = [{ box: [0.03, 0.055, 0, 0.005] }, { poly: [[-0.065, -0.185], [0.065, -0.185], [0.025, -0.05], [-0.025, -0.05]], density: 3 }];
  d.bb = [-0.08, -0.19, 0.08, 0.095];
  d.lightFx = function (it) { if (it.st.armed && G.time > it.st.armed && Math.floor(G.time * 2) % 2) { const q = it.wp(-0.01, 0.075); addLight(q.x, q.y, 0.2, '255,60,40', 0.7); } };
  d.draw = function (ctx, it) {
    const OD = '#565e3c';
    // scissor legs: an inverted V from the hinge under the body, spiked feet
    for (const s of [-1, 1]) {
      strip(ctx, [0.0, -0.048, s * 0.058, -0.178], 0.009, '#2f3424');
      part(ctx, '#23271b', [[s * 0.05, -0.176], [s * 0.07, -0.176], [s * 0.062, -0.19]], null);
    }
    pin(ctx, 0.0, -0.05, 0.005, '#4a4f3c');
    // body (end view of the curved case: front face to +x)
    part(ctx, vol(ctx, -0.05, 0.06, OD, 0.22), [[-0.028, -0.05], [0.028, -0.05], [0.032, -0.042], [0.034, 0.052], [0.028, 0.06], [-0.028, 0.06], [-0.032, 0.052], [-0.032, -0.042]], 'rgba(0,0,0,0.5)', 0.0025);
    line(ctx, 0.03, -0.04, 0.03, 0.05, 'rgba(255,255,255,0.15)', 0.002);
    seam(ctx, [-0.026, -0.04, -0.026, 0.05], 'rgba(0,0,0,0.3)', 0.0018);
    seam(ctx, [-0.03, 0.0, 0.032, 0.0], 'rgba(0,0,0,0.2)', 0.0015);
    // detonator wells and the slit sight on top
    for (const x of [-0.014, 0.012]) box(ctx, x - 0.007, 0.06, x + 0.007, 0.074, '#4a5133', 0.25, 0.002);
    part(ctx, vol(ctx, 0.06, 0.092, '#3e4630', 0.25), [[-0.004, 0.06], [0.004, 0.06], [0.003, 0.092], [-0.003, 0.092]]);
    if (it.st && it.st.armed) {
      curveWire(ctx, -0.014, 0.074, -0.05, 0.09, -0.07, 0.0, '#2c2f28', 0.004);
    }
  };
})();

/* the flare in flight: red cartridge body, burning head */
ITEM.flare.draw = function (ctx) {
  bar(ctx, -0.04, -0.014, 0.022, 0.014, '#b8322a', 0.35, 0.004);
  bar(ctx, -0.045, -0.016, -0.034, 0.016, '#a8874a', 0.3, 0.002);
  fillCircle(ctx, 0.03, 0, 0.016, 'rgba(255,200,180,0.95)');
  fillCircle(ctx, 0.03, 0, 0.009, '#fff');
};

/* fuel pump belongs with the building parts */
if (ITEM.fuelpump) ITEM.fuelpump.cat = 'parts';
