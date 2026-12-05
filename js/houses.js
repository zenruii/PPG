'use strict';
/* ============================================================
   Buildings from universal parts
   The same handful of parametric parts builds every structure:
     bwall    a wall section of any height, in brick, render, concrete,
              stone, timber or clapboard (inside face plastered)
     bslab    a floor/roof slab with a floor finish on top and a ceiling
     bwin     a window filling a gap in a wall
     bdoor    a door hung in a gap in a wall
     broof    a roof slope: rafter, battens and tiles / sheet / shingles
     bback    the back wall of a room: wallpaper, skirting, windows,
              pictures, kitchens, fireplaces... (background, no collision)
     bbeam    steel or timber beam / column / post
     bstairs, brail, bchimney, bsign
   A house is just these parts placed on a 3 m storey grid and welded.
   ============================================================ */

const BSTYLE = {
  brick:    { mat: 'stone', dens: 430, hp: 150, frag: 'brickbit', step: 0.34, dust: '#8a4a36', blast: 4, col: '#8f4a35' },
  plaster:  { mat: 'stone', dens: 430, hp: 150, frag: 'brickbit', step: 0.34, dust: '#b7ab98', blast: 4, col: '#d8cdb6' },
  concrete: { mat: 'stone', dens: 560, hp: 230, frag: 'rubble', step: 0.42, dust: '#7a7670', blast: 3.2, col: '#7a7d80' },
  stone:    { mat: 'stone', dens: 600, hp: 220, frag: 'rubble', step: 0.42, dust: '#8c867a', blast: 3.4, col: '#8c867a' },
  timber:   { mat: 'wood', dens: 170, hp: 70, frag: 'plankbit', step: 0.6, dust: '#8a6440', smoke: 'rgba(150,130,100,', blast: 5, flam: true, col: '#8a5a36' },
  siding:   { mat: 'wood', dens: 190, hp: 80, frag: 'plankbit', step: 0.6, dust: '#8a6440', smoke: 'rgba(150,130,100,', blast: 5, flam: true, col: '#5f7f96' },
  steel:    { mat: 'metal', dens: 700, hp: 450, frag: 'beamhalf', step: 1.25, dust: '#666', blast: 3.5, shot: 0.08, col: '#7a6452' },
};
const PLASTER_IN = '#e6dfd0';

/* hit points, burning and how a part breaks up, scaled to its size */
function bInit(it, p, w, h, style) {
  const S = BSTYLE[style] || BSTYLE.brick;
  const ud = it.body.getUserData();
  if (S.flam) ud.flammable = true;
  it.bb = [-w / 2, -h / 2, w / 2, h / 2];
  const long = Math.max(w, h), alongY = h > w;
  const n = clamp(Math.round(long / S.step), 2, 9);
  const frags = [];
  for (let i = 0; i < n; i++) {
    const t = -long / 2 + long * (i + 0.5) / n;
    frags.push([S.frag, alongY ? 0 : t, alongY ? t : 0, S.frag === 'plankbit' || S.frag === 'beamhalf' ? (alongY ? 1.57 : 0) : 0]);
  }
  const area = Math.min(long, 2.2) * Math.max(Math.min(w, h), 0.2) / 0.25;
  partBreaks(it, p.hp || S.hp * (0.5 + area * 0.5), frags, { dust: S.dust, smoke: S.smoke, blastMul: S.blast, shotMul: S.shot });
}

/* ================================================================ wall */
defComp('bwall', {
  building: true, matOf: (p) => BSTYLE[p.style].mat,
  defaults: { h: 3, t: 0.25, style: 'brick' },
  z: () => 9,
  fix: (p) => [{ box: [p.t / 2, p.h / 2] }],
  mass: (p) => p.h * p.t * BSTYLE[p.style].dens,
  init(it, p) { bInit(it, p, p.t, p.h, p.style); },
  draw(ctx, p, it) { drawWallSection(ctx, p, -p.t / 2, -p.h / 2, p.t / 2, p.h / 2); partCracks(ctx, it, -p.t / 2, -p.h / 2, p.t / 2, p.h / 2); },
});
/* a wall in section; local +x is the inside face */
function drawWallSection(ctx, p, x0, y0, x1, y1) {
  const S = BSTYLE[p.style], col = p.paint || S.col, seed = p.seed || 3;
  const skin = p.inside === false ? 0 : 0.028, xi = x1 - skin;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
  switch (p.style) {
    case 'brick': case 'plaster': {
      const bc = p.style === 'plaster' ? '#8a5040' : col;
      ctx.fillStyle = '#4a3a33'; ctx.fillRect(x0, y0, xi - x0, y1 - y0);
      let row = 0;
      for (let y = y0; y < y1; y += 0.09, row++) {
        const mid = (x0 + xi) / 2 + (row % 2 ? 0.03 : -0.03);
        for (const [a, b] of [[x0, mid], [mid, xi]]) {
          ctx.fillStyle = shade(bc, (hash(row * 3 + (a === x0 ? 0 : 1), seed) - 0.5) * 0.25);
          ctx.fillRect(a + 0.006, y + 0.008, b - a - 0.012, 0.074);
        }
      }
      if (p.style === 'plaster') {
        // render on the outside face
        ctx.fillStyle = col; ctx.fillRect(x0, y0, 0.035, y1 - y0);
        ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x0 + 0.03, y0, 0.006, y1 - y0);
      }
      break;
    }
    case 'concrete': conc(ctx, x0, y0, xi, y1, col); break;
    case 'stone': {
      ctx.fillStyle = '#4b463f'; ctx.fillRect(x0, y0, xi - x0, y1 - y0);
      let y = y0, i = 0;
      while (y < y1) {
        const h = 0.14 + hash(i, seed) * 0.12;
        const split = lerp(x0, xi, 0.3 + hash(i, seed + 1) * 0.4);
        fillRR(ctx, x0 + 0.01, y + 0.01, split - x0 - 0.02, h - 0.02, 0.025, shade(col, (hash(i, 4) - 0.5) * 0.3));
        fillRR(ctx, split + 0.01, y + 0.01, xi - split - 0.02, h - 0.02, 0.025, shade(col, (hash(i, 5) - 0.5) * 0.3));
        y += h; i++;
      }
      break;
    }
    case 'timber': boards(ctx, x0, y0, xi, y1, col, true); break;
    case 'siding': {
      // stud with insulation, sheathing, then lapped clapboards outside
      ctx.fillStyle = '#d9c38a'; ctx.fillRect(x0, y0, xi - x0, y1 - y0);
      for (let y = y0; y < y1; y += 0.08) { ctx.strokeStyle = 'rgba(160,120,40,0.35)'; ctx.lineWidth = 0.008; ctx.beginPath(); ctx.moveTo(x0 + 0.06, y); ctx.lineTo(xi - 0.02, y + 0.04); ctx.lineTo(x0 + 0.06, y + 0.08); ctx.stroke(); }
      ctx.fillStyle = '#8a6440'; ctx.fillRect(x0 + 0.045, y0, 0.018, y1 - y0);
      for (let y = y0; y < y1; y += 0.14) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + 0.045, y); ctx.lineTo(x0 + 0.045, y + 0.14); ctx.lineTo(x0 + 0.012, y + 0.14); ctx.closePath(); ctx.fill(); line(ctx, x0, y, x0 + 0.045, y, 'rgba(0,0,0,0.4)', 0.008); }
      break;
    }
    case 'steel': ctx.fillStyle = col; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); break;
  }
  if (skin) {
    ctx.fillStyle = p.wallIn || PLASTER_IN; ctx.fillRect(xi, y0, skin, y1 - y0);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(xi, y0, 0.006, y1 - y0);
    if (p.skirt !== false) fillRR(ctx, xi - 0.004, y0, skin + 0.004, Math.min(0.12, y1 - y0), 0, p.skirtCol || '#f2efe8');
  }
  ctx.restore();
  // shading: a wall section reads as solid with a lit top and shadowed foot
  const g = ctx.createLinearGradient(0, y1, 0, y0);
  g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(0.15, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  frame(ctx, x0, y0, x1, y1);
}

/* ================================================================ slab */
const FLOOR_COL = { boards: '#9a6c45', tiles: '#d8d2c4', carpet: '#6b3f48', lino: '#c9c3b2', concrete: '#8e9195', none: null };
defComp('bslab', {
  building: true, matOf: (p) => p.style === 'timber' ? 'wood' : 'stone',
  defaults: { w: 2, t: 0.25, style: 'concrete', floor: 'boards', ceiling: true },
  z: () => 9,
  fix: (p) => [{ box: [p.w / 2, p.t / 2] }],
  mass: (p) => p.w * p.t * (p.style === 'timber' ? 240 : 520),
  init(it, p) { bInit(it, p, p.w, p.t, p.style === 'timber' ? 'timber' : 'concrete'); },
  draw(ctx, p, it) { drawSlab(ctx, p); partCracks(ctx, it, -p.w / 2, -p.t / 2, p.w / 2, p.t / 2); },
});
function drawSlab(ctx, p) {
  const x0 = -p.w / 2, x1 = p.w / 2, y0 = -p.t / 2, y1 = p.t / 2, seed = p.seed || 1;
  const fin = p.floor && p.floor !== 'none' ? 0.035 : 0, cei = p.ceiling ? 0.025 : 0;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, p.w, p.t); ctx.clip();
  if (p.style === 'timber') {
    // joists in section between the boards and the ceiling
    ctx.fillStyle = '#2c241c'; ctx.fillRect(x0, y0, p.w, p.t);
    for (let x = x0 + 0.2; x < x1; x += 0.45) { fillRR(ctx, x - 0.035, y0 + cei, 0.07, p.t - cei - fin - 0.02, 0, '#8a6440'); line(ctx, x - 0.02, y0 + cei + 0.02, x - 0.02, y1 - fin - 0.04, 'rgba(40,20,8,0.3)', 0.006); }
    ctx.fillStyle = '#7a5a3a'; ctx.fillRect(x0, y1 - fin - 0.022, p.w, 0.022);
  } else if (p.style === 'foundation') {
    conc(ctx, x0, y0, x1, y1, '#6f7275');
    ctx.fillStyle = '#1d1e20'; ctx.fillRect(x0, y1 - fin - 0.02, p.w, 0.012);   // damp-proof course
  } else if (p.style === 'canopy') {
    ctx.fillStyle = '#e8e8e4'; ctx.fillRect(x0, y0, p.w, p.t);
    ctx.fillStyle = p.stripe || '#c42b28'; ctx.fillRect(x0, y0 + p.t * 0.35, p.w, p.t * 0.3);
    ctx.fillStyle = '#f2c230'; ctx.fillRect(x0, y0 + p.t * 0.3, p.w, p.t * 0.05);
    for (let x = x0 + 0.3; x < x1; x += 0.6) fillRR(ctx, x - 0.1, y0, 0.2, 0.03, 0.01, 'rgba(255,250,220,0.9)');
  } else {
    conc(ctx, x0, y0, x1, y1, p.paint || '#7a7d80');
    for (let x = x0 + 0.1; x < x1; x += 0.2) fillCircle(ctx, x, y0 + cei + 0.05, 0.01, 'rgba(60,40,30,0.5)');   // rebar
  }
  if (fin) {
    const fy = y1 - fin, fc = p.floorCol || FLOOR_COL[p.floor];
    ctx.fillStyle = fc; ctx.fillRect(x0, fy, p.w, fin);
    if (p.floor === 'boards') { let x = x0, i = 0; while (x < x1) { const L = 0.5 + hash(i, seed) * 0.8; ctx.fillStyle = shade(fc, (hash(i, seed + 2) - 0.5) * 0.25); ctx.fillRect(x, fy, L - 0.008, fin); x += L; i++; } line(ctx, x0, y1 - 0.004, x1, y1 - 0.004, 'rgba(255,255,255,0.18)', 0.006); }
    else if (p.floor === 'tiles') { for (let x = x0; x < x1; x += 0.3) line(ctx, x, fy, x, y1, 'rgba(0,0,0,0.25)', 0.006); }
    else if (p.floor === 'carpet') { ctx.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < p.w * 12; i++) ctx.fillRect(x0 + hash(i, 3) * p.w, fy + hash(i, 4) * fin, 0.02, 0.006); }
    else if (p.floor === 'lino') { for (let x = x0; x < x1; x += 0.25) ctx.fillRect(x, fy, 0.125, fin), ctx.fillStyle = 'rgba(0,0,0,0.1)'; }
  }
  if (cei) {
    ctx.fillStyle = p.ceilCol || '#efebe2'; ctx.fillRect(x0, y0, p.w, cei);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x0, y0 + cei, p.w, 0.006);
  }
  ctx.restore();
  if (p.style === 'canopy' && p.text) {
    ctx.save(); ctx.scale(1, -1); ctx.fillStyle = '#fff'; ctx.font = `bold ${p.t * 0.26}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(p.text, 0, -(y0 + p.t * 0.5)); ctx.restore();
  }
  frame(ctx, x0, y0, x1, y1);
}

/* ================================================================ window */
defComp('bwin', {
  building: true, mat: 'glass',
  defaults: { h: 1.3, t: 0.25, frame: '#efebe2', style: 'sash', curtain: null },
  z: () => 9,
  fix: (p) => [{ box: [p.t / 2, p.h / 2] }],
  mass: (p) => p.h * (p.style === 'shop' ? 40 : 30),
  init(it, p) {
    it.bb = [-p.t / 2, -p.h / 2, p.t / 2, p.h / 2];
    const ud = it.body.getUserData();
    ud.noStain = true;
    const n = Math.round(4 + p.h * 3);
    ud.onShot = () => shatterGlass(it, it.body, n);
    ud.onBlast = (b, k) => { if (k > 0.04) shatterGlass(it, it.body, n); };
    ud.onImpact = (b, dv) => { if (dv > 4) shatterGlass(it, b, n); };
  },
  draw(ctx, p) {
    const t = p.t, h = p.h, x0 = -t / 2, x1 = t / 2, y0 = -h / 2, y1 = h / 2, fr = p.frame;
    // reveal: the plastered sides of the opening
    fillRR(ctx, x0, y0, t, h, 0, 'rgba(225,220,208,0.25)');
    // frame head and sill; the sill sticks out on the outside with a drip
    fillRR(ctx, x0 - 0.06, y0 - 0.02, t * 0.55 + 0.06, 0.05, 0.01, '#d6d0c2', 'rgba(0,0,0,0.5)', 0.008);
    fillRR(ctx, x1 - 0.05, y0, 0.07, 0.03, 0.005, fr, 'rgba(0,0,0,0.4)', 0.006);   // inside board
    fillRR(ctx, x0, y1 - 0.05, t, 0.05, 0, '#cfc8b8', 'rgba(0,0,0,0.4)', 0.006);
    // the sashes, seen edge on: frames and double glazing
    const gx = -0.03;
    fillRR(ctx, gx - 0.045, y0 + 0.03, 0.09, h - 0.08, 0.01, fr, 'rgba(0,0,0,0.55)', 0.01);
    ctx.fillStyle = 'rgba(150,200,232,0.55)'; ctx.fillRect(gx - 0.025, y0 + 0.07, 0.016, h - 0.16); ctx.fillRect(gx + 0.009, y0 + 0.07, 0.016, h - 0.16);
    line(ctx, gx - 0.017, y1 - 0.25, gx - 0.017, y1 - 0.45, 'rgba(255,255,255,0.8)', 0.006);
    if (p.style === 'sash') fillRR(ctx, gx - 0.05, -0.02, 0.1, 0.04, 0.005, fr, 'rgba(0,0,0,0.5)', 0.006);
    if (p.style === 'shop') for (const y of [y0 + 0.3, y1 - 0.25]) fillRR(ctx, gx - 0.05, y, 0.1, 0.03, 0.005, '#3a3d42');
    // curtains bunched on the inside
    if (p.curtain) { for (const y of [y1 - 0.06]) { fillRR(ctx, x1 - 0.055, y - h * 0.86, 0.05, h * 0.86, 0.02, p.curtain, 'rgba(0,0,0,0.35)', 0.006); for (let k = 0; k < 4; k++) line(ctx, x1 - 0.05 + k * 0.012, y - 0.02, x1 - 0.05 + k * 0.012, y - h * 0.84, 'rgba(0,0,0,0.2)', 0.004); } line(ctx, x1 - 0.06, y1 - 0.06, x1, y1 - 0.06, '#9a8a6a', 0.012); }
  },
});

/* ================================================================ door */
defComp('bdoor', {
  building: false, joint: 'none', matOf: (p) => p.style === 'steel' ? 'metal' : 'wood',
  defaults: { h: 2.1, t: 0.07, style: 'panel', paint: '#7a5232' },
  z: () => 8.5,
  fix: (p) => [{ box: [p.t / 2, p.h / 2] }],
  mass: (p) => p.style === 'steel' ? 90 : p.style === 'barn' ? 60 : 28,
  init(it, p) {
    if (p.style !== 'steel') it.body.getUserData().flammable = true;
    breakable(it, p.style === 'steel' ? 400 : p.style === 'barn' ? 110 : 70, p.style === 'steel' ? 0 : 3);
    if (p.style === 'glazed') { const ud = it.body.getUserData(), sh = ud.onShot; ud.onShot = (b, pt, d) => { it.st.glass = true; sh(b, pt, d); }; }
  },
  draw(ctx, p, it) {
    const t = p.t, h = p.h, x0 = -t / 2, y0 = -h / 2, col = p.paint;
    fillRR(ctx, x0, y0, t, h, 0.008, col, 'rgba(0,0,0,0.6)', 0.01);
    if (p.style === 'panel') { for (const [a, b] of [[y0 + 0.12, y0 + h * 0.45], [y0 + h * 0.52, h / 2 - 0.12]]) fillRR(ctx, x0 + 0.015, a, t - 0.03, b - a, 0.005, shade(col, -0.12)); }
    if (p.style === 'glazed') { fillRR(ctx, x0 + 0.015, y0 + h * 0.45, t - 0.03, h * 0.45, 0.005, it && it.st && it.st.glass ? '#1d1f22' : 'rgba(150,200,232,0.6)'); }
    if (p.style === 'barn') { for (let y = y0 + 0.08; y < h / 2; y += 0.14) line(ctx, x0, y, x0 + t, y, 'rgba(30,10,6,0.4)', 0.006); fillRR(ctx, x0 - 0.01, y0 + 0.1, t + 0.02, 0.06, 0, '#f1ece2'); fillRR(ctx, x0 - 0.01, h / 2 - 0.16, t + 0.02, 0.06, 0, '#f1ece2'); }
    if (p.style === 'steel') { for (let y = y0 + 0.1; y < h / 2; y += 0.2) fillCircle(ctx, 0, y, 0.01, 'rgba(0,0,0,0.5)'); fillRR(ctx, x0 + 0.01, -0.3, t - 0.02, 0.08, 0.005, 'rgba(0,0,0,0.4)'); }
    // handle on both faces
    fillCircle(ctx, t / 2 + 0.012, -0.05, 0.022, '#c9a14a', 'rgba(0,0,0,0.5)', 0.006);
    fillCircle(ctx, -t / 2 - 0.012, -0.05, 0.022, '#c9a14a', 'rgba(0,0,0,0.5)', 0.006);
  },
});

/* ================================================================ roof */
defComp('broof', {
  building: true, matOf: (p) => p.style === 'metal' ? 'metal' : 'wood',
  defaults: { len: 2.6, t: 0.2, style: 'tiles', paint: '#8a3f2c', gutter: false, ridge: false },
  z: () => 9.5,
  fix: (p) => [{ box: [p.len / 2, p.t / 2] }],
  mass: (p) => p.len * (p.style === 'metal' ? 22 : 30),
  init(it, p) { bInit(it, p, p.len, p.t, p.style === 'metal' ? 'steel' : 'timber'); if (p.style === 'metal') it.body.getUserData().flammable = false; },
  draw(ctx, p, it) { drawRoof(ctx, p); partCracks(ctx, it, -p.len / 2, -p.t / 2, p.len / 2, p.t / 2); },
});
function drawRoof(ctx, p) {
  const L = p.len, t = p.t, x0 = -L / 2, x1 = L / 2, y0 = -t / 2, y1 = t / 2, col = p.paint;
  // rafter with grain, battens on top
  fillRR(ctx, x0, y0, L, t * 0.5, 0, '#8a6440', 'rgba(0,0,0,0.45)', 0.008);
  line(ctx, x0, y0 + t * 0.18, x1, y0 + t * 0.2, 'rgba(40,20,8,0.3)', 0.006);
  line(ctx, x0, y0 + t * 0.34, x1, y0 + t * 0.33, 'rgba(40,20,8,0.25)', 0.006);
  if (p.under) fillRR(ctx, x0, y0 - 0.02, L, 0.02, 0, p.under);
  const ty = y0 + t * 0.5;
  if (p.style === 'metal') {
    ctx.fillStyle = col; ctx.fillRect(x0, ty, L, t * 0.22);
    ctx.strokeStyle = shade(col, 0.25); ctx.lineWidth = 0.014; ctx.beginPath();
    for (let x = x0; x <= x1; x += 0.02) { const yy = ty + t * 0.22 + Math.sin(x * 40) * 0.012; x === x0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
    ctx.stroke();
    for (let x = x0 + 0.3; x < x1; x += 0.6) fillCircle(ctx, x, ty + t * 0.2, 0.012, 'rgba(0,0,0,0.5)');
  } else {
    for (let x = x0 + 0.1; x < x1; x += 0.32) fillRR(ctx, x, ty, 0.05, t * 0.12, 0, '#6a4a2c');
    // overlapping courses: each tile laps the one below it
    const step = p.style === 'shingles' ? 0.2 : 0.28, th = p.style === 'shingles' ? t * 0.22 : t * 0.36;
    for (let x = x0, i = 0; x < x1; x += step, i++) {
      const c = shade(col, (hash(i, p.seed || 7) - 0.5) * 0.18);
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(x - 0.02, ty + 0.01); ctx.lineTo(x + step + 0.01, ty + 0.02); ctx.quadraticCurveTo(x + step * 0.9, ty + th, x + step * 0.55, ty + th * 1.02); ctx.lineTo(x - 0.03, ty + th * 0.7); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.008; ctx.stroke();
      line(ctx, x + step * 0.1, ty + th * 0.75, x + step * 0.5, ty + th * 0.92, 'rgba(255,255,255,0.14)', 0.006);
    }
  }
  if (p.gutter) {
    // fascia board and a half-round gutter at the eave (local -x end)
    fillRR(ctx, x0 - 0.03, y0 - 0.12, 0.04, t + 0.08, 0, '#e9e6de', 'rgba(0,0,0,0.5)', 0.008);
    ctx.beginPath(); ctx.arc(x0 - 0.09, y0 + 0.02, 0.06, Math.PI * 0.05, Math.PI * 1.05, true); ctx.strokeStyle = '#6d7277'; ctx.lineWidth = 0.02; ctx.stroke();
  }
  if (p.ridge) fillRR(ctx, x1 - 0.12, ty, 0.22, t * 0.62, 0.06, shade(col, -0.15), 'rgba(0,0,0,0.5)', 0.008);
}

/* ================================================================ back wall */
defComp('bback', {
  building: true, mat: 'stone',
  defaults: { w: 4, h: 3, style: 'paper', col: '#c9b98f', col2: '#b8a678', deco: [] },
  layer: () => 'inner',
  z: (p) => p.z || 3,
  fix: (p) => [{ poly: ccw(p.pts || vbox(-p.w / 2, -p.h / 2, p.w / 2, p.h / 2)) }],
  mass: (p) => { const b = p.pts ? polyBounds(p.pts) : [0, 0, p.w, p.h]; return (b[2] - b[0]) * (b[3] - b[1]) * 4; },
  init(it) { it.st.t0 = G.time; const q = it.body.getPosition(); it.st.a0 = it.body.getAngle(); it.st.y0 = q.y; },
  update(it) {
    // a back wall hangs off the structure it was welded to; once that is gone, or the
    // part it hangs from is knocked askew, the wall behind the room crumbles away
    if (G.steps % 15 || it.body.isStatic()) return;
    const b = it.body;
    const held = G.welds.some((w) => !w.j._dead && (w.a === b || w.b === b));
    const askew = Math.abs(b.getAngle() - it.st.a0) > 0.3 || it.st.y0 - b.getPosition().y > 0.8;
    if (held && !askew) { it.st.held = true; return; }
    if (!held && !it.st.held && G.time - it.st.t0 < 1.2) { setAnchored(it, true); return; }
    unweld(b);
    const [x0, y0, x1, y1] = polyBounds(it.p.pts || vbox(-it.p.w / 2, -it.p.h / 2, it.p.w / 2, it.p.h / 2));
    for (let i = 0; i < 6; i++) { const q = it.wp(lerp(x0, x1, Math.random()), lerp(y0, y1, Math.random())); smoke(q.x, q.y, 2, 0.3, 'rgba(120,116,110,', 2); }
    it.remove();
  },
  draw(ctx, p, it) { drawBackWall(ctx, p, it); },
});
function drawBackWall(ctx, p, it) {
  const pts = p.pts || vbox(-p.w / 2, -p.h / 2, p.w / 2, p.h / 2);
  const [x0, y0, x1, y1] = polyBounds(pts), W = x1 - x0, H = y1 - y0, seed = p.seed || 2;
  const flat = flatPts(pts);
  ctx.save(); polyPath(ctx, flat); ctx.clip();
  ctx.fillStyle = p.col; ctx.fillRect(x0, y0, W, H);
  switch (p.style) {
    case 'paper': for (let x = x0; x < x1; x += 0.36) { ctx.fillStyle = p.col2; ctx.fillRect(x, y0, 0.18, H); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x + 0.18, y0, 0.02, H); } break;
    case 'damask': for (let x = x0 + 0.2, i = 0; x < x1; x += 0.4, i++) for (let y = y0 + (i % 2) * 0.25 + 0.2; y < y1; y += 0.5) { ctx.fillStyle = p.col2; ctx.beginPath(); ctx.moveTo(x, y - 0.12); ctx.quadraticCurveTo(x + 0.1, y, x, y + 0.12); ctx.quadraticCurveTo(x - 0.1, y, x, y - 0.12); ctx.fill(); fillCircle(ctx, x, y, 0.025, p.col); } break;
    case 'paint': ctx.fillStyle = 'rgba(0,0,0,0.03)'; for (let i = 0; i < W * H * 3; i++) ctx.fillRect(x0 + hash(i, seed) * W, y0 + hash(i, seed + 1) * H, 0.08, 0.03); break;
    case 'tiles': for (let x = x0; x < x1; x += 0.2) line(ctx, x, y0, x, y1, 'rgba(0,0,0,0.12)', 0.008); for (let y = y0; y < y1; y += 0.2) line(ctx, x0, y, x1, y, 'rgba(0,0,0,0.12)', 0.008); break;
    case 'brick': { let row = 0; for (let y = y0; y < y1; y += 0.09, row++) for (let x = x0 - (row % 2) * 0.11; x < x1; x += 0.22) { ctx.fillStyle = shade(p.col, (hash(row * 31 + Math.round(x * 9), seed) - 0.5) * 0.25); ctx.fillRect(x + 0.006, y + 0.008, 0.208, 0.074); } ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#4a3a33'; ctx.fillRect(x0, y0, W, H); ctx.globalCompositeOperation = 'source-over'; break; }
    case 'planks': for (let x = x0, i = 0; x < x1; x += 0.2, i++) { ctx.fillStyle = shade(p.col, (hash(i, seed) - 0.5) * 0.2); ctx.fillRect(x, y0, 0.19, H); line(ctx, x + 0.19, y0, x + 0.19, y1, 'rgba(0,0,0,0.35)', 0.01); } grainPoly(ctx, flat, 'rgba(40,20,8,0.18)', 0.05); break;
    case 'concrete': conc(ctx, x0, y0, x1, y1, p.col); for (let x = x0 + 1.2; x < x1; x += 1.2) line(ctx, x, y0, x, y1, 'rgba(0,0,0,0.12)', 0.01); break;
    case 'attic': {
      for (let x = x0, i = 0; x < x1; x += 0.16, i++) { ctx.fillStyle = shade(p.col, (hash(i, seed) - 0.5) * 0.2); ctx.fillRect(x, y0, 0.15, H); }
      // purlin and a king post under the ridge
      const cx = (x0 + x1) / 2;
      fillRR(ctx, cx - 0.06, y0, 0.12, H, 0, '#6a4a2c', 'rgba(0,0,0,0.4)', 0.008);
      fillRR(ctx, x0, y0 + H * 0.45, W, 0.1, 0, '#6a4a2c', 'rgba(0,0,0,0.4)', 0.008);
      break;
    }
    case 'lattice': {
      ctx.clearRect(x0, y0, W, H);
      ctx.fillStyle = 'rgba(0,0,0,0)'; ctx.fillRect(x0, y0, W, H);
      const bays = Math.max(1, Math.round(H / (W * 0.9)));
      for (let i = 0; i < bays; i++) { const a = y0 + H * i / bays, b = y0 + H * (i + 1) / bays; line(ctx, x0, a, x1, b, p.col, 0.1); line(ctx, x1, a, x0, b, p.col, 0.1); line(ctx, x0, a, x1, b, 'rgba(0,0,0,0.3)', 0.012); }
      break;
    }
  }
  for (const d of p.deco || []) drawBackDeco(ctx, d, p, it);
  if (p.style !== 'lattice') {
    // soft shadows into the corners and under the ceiling
    const gy = ctx.createLinearGradient(0, y1, 0, y0);
    gy.addColorStop(0, 'rgba(0,0,0,0.32)'); gy.addColorStop(0.12, 'rgba(0,0,0,0.05)'); gy.addColorStop(0.85, 'rgba(0,0,0,0.04)'); gy.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = gy; ctx.fillRect(x0, y0, W, H);
    for (const [a, b] of [[x0, x0 + 0.35], [x1, x1 - 0.35]]) { const gx = ctx.createLinearGradient(a, 0, b, 0); gx.addColorStop(0, 'rgba(0,0,0,0.25)'); gx.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gx; ctx.fillRect(Math.min(a, b), y0, 0.35, H); }
    if (p.skirt !== false && p.style !== 'attic' && p.style !== 'concrete' && p.style !== 'planks') { fillRR(ctx, x0, y0, W, 0.12, 0, p.skirtCol || '#f2efe8'); line(ctx, x0, y0 + 0.12, x1, y0 + 0.12, 'rgba(0,0,0,0.2)', 0.008); }
    if (p.cornice) fillRR(ctx, x0, y1 - 0.08, W, 0.08, 0, '#f2efe8');
    if (p.dado) { line(ctx, x0, y0 + p.dado, x1, y0 + p.dado, '#f2efe8', 0.04); line(ctx, x0, y0 + p.dado - 0.02, x1, y0 + p.dado - 0.02, 'rgba(0,0,0,0.15)', 0.008); }
  }
  // dim: the back wall sits behind everything, so it is knocked back a little
  if (p.style !== 'lattice') { ctx.fillStyle = 'rgba(8,10,14,0.22)'; ctx.fillRect(x0, y0, W, H); }
  ctx.restore();
}
/* furniture and fittings painted on a back wall (local coordinates, y = 0 at the wall's centre) */
function drawBackDeco(ctx, d, p, it) {
  const sy = it && it.sy < 0 ? -1 : 1;
  const txt = (s, x, y, size, col, font) => { ctx.save(); ctx.translate(x, y); ctx.scale(sy, -1); ctx.fillStyle = col; ctx.font = `${font || 'bold'} ${size}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, 0, 0); ctx.restore(); };
  switch (d.t) {
    case 'win': {
      const { x, y, w, h } = d;
      fillRR(ctx, x - w / 2 - 0.06, y - h / 2 - 0.06, w + 0.12, h + 0.12, 0.01, '#ece7dc', 'rgba(0,0,0,0.35)', 0.01);
      // the view out: dusk sky, a far roofline, a few lit windows
      const g = ctx.createLinearGradient(0, y + h / 2, 0, y - h / 2);
      g.addColorStop(0, '#1b2740'); g.addColorStop(0.7, '#3a4a66'); g.addColorStop(1, '#6a6070');
      ctx.fillStyle = g; ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = '#121620'; ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2); ctx.lineTo(x - w / 2, y - h * 0.15); ctx.lineTo(x - w * 0.2, y - h * 0.15); ctx.lineTo(x - w * 0.2, y - h * 0.3); ctx.lineTo(x + w * 0.15, y - h * 0.3); ctx.lineTo(x + w * 0.15, y - h * 0.05); ctx.lineTo(x + w / 2, y - h * 0.05); ctx.lineTo(x + w / 2, y - h / 2); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 3; i++) ctx.fillRect(0, 0, 0, 0), fillRR(ctx, x - w * 0.4 + i * w * 0.3, y - h * 0.4, 0.05, 0.06, 0, hash(i, d.x * 7) > 0.4 ? '#e0b860' : '#2a3040');
      for (let i = 0; i < 6; i++) fillCircle(ctx, x - w / 2 + hash(i, 3) * w, y + hash(i, 5) * h * 0.45, 0.008, 'rgba(255,255,255,0.7)');
      line(ctx, x, y - h / 2, x, y + h / 2, '#ece7dc', 0.04); line(ctx, x - w / 2, y + 0.05, x + w / 2, y + 0.05, '#ece7dc', 0.04);
      ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2); ctx.lineTo(x - w * 0.1, y + h / 2); ctx.lineTo(x + w * 0.05, y + h / 2); ctx.lineTo(x - w * 0.35, y - h / 2); ctx.fill();
      fillRR(ctx, x - w / 2 - 0.1, y - h / 2 - 0.08, w + 0.2, 0.05, 0.01, '#f2efe8', 'rgba(0,0,0,0.3)', 0.006);
      if (d.curtain) for (const s of [-1, 1]) { const cx = x + s * (w / 2 + 0.02); fillRR(ctx, cx - 0.14, y - h / 2 - 0.1, 0.28, h + 0.22, 0.03, d.curtain, 'rgba(0,0,0,0.3)', 0.008); for (let k = -1; k <= 1; k++) line(ctx, cx + k * 0.08, y + h / 2 + 0.1, cx + k * 0.07, y - h / 2 - 0.08, 'rgba(0,0,0,0.18)', 0.02); }
      if (d.curtain) line(ctx, x - w / 2 - 0.25, y + h / 2 + 0.14, x + w / 2 + 0.25, y + h / 2 + 0.14, '#8a7a5a', 0.025);
      break;
    }
    case 'door': {
      const { x, w = 0.9, h = 2.05 } = d, yb = d.y;
      fillRR(ctx, x - w / 2 - 0.07, yb, w + 0.14, h + 0.07, 0, '#ece7dc', 'rgba(0,0,0,0.35)', 0.01);
      fillRR(ctx, x - w / 2, yb, w, h, 0, d.c || '#8a5a36', 'rgba(0,0,0,0.5)', 0.01);
      for (const [a, b] of [[0.12, h * 0.45], [h * 0.52, h - 0.12]]) fillRR(ctx, x - w / 2 + 0.1, yb + a, w - 0.2, b - a, 0.01, null, 'rgba(0,0,0,0.3)', 0.012);
      fillCircle(ctx, x + w / 2 - 0.1, yb + h * 0.48, 0.03, '#c9a14a');
      break;
    }
    case 'pic': {
      const { x, y, w, h } = d;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - w / 2 + 0.03, y - h / 2 - 0.03, w, h);
      fillRR(ctx, x - w / 2, y - h / 2, w, h, 0, d.frame || '#6a4a2c', 'rgba(0,0,0,0.5)', 0.008);
      const ix = x - w / 2 + 0.05, iy = y - h / 2 + 0.05, iw = w - 0.1, ih = h - 0.1;
      const art = d.art || 0;
      if (art === 0) { ctx.fillStyle = '#9cc0d8'; ctx.fillRect(ix, iy, iw, ih); ctx.fillStyle = '#5a7a4a'; ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(ix, iy + ih * 0.4); ctx.lineTo(ix + iw * 0.35, iy + ih * 0.65); ctx.lineTo(ix + iw * 0.7, iy + ih * 0.35); ctx.lineTo(ix + iw, iy + ih * 0.5); ctx.lineTo(ix + iw, iy); ctx.fill(); fillCircle(ctx, ix + iw * 0.75, iy + ih * 0.78, ih * 0.1, '#f2e4a0'); }
      else if (art === 1) { ctx.fillStyle = '#3a2f2a'; ctx.fillRect(ix, iy, iw, ih); fillCircle(ctx, ix + iw / 2, iy + ih * 0.6, iw * 0.2, '#d9b896'); ctx.fillStyle = '#2a3a5a'; ctx.beginPath(); ctx.ellipse(ix + iw / 2, iy, iw * 0.38, ih * 0.38, 0, Math.PI, 0, true); ctx.fill(); }
      else if (art === 2) { ctx.fillStyle = '#efe9dc'; ctx.fillRect(ix, iy, iw, ih); ctx.fillStyle = '#c4423a'; ctx.fillRect(ix + iw * 0.1, iy + ih * 0.5, iw * 0.45, ih * 0.4); ctx.fillStyle = '#2a5a9a'; ctx.fillRect(ix + iw * 0.6, iy + ih * 0.1, iw * 0.3, ih * 0.6); ctx.fillStyle = '#e8c23a'; ctx.fillRect(ix + iw * 0.1, iy + ih * 0.1, iw * 0.4, ih * 0.3); }
      else { ctx.fillStyle = '#e8e2d2'; ctx.fillRect(ix, iy, iw, ih); for (let i = 0; i < 5; i++) line(ctx, ix + 0.04, iy + ih * (0.2 + i * 0.15), ix + iw - 0.04, iy + ih * (0.2 + i * 0.15), 'rgba(0,0,0,0.25)', 0.01); }
      break;
    }
    case 'mirror': { const { x, y, w, h } = d; fillRR(ctx, x - w / 2, y - h / 2, w, h, w * 0.4, '#c9a14a', 'rgba(0,0,0,0.5)', 0.008); fillRR(ctx, x - w / 2 + 0.04, y - h / 2 + 0.04, w - 0.08, h - 0.08, w * 0.35, '#9fb3c0'); line(ctx, x - w * 0.2, y - h * 0.2, x + w * 0.05, y + h * 0.25, 'rgba(255,255,255,0.5)', 0.012); break; }
    case 'shelf': {
      const { x, y, w } = d;
      fillRR(ctx, x - w / 2, y - 0.03, w, 0.03, 0, '#6a4a2c', 'rgba(0,0,0,0.4)', 0.006);
      let bx = x - w / 2 + 0.05, i = 0;
      while (bx < x + w / 2 - 0.25) { const bw = 0.035 + hash(i, d.x) * 0.03, bh = 0.18 + hash(i, 4) * 0.08; fillRR(ctx, bx, y, bw, bh, 0, ['#7a2a2a', '#2a4a7a', '#3a6a3a', '#a08040', '#5a3a6a'][i % 5], 'rgba(0,0,0,0.35)', 0.004); bx += bw + 0.006; i++; }
      fillRR(ctx, x + w / 2 - 0.2, y, 0.12, 0.1, 0.02, '#a0603a'); fillCircle(ctx, x + w / 2 - 0.14, y + 0.17, 0.08, '#4a7a3a'); fillCircle(ctx, x + w / 2 - 0.2, y + 0.14, 0.05, '#5a8a44');
      break;
    }
    case 'bookcase': {
      const { x, y, w, h } = d;
      fillRR(ctx, x - w / 2, y, w, h, 0, '#5a3d26', 'rgba(0,0,0,0.5)', 0.01);
      const rows = Math.max(2, Math.round(h / 0.38));
      for (let r = 0; r < rows; r++) {
        const sy0 = y + 0.05 + r * (h - 0.1) / rows;
        fillRR(ctx, x - w / 2 + 0.04, sy0, w - 0.08, (h - 0.1) / rows - 0.03, 0, '#2a1e14');
        let bx = x - w / 2 + 0.05, i = 0;
        while (bx < x + w / 2 - 0.08) { const bw = 0.03 + hash(i + r * 13, 3) * 0.03, bh = (h - 0.1) / rows * (0.6 + hash(i, r) * 0.3); fillRR(ctx, bx, sy0, bw, bh, 0, ['#7a2a2a', '#2a4a7a', '#3a6a3a', '#a08040', '#5a3a6a', '#d0c8b0'][(i + r) % 6]); bx += bw + 0.004; i++; }
      }
      break;
    }
    case 'clock': { fillCircle(ctx, d.x, d.y, d.r || 0.14, '#f2efe8', '#3a2a1a', 0.025); line(ctx, d.x, d.y, d.x, d.y + (d.r || 0.14) * 0.7, '#222', 0.014); line(ctx, d.x, d.y, d.x + (d.r || 0.14) * 0.5, d.y, '#222', 0.014); break; }
    case 'switch': fillRR(ctx, d.x - 0.04, d.y - 0.06, 0.08, 0.12, 0.01, '#f2efe8', 'rgba(0,0,0,0.35)', 0.006); fillRR(ctx, d.x - 0.012, d.y - 0.02, 0.024, 0.04, 0.005, '#d8d4ca'); break;
    case 'rad': { const { x, y, w } = d; fillRR(ctx, x - w / 2, y, w, 0.55, 0.03, '#eeeae2', 'rgba(0,0,0,0.35)', 0.008); for (let xx = x - w / 2 + 0.06; xx < x + w / 2; xx += 0.07) line(ctx, xx, y + 0.05, xx, y + 0.5, 'rgba(0,0,0,0.14)', 0.012); break; }
    case 'kitchen': {
      const { x, w } = d, yb = d.y;
      // splashback, base units, worktop, wall units, hob and hood
      fillRR(ctx, x - w / 2, yb + 0.9, w, 0.55, 0, '#dfe6e6'); for (let xx = x - w / 2; xx < x + w / 2; xx += 0.15) line(ctx, xx, yb + 0.9, xx, yb + 1.45, 'rgba(0,0,0,0.1)', 0.006); for (let yy = yb + 0.9; yy < yb + 1.45; yy += 0.15) line(ctx, x - w / 2, yy, x + w / 2, yy, 'rgba(0,0,0,0.1)', 0.006);
      const n = Math.max(2, Math.round(w / 0.6)), cw = w / n;
      for (let i = 0; i < n; i++) {
        const cx = x - w / 2 + i * cw;
        fillRR(ctx, cx + 0.01, yb + 0.1, cw - 0.02, 0.76, 0.01, d.c || '#e8e2d2', 'rgba(0,0,0,0.35)', 0.008);
        line(ctx, cx + cw * 0.3, yb + 0.72, cx + cw * 0.7, yb + 0.72, '#8a8f94', 0.016);
        fillRR(ctx, cx + 0.01, yb + 1.5, cw - 0.02, 0.62, 0.01, d.c || '#e8e2d2', 'rgba(0,0,0,0.35)', 0.008);
        line(ctx, cx + cw * 0.3, yb + 1.58, cx + cw * 0.7, yb + 1.58, '#8a8f94', 0.016);
      }
      fillRR(ctx, x - w / 2 - 0.03, yb + 0.86, w + 0.06, 0.05, 0, '#3a3530', 'rgba(0,0,0,0.4)', 0.006);
      fillRR(ctx, x - 0.25, yb + 0.91, 0.5, 0.03, 0, '#222');
      fillPoly(ctx, [x - 0.3, yb + 1.45, x + 0.3, yb + 1.45, x + 0.12, yb + 1.62, x - 0.12, yb + 1.62], '#b9bec4', 'rgba(0,0,0,0.4)', 0.006);
      fillRR(ctx, x + w / 2 - 0.35, yb + 0.91, 0.08, 0.2, 0.01, '#9aa0a6');   // tap
      break;
    }
    case 'fridge': { const x = d.x, yb = d.y; fillRR(ctx, x - 0.33, yb, 0.66, 1.8, 0.05, d.c || '#e9ece8', 'rgba(0,0,0,0.4)', 0.01); line(ctx, x - 0.33, yb + 1.2, x + 0.33, yb + 1.2, 'rgba(0,0,0,0.3)', 0.01); line(ctx, x - 0.25, yb + 1.05, x - 0.25, yb + 0.6, '#8a8f94', 0.02); line(ctx, x - 0.25, yb + 1.6, x - 0.25, yb + 1.3, '#8a8f94', 0.02); break; }
    case 'fireplace': {
      const x = d.x, yb = d.y;
      fillRR(ctx, x - 0.6, yb, 1.2, 1.15, 0, '#e8e2d2', 'rgba(0,0,0,0.4)', 0.01);
      fillRR(ctx, x - 0.75, yb + 1.1, 1.5, 0.08, 0, '#d8d0c0', 'rgba(0,0,0,0.4)', 0.008);
      fillRR(ctx, x - 0.38, yb, 0.76, 0.75, 0.25, '#1a1210');
      const fl = 0.5 + 0.5 * Math.sin(G.time * 9 + x);
      ctx.fillStyle = `rgba(255,${140 + fl * 60},40,0.9)`; ctx.beginPath(); ctx.moveTo(x - 0.22, yb + 0.08); ctx.quadraticCurveTo(x - 0.1, yb + 0.4 + fl * 0.08, x, yb + 0.12); ctx.quadraticCurveTo(x + 0.12, yb + 0.45 - fl * 0.06, x + 0.22, yb + 0.08); ctx.fill();
      fillRR(ctx, x - 0.3, yb + 0.02, 0.6, 0.07, 0.02, '#5a3a22');
      for (const s of [-1, 1]) fillRR(ctx, x + s * 0.3 - 0.06, yb + 1.18, 0.12, 0.22, 0.02, '#c9a14a');
      break;
    }
    case 'stairs': {
      // a flight going up to the next floor, drawn against the back wall
      const { x0, y0, x1, y1 } = d, n = Math.max(4, Math.round((y1 - y0) / 0.19));
      const sx = (x1 - x0) / n, sh = (y1 - y0) / n;
      ctx.fillStyle = d.c || '#7a5a3a';
      ctx.beginPath(); ctx.moveTo(x0, y0); for (let i = 0; i < n; i++) { ctx.lineTo(x0 + sx * i, y0 + sh * (i + 1)); ctx.lineTo(x0 + sx * (i + 1), y0 + sh * (i + 1)); } ctx.lineTo(x1, y0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.01; ctx.stroke();
      for (let i = 0; i < n; i += 2) line(ctx, x0 + sx * (i + 0.5), y0 + sh * (i + 1), x0 + sx * (i + 0.5), y0 + sh * (i + 1) + 0.9, '#efe9dc', 0.02);
      line(ctx, x0, y0 + 0.95, x1, y1 + 0.9, '#6a4a2c', 0.05);
      break;
    }
    case 'poster': { const { x, y, w, h } = d; fillRR(ctx, x - w / 2, y - h / 2, w, h, 0, d.c || '#c42b28', 'rgba(0,0,0,0.35)', 0.008); if (d.str) txt(d.str, x, y + (d.sub ? h * 0.12 : 0), h * 0.22, d.fg || '#fff'); if (d.sub) txt(d.sub, x, y - h * 0.18, h * 0.13, d.fg || '#fff', '600'); break; }
    case 'text': txt(d.str, d.x, d.y, d.s || 0.25, d.c || 'rgba(230,230,220,0.6)'); break;
    case 'map': { const { x, y, w, h } = d; fillRR(ctx, x - w / 2, y - h / 2, w, h, 0, '#cbbf98', '#3a3020', 0.02); for (let i = 0; i < 5; i++) line(ctx, x - w / 2 + 0.05, y - h / 2 + hash(i, 1) * h, x + w / 2 - 0.05, y - h / 2 + hash(i, 2) * h, 'rgba(90,70,40,0.5)', 0.01); ctx.fillStyle = 'rgba(60,90,60,0.3)'; ctx.beginPath(); ctx.ellipse(x - w * 0.15, y, w * 0.2, h * 0.25, 0.4, 0, TAU); ctx.fill(); for (const [a, b] of [[0.2, 0.3], [-0.25, -0.2], [0.05, 0.1]]) txt('x', x + a * w, y + b * h, 0.1, '#a02020'); break; }
    case 'pipe': line(ctx, d.a[0], d.a[1], d.b[0], d.b[1], d.c || '#6a6e72', d.w || 0.06); line(ctx, d.a[0], d.a[1] + 0.015, d.b[0], d.b[1] + 0.015, 'rgba(255,255,255,0.15)', 0.01); break;
    case 'lamp': { line(ctx, d.x, d.y, d.x, d.y - 0.25, '#333', 0.012); fillPoly(ctx, [d.x - 0.12, d.y - 0.4, d.x + 0.12, d.y - 0.4, d.x + 0.06, d.y - 0.25, d.x - 0.06, d.y - 0.25], '#e8d8a8', 'rgba(0,0,0,0.3)', 0.006); break; }
    case 'hay': { const { x, w, h } = d; ctx.fillStyle = '#c9a85a'; ctx.beginPath(); ctx.moveTo(x - w / 2, d.y); ctx.quadraticCurveTo(x - w * 0.3, d.y + h, x, d.y + h); ctx.quadraticCurveTo(x + w * 0.3, d.y + h, x + w / 2, d.y); ctx.fill(); for (let i = 0; i < 20; i++) { const a = x - w / 2 + hash(i, 4) * w; line(ctx, a, d.y + hash(i, 5) * h * 0.8, a + 0.08, d.y + hash(i, 6) * h * 0.8 + 0.05, 'rgba(120,90,30,0.6)', 0.008); } break; }
    case 'tools': { for (let i = 0; i < (d.n || 3); i++) { const x = d.x + i * 0.3; fillCircle(ctx, x, d.y, 0.02, '#333'); line(ctx, x, d.y, x, d.y - 1.1, '#8a6440', 0.035); if (i % 2) fillPoly(ctx, [x - 0.12, d.y - 1.1, x + 0.12, d.y - 1.1, x + 0.1, d.y - 1.35, x - 0.1, d.y - 1.35], '#6a6e72'); else for (let k = -1; k <= 1; k++) line(ctx, x, d.y - 1.1, x + k * 0.07, d.y - 1.35, '#6a6e72', 0.015); } break; }
    case 'stall': { for (let i = 0; i < 4; i++) line(ctx, d.x0, d.y + 0.25 + i * 0.3, d.x1, d.y + 0.25 + i * 0.3, '#6a4a2c', 0.1); for (const x of [d.x0, d.x1]) line(ctx, x, d.y, x, d.y + 1.3, '#5a3d26', 0.12); break; }
    case 'shopshelf': {
      const { x, w, h } = d, yb = d.y;
      fillRR(ctx, x - w / 2, yb, w, h, 0, '#d8dde2', 'rgba(0,0,0,0.35)', 0.01);
      for (let r = 0; r < 4; r++) {
        const sy0 = yb + 0.12 + r * (h - 0.2) / 4;
        line(ctx, x - w / 2, sy0, x + w / 2, sy0, '#9aa0a6', 0.025);
        for (let bx = x - w / 2 + 0.06, i = 0; bx < x + w / 2 - 0.1; bx += 0.12, i++) fillRR(ctx, bx, sy0 + 0.015, 0.09, 0.16 + hash(i, r) * 0.08, 0.01, ['#c42b28', '#f2c230', '#2a6ab0', '#3a9a4a', '#e87a2a', '#f2f2f2'][(i * 3 + r) % 6], 'rgba(0,0,0,0.25)', 0.004);
      }
      break;
    }
    case 'cooler': { const { x, w } = d, yb = d.y; fillRR(ctx, x - w / 2, yb, w, 2.0, 0.02, '#2a2d32', 'rgba(0,0,0,0.5)', 0.01); fillRR(ctx, x - w / 2 + 0.06, yb + 0.1, w - 0.12, 1.75, 0.01, 'rgba(160,210,235,0.35)'); for (let r = 0; r < 5; r++) for (let bx = x - w / 2 + 0.1, i = 0; bx < x + w / 2 - 0.1; bx += 0.09, i++) fillRR(ctx, bx, yb + 0.18 + r * 0.34, 0.06, 0.22, 0.02, ['#c42b28', '#2a6ab0', '#3a9a4a', '#f2c230'][(i + r) % 4]); txt('COLD DRINKS', x, yb + 1.92, 0.08, '#9fe0ff'); break; }
    case 'counter': { const { x, w } = d, yb = d.y; fillRR(ctx, x - w / 2, yb, w, 1.0, 0.01, '#8a5a36', 'rgba(0,0,0,0.4)', 0.01); fillRR(ctx, x - w / 2 - 0.05, yb + 1.0, w + 0.1, 0.06, 0, '#3a3530'); fillRR(ctx, x + w / 2 - 0.5, yb + 1.06, 0.35, 0.25, 0.02, '#2a2d32'); fillRR(ctx, x + w / 2 - 0.45, yb + 1.12, 0.25, 0.14, 0, '#3a6a8a'); break; }
    case 'crates': { for (let i = 0; i < (d.n || 3); i++) { const x = d.x + (i % 3) * 0.55, y = d.y + Math.floor(i / 3) * 0.45; fillRR(ctx, x, y, 0.5, 0.42, 0.01, '#4f5a36', 'rgba(0,0,0,0.45)', 0.01); txt('7.62', x + 0.25, y + 0.21, 0.09, 'rgba(230,220,180,0.7)'); } break; }
    case 'ladder': { for (const x of [d.x - 0.2, d.x + 0.2]) line(ctx, x, d.y0, x, d.y1, '#6a4a2c', 0.05); for (let y = d.y0 + 0.2; y < d.y1; y += 0.3) line(ctx, d.x - 0.2, y, d.x + 0.2, y, '#7a5a3a', 0.035); break; }
  }
}

/* ================================================================ beams, columns, posts */
defComp('bbeam', {
  building: true, matOf: (p) => p.style === 'timber' ? 'wood' : 'metal',
  defaults: { len: 2.5, h: 0.16, style: 'steel' },
  z: () => 9,
  fix: (p) => [{ box: p.vert ? [p.h / 2, p.len / 2] : [p.len / 2, p.h / 2] }],
  mass: (p) => p.len * (p.style === 'timber' ? 26 : 56),
  init(it, p) { bInit(it, p, p.vert ? p.h : p.len, p.vert ? p.len : p.h, p.style === 'timber' ? 'timber' : 'steel'); },
  draw(ctx, p, it) {
    ctx.save(); if (p.vert) ctx.rotate(Math.PI / 2);
    const L = p.len, h = p.h, x0 = -L / 2, y0 = -h / 2;
    if (p.style === 'timber') {
      fillRR(ctx, x0, y0, L, h, 0.01, p.paint || '#7a5634', 'rgba(0,0,0,0.5)', 0.01);
      grainPoly(ctx, rectPts(x0, y0, L, h), 'rgba(40,20,8,0.3)', 0.03);
      for (let x = x0 + 0.15; x < L / 2; x += Math.max(0.8, L / 3)) fillCircle(ctx, x, 0, 0.022, '#3a3530', 'rgba(255,255,255,0.15)', 0.006);
    } else {
      fillRR(ctx, x0, y0, L, h, 0.005, p.paint || '#7a6452', 'rgba(0,0,0,0.5)', 0.01);
      fillRR(ctx, x0, -h * 0.28, L, h * 0.56, 0, shade(p.paint || '#7a6452', -0.2));
      line(ctx, x0, h * 0.42, L / 2, h * 0.42, 'rgba(255,255,255,0.15)', 0.008);
      for (let x = x0 + 0.25; x < L / 2; x += 0.5) fillCircle(ctx, x, 0, 0.022, '#2b2420');
      for (const x of [x0 + 0.02, L / 2 - 0.02]) fillRR(ctx, x - 0.02, y0 - 0.01, 0.04, h + 0.02, 0, shade(p.paint || '#7a6452', -0.3));
    }
    ctx.restore();
    if (it) partCracks(ctx, it, p.vert ? -h / 2 : x0, p.vert ? x0 : y0, p.vert ? h / 2 : -x0, p.vert ? -x0 : -y0);
  },
});

/* ================================================================ stairs */
defComp('bstairs', {
  building: true, matOf: (p) => p.style === 'timber' ? 'wood' : 'stone',
  defaults: { w: 2.4, h: 1.5, style: 'concrete' },
  z: () => 9,
  fix: (p) => [{ poly: [[-p.w / 2, -p.h / 2], [p.w / 2, -p.h / 2], [p.w / 2, p.h / 2]] }],
  mass: (p) => p.w * p.h * (p.style === 'timber' ? 70 : 160),
  init(it, p) { bInit(it, p, p.w, p.h, p.style === 'timber' ? 'timber' : 'concrete'); },
  draw(ctx, p) {
    const { w, h } = p, x0 = -w / 2, y0 = -h / 2, n = Math.max(3, Math.round(h / 0.18)), sx = w / n, sh = h / n;
    const col = p.style === 'timber' ? '#8a6440' : '#7a7d80';
    fillPoly(ctx, [x0, y0, w / 2, y0, w / 2, h / 2], shade(col, -0.2), 'rgba(0,0,0,0.5)', 0.01);
    for (let i = 0; i < n; i++) { fillRR(ctx, x0 + sx * i, y0 + sh * i, sx + 0.02, sh, 0, col); line(ctx, x0 + sx * i, y0 + sh * (i + 1), x0 + sx * (i + 1) + 0.02, y0 + sh * (i + 1), 'rgba(255,255,255,0.2)', 0.012); line(ctx, x0 + sx * i, y0 + sh * i, x0 + sx * i, y0 + sh * (i + 1), 'rgba(0,0,0,0.3)', 0.008); }
    if (p.rail !== false) { for (let i = 1; i < n; i += 2) line(ctx, x0 + sx * (i + 0.5), y0 + sh * (i + 1), x0 + sx * (i + 0.5), y0 + sh * (i + 1) + 0.85, '#3a3d42', 0.018); line(ctx, x0 + sx, y0 + sh * 2 + 0.85, w / 2, h / 2 + 0.85, '#6a4a2c', 0.04); }
  },
});

/* ================================================================ railing (seen end on at a balcony edge) */
defComp('brail', {
  building: true, mat: 'metal',
  defaults: { h: 1.0, w: 1.4 },
  z: () => 9.2,
  fix: (p) => [{ box: [0.03, p.h / 2] }],
  mass: (p) => p.h * 12,
  init(it, p) { bInit(it, p, 0.06, p.h, 'steel'); },
  draw(ctx, p) {
    const h = p.h, w = p.w;
    // the rail runs back along the balcony edge (local -x)
    for (let x = -w + 0.1; x < 0; x += 0.12) line(ctx, x, -h / 2, x, h / 2 - 0.04, 'rgba(40,42,46,0.75)', 0.016);
    line(ctx, -w, h / 2 - 0.03, 0, h / 2 - 0.03, '#2d3034', 0.05);
    line(ctx, -w, -h / 2 + 0.08, 0, -h / 2 + 0.08, '#2d3034', 0.03);
    fillRR(ctx, -0.03, -h / 2, 0.06, h, 0.01, '#3a3d42', 'rgba(0,0,0,0.5)', 0.008);
  },
});

/* ================================================================ chimney */
defComp('bchimney', {
  building: true, mat: 'stone',
  defaults: { w: 0.55, h: 1.6, paint: '#8f4a35', lit: false },
  z: () => 9.4,
  fix: (p) => [{ box: [p.w / 2, p.h / 2] }],
  mass: (p) => p.w * p.h * 380,
  init(it, p) { bInit(it, p, p.w, p.h, 'brick'); },
  update(it, dt, p) { if (p.lit && Math.random() < 0.08) { const q = it.wp(0, p.h / 2 + 0.25); smoke(q.x, q.y, 1, 0.12, 'rgba(110,110,116,', 2.5, 0.2, 0.6); } },
  draw(ctx, p, it) {
    const w = p.w, h = p.h;
    drawWallSection(ctx, { style: 'brick', paint: p.paint, inside: false, seed: 5 }, -w / 2, -h / 2, w / 2, h / 2);
    fillRR(ctx, -w / 2 - 0.05, h / 2 - 0.08, w + 0.1, 0.1, 0.01, '#9a9690', 'rgba(0,0,0,0.5)', 0.008);
    for (const x of [-w * 0.22, w * 0.22]) fillRR(ctx, x - 0.07, h / 2 + 0.02, 0.14, 0.22, 0.02, '#a85a3a', 'rgba(0,0,0,0.5)', 0.008);
    partCracks(ctx, it, -w / 2, -h / 2, w / 2, h / 2);
  },
});

/* ================================================================ sign board */
defComp('bsign', {
  building: true, mat: 'metal',
  defaults: { w: 2, h: 0.6, text: ['OPEN'], bg: '#1f4e8c', fg: '#fff', lit: true },
  z: () => 9.6,
  fix: (p) => [{ box: [p.w / 2, p.h / 2] }],
  mass: (p) => p.w * p.h * 35,
  init(it, p) { bInit(it, p, p.w, p.h, 'steel'); },
  lightFx(it, p) { if (!p.lit) return; const c = it.body.getPosition(); addLight(c.x, c.y, 1.4 + p.w * 0.4, '255,240,210', 0.12); },
  draw(ctx, p, it) {
    const w = p.w, h = p.h, t = p.text;
    fillRR(ctx, -w / 2, -h / 2, w, h, 0.03, p.bg, 'rgba(0,0,0,0.55)', 0.012);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.02; ctx.strokeRect(-w / 2 + 0.05, -h / 2 + 0.05, w - 0.1, h - 0.1);
    ctx.save(); ctx.scale(it && it.sy < 0 ? -1 : 1, -1); ctx.fillStyle = p.fg; ctx.textAlign = 'center';
    const lh = (h - 0.1) / t.length;
    t.forEach((s, i) => {
      let fs = lh * 0.62; ctx.font = `bold ${fs}px "Chakra Petch", sans-serif`;
      const mw = ctx.measureText(s).width; if (mw > w - 0.2) { fs *= (w - 0.2) / mw; ctx.font = `bold ${fs}px "Chakra Petch", sans-serif`; }
      ctx.fillText(s, 0, -h / 2 + 0.05 + lh * (i + 0.5) + fs * 0.35);
    });
    ctx.restore();
  },
});

/* ================================================================ hidden defs for presets */
for (const t of ['bwall', 'bslab', 'bwin', 'bdoor', 'broof', 'bback', 'bbeam', 'bstairs', 'brail', 'bchimney', 'bsign']) partDef('hx_' + t, t, {}, { hidden: true, name: 'Building Part', cat: 'parts', weldF: t === 'bwin' ? 30000 : undefined });

/* ================================================================ catalog: Building Parts */
const HP = (id, name, desc, type, p, o) => partDef(id, type, p, Object.assign({ name, desc, cat: 'parts' }, o || {}));
HP('hp_wall_brick', 'Brick Wall', 'One storey (3 m) of brick wall, plastered inside. Breaks into loose bricks.', 'bwall', { h: 3, style: 'brick' });
HP('hp_wall_brick1', 'Brick Wall, 1 m', 'A short brick section for sills, lintels and parapets.', 'bwall', { h: 1, style: 'brick' });
HP('hp_wall_render', 'Rendered Wall', 'One storey of brick with painted render outside.', 'bwall', { h: 3, style: 'plaster', paint: '#d8cdb6' });
HP('hp_wall_concrete', 'Concrete Wall', 'One storey of reinforced concrete. Very tough.', 'bwall', { h: 3, t: 0.35, style: 'concrete' });
HP('hp_wall_stone', 'Stone Wall', 'Rubble-stone wall, 3 m.', 'bwall', { h: 3, t: 0.4, style: 'stone' });
HP('hp_wall_timber', 'Timber Wall', 'Plank wall, 3 m. Burns.', 'bwall', { h: 3, t: 0.15, style: 'timber' });
HP('hp_wall_siding', 'Clapboard Wall', 'Timber frame with insulation and painted clapboards. Burns.', 'bwall', { h: 3, t: 0.2, style: 'siding', paint: '#5f7f96' });
HP('hp_window', 'Window', '1.3 m sash window with curtains. Fits a gap in a wall; shoot it and the glass shatters.', 'bwin', { h: 1.3, curtain: '#8a3a3a' }, { weldF: 30000 });
HP('hp_window_shop', 'Shop Window', '2.2 m plate-glass shop front.', 'bwin', { h: 2.2, style: 'shop', frame: '#3a3d42' }, { weldF: 30000 });
HP('hp_door', 'Door', 'Panelled door. Pin its top edge to hang it in a doorway.', 'bdoor', { style: 'panel' });
HP('hp_door_glazed', 'Glazed Door', 'Door with a glass panel.', 'bdoor', { style: 'glazed', paint: '#2f4f5f' });
HP('hp_door_steel', 'Steel Door', 'Heavy riveted steel door.', 'bdoor', { style: 'steel', paint: '#4a5040', h: 2.0, t: 0.08 });
HP('hp_door_barn', 'Barn Door', '2.6 m plank barn door.', 'bdoor', { style: 'barn', paint: '#8a2f24', h: 2.6, t: 0.1 });
HP('hp_floor', 'Floor Slab', '4 m concrete floor with floorboards on top and a plaster ceiling below.', 'bslab', { w: 4, floor: 'boards' });
HP('hp_floor_tiles', 'Tiled Floor', '4 m concrete floor with tiles.', 'bslab', { w: 4, floor: 'tiles' });
HP('hp_slab', 'Concrete Slab', '2 m bare concrete slab.', 'bslab', { w: 2, floor: 'none', ceiling: false });
HP('hp_floor_timber', 'Timber Floor', '4 m joisted timber floor. Burns.', 'bslab', { w: 4, t: 0.22, style: 'timber', floor: 'boards' });
HP('hp_foundation', 'Foundation', '4 m concrete foundation strip. Build on it.', 'bslab', { w: 4, t: 0.3, style: 'foundation', floor: 'none', ceiling: false });
HP('hp_roof', 'Tiled Roof', '2.6 m roof slope: rafter, battens and clay tiles. Rotate with Q / E.', 'broof', { len: 2.6, style: 'tiles' });
HP('hp_roof_slate', 'Slate Roof', '2.6 m roof slope in grey slate.', 'broof', { len: 2.6, style: 'shingles', paint: '#4a4f57' });
HP('hp_roof_metal', 'Metal Roof', '3 m corrugated metal roof sheet.', 'broof', { len: 3, style: 'metal', paint: '#8a8f94' });
HP('hp_back_paper', 'Back Wall, Wallpaper', '4 × 3 m room back wall with striped wallpaper and a window. Background only: nothing collides with it. Welds to what it touches.', 'bback', { w: 4, h: 3, style: 'paper', deco: [{ t: 'win', x: 0, y: 0.25, w: 1.0, h: 1.2, curtain: '#7a3a3a' }, { t: 'switch', x: -1.6, y: -0.3 }] });
HP('hp_back_kitchen', 'Back Wall, Kitchen', '4 × 3 m kitchen back wall: units, worktop, hob and fridge.', 'bback', { w: 4, h: 3, style: 'paint', col: '#d9d6c4', deco: [{ t: 'kitchen', x: -0.4, y: -1.5, w: 2.6 }, { t: 'fridge', x: 1.4, y: -1.5 }] });
HP('hp_back_brick', 'Back Wall, Brick', '4 × 3 m exposed brick back wall.', 'bback', { w: 4, h: 3, style: 'brick', col: '#8f4a35', skirt: false });
HP('hp_back_planks', 'Back Wall, Planks', '4 × 3 m plank back wall for barns and sheds.', 'bback', { w: 4, h: 3, style: 'planks', col: '#6a4a30' });
HP('hp_beam', 'Steel Beam', '2.5 m I-beam. Very strong welds.', 'bbeam', { len: 2.5, style: 'steel' });
HP('hp_column', 'Steel Column', '2.5 m steel column.', 'bbeam', { len: 2.5, style: 'steel', vert: true });
HP('hp_post', 'Timber Post', '3 m square timber post.', 'bbeam', { len: 3, h: 0.18, style: 'timber', vert: true });
HP('hp_joist', 'Timber Beam', '3 m timber beam.', 'bbeam', { len: 3, h: 0.18, style: 'timber' });
HP('hp_stairs', 'Stairs', '2.4 m concrete stair flight with a handrail. Flip with F.', 'bstairs', { w: 2.4, h: 1.5 });
HP('hp_railing', 'Railing', 'Balcony railing seen end on. Weld it to a slab edge.', 'brail', { h: 1.0 });
HP('hp_chimney', 'Chimney', 'Brick chimney stack with pots.', 'bchimney', { w: 0.55, h: 1.6, lit: true });
HP('hp_sign', 'Sign Board', 'A 2 m lit sign. Welds onto whatever it touches.', 'bsign', { w: 2, h: 0.6, text: ['OPEN'] });
for (const id of ['glass', 'sandbag', 'haybale']) if (ITEM[id]) ITEM[id].cat = 'parts';

/* ================================================================ house kit
   Builds a structure on a 3 m storey grid. Every call spawns one universal
   part; with record set, it only notes the parts down (for catalog pictures). */
function HKit(x, flip, record, y0 = 0) {
  const f = flip ? -1 : 1, parts = [], rec = [];
  const K = {
    f, parts, rec,
    X: (lx) => x + lx * f,
    /* one part; mirror flips it so local +x faces the other way (walls face their inside) */
    put(type, lx, y, p, mirror = false, ang = 0) {
      const fl = !!flip !== !!mirror;
      if (record) { rec.push({ type, p, x: lx, y, mirror, ang }); return { rec: true, p }; }
      const it = spawnPart('hx_' + type, Object.assign({}, p), x + lx * f, y + y0, fl, ang * f);
      parts.push(it);
      return it;
    },
    item(id, lx, y, fl = false, ang = 0) {
      if (record) { rec.push({ item: id, x: lx, y, mirror: fl, ang }); return null; }
      const it = new Item(ITEM[id], x + lx * f, y + y0, !!flip !== !!fl, ang * f);
      parts.push(it);
      return it;
    },
    /* a wall from y0 to y1; inside = +1 if the room is to its right */
    wall(lx, y0, y1, style, inside, o) { return this.put('bwall', lx, (y0 + y1) / 2, Object.assign({ h: y1 - y0, style }, o), inside < 0); },
    win(lx, y0, y1, inside, o) { return this.put('bwin', lx, (y0 + y1) / 2, Object.assign({ h: y1 - y0 }, o), inside < 0); },
    door(lx, y0, y1, o) { return this.put('bdoor', lx, (y0 + y1) / 2, Object.assign({ h: y1 - y0 }, o)); },
    slab(x0, x1, yTop, t, o) { return this.put('bslab', (x0 + x1) / 2, yTop - t / 2, Object.assign({ w: x1 - x0, t }, o)); },
    back(x0, x1, y0, y1, o) { return this.put('bback', (x0 + x1) / 2, (y0 + y1) / 2, Object.assign({ w: x1 - x0, h: y1 - y0 }, o)); },
    /* pitched roof resting on the wall-plate corners at ±halfW, eaveY */
    roof(halfW, eaveY, pitch, over, o = {}) {
      const a = pitch * Math.PI / 180, t = o.t || 0.2, ca = Math.cos(a), sa = Math.sin(a), ta = Math.tan(a);
      const run = halfW + over, L = run / ca, n = Math.max(1, Math.ceil(L / 2.9)), len = L / n;
      const out = [];
      for (const side of [-1, 1]) {
        for (let k = 0; k < n; k++) {
          const s = (k + 0.5) * len;
          const bx = -run + s * ca, by = eaveY + (bx + halfW) * ta;   // on the underside line
          const cx = bx - sa * t / 2, cy = by + ca * t / 2;
          out.push(this.put('broof', cx * -side, cy, Object.assign({}, o, { len, t, gutter: k === 0, ridge: k === n - 1, seed: k + (side > 0 ? 9 : 1) }), side > 0, side > 0 ? -a : a));
        }
      }
      return { panels: out, ridgeY: eaveY + halfW * ta, at: (lx) => eaveY + (halfW - Math.abs(lx)) * ta + t / ca };
    },
    hang(lx, y, to, len) {
      if (record || !to) return null;
      y += y0;
      const lamp = new Item(ITEM.lampc, x + lx * f, y - len - 0.08, false);
      makeRope(to.body, lamp.body, v2(x + lx * f, y), lamp.body.getWorldPoint(v2(0, 0.08)), len, false);
      parts.push(lamp);
      return lamp;
    },
    hinge(door, lx, yTop, to) {
      if (record || !door || !to) return;
      const j = G.world.createJoint(new PL.RevoluteJoint({ enableLimit: true, lowerAngle: -1.45, upperAngle: 1.45, enableMotor: true, maxMotorTorque: 5, motorSpeed: 0 }, to.body, door.body, v2(x + lx * f, yTop + y0)));
      door.joints.push(j);
    },
    /* weld two parts that do not touch: the wall either side of a door or slit carries the lintel */
    tie(a, b, lx, y) {
      if (record || !a || !b || a.rec || b.rec) return;
      weldBodies(a.body, b.body, v2(x + lx * f, y + y0));
    },
    /* weld every structural part to its neighbours; back walls hang off one part each */
    weldAll() {
      if (record) return;
      for (const it of parts) {
        if (it.dead || !it.def.part) continue;
        if (it.def.comp === 'bback') continue;
        autoWeld(it.body, 6);
      }
      for (const it of parts) if (!it.dead && it.def.comp === 'bback') autoWeld(it.body, 1);
    },
  };
  return K;
}

/* ---------- presets ---------- */
const GF = 0.3, ST = 3.0;           // ground floor level (top of foundation) and storey height

function buildHouse(x, y, flip, rec) {
  const K = HKit(x, flip, rec, y || 0);
  const hw = 3.5, t = 0.25;
  const fL = K.slab(-hw - 0.1, 0, GF, GF, { style: 'foundation', floor: 'none', ceiling: false });
  K.slab(0, hw + 0.1, GF, GF, { style: 'foundation', floor: 'none', ceiling: false, seed: 4 });
  const top = GF + ST;
  // living room: wallpaper, a fireplace, pictures and a window on the back wall
  K.back(-hw + t, hw - t, GF, top, { style: 'paper', col: '#c9b98f', col2: '#bba97c', cornice: true, dado: 0.95,
    deco: [{ t: 'fireplace', x: -1.6, y: -1.5 }, { t: 'mirror', x: -1.6, y: 0.35, w: 0.6, h: 0.75 }, { t: 'win', x: 1.1, y: 0.15, w: 1.1, h: 1.3, curtain: '#6a2f34' },
      { t: 'pic', x: -0.3, y: 0.35, w: 0.55, h: 0.42, art: 0 }, { t: 'rad', x: 1.1, y: -1.38, w: 1.0 }, { t: 'switch', x: -2.75, y: -0.45 }, { t: 'clock', x: 2.55, y: 0.6, r: 0.13 }] });
  // walls: front door on the left, a window on the right
  const door = K.door(-hw + t / 2, GF, GF + 2.15, { paint: '#3f5f4a' });
  const lintel = K.wall(-hw + t / 2, GF + 2.15, top, 'brick', 1);
  K.wall(hw - t / 2, GF, GF + 0.9, 'brick', -1);
  K.win(hw - t / 2, GF + 0.9, GF + 2.25, -1, { curtain: '#6a2f34' });
  K.wall(hw - t / 2, GF + 2.25, top, 'brick', -1);
  // ceiling / attic floor in two joisted halves
  const ceil = K.slab(-hw - 0.1, 0, top + 0.22, 0.22, { style: 'timber', floor: 'boards' });
  K.slab(0, hw + 0.1, top + 0.22, 0.22, { style: 'timber', floor: 'boards', seed: 7 });
  const eave = top + 0.22;
  // attic gable, then the roof
  const R = K.roof(hw + 0.1, eave, 37, 0.45, { style: 'tiles', paint: '#8a3f2c' });
  K.put('bback', 0, eave, { pts: vpoly(-hw - 0.1, 0, hw + 0.1, 0, 0, (hw + 0.1) * Math.tan(37 * Math.PI / 180)), style: 'attic', col: '#7a5a3a' });
  const cx = 1.9, cH = 1.7, roofY = R.at(cx + 0.275);
  K.put('bchimney', cx, roofY + cH / 2 - 0.02, { w: 0.55, h: cH, lit: true });
  K.weldAll();
  K.tie(lintel, fL, -hw + t / 2, GF + 2.15);
  K.hinge(door, -hw + t / 2, GF + 2.15, lintel);
  K.item('sofa', 0.1, GF); K.item('table', 1.9, GF); K.item('chair', 2.6, GF, true);
  K.item('crate_s', 1.2, eave + 0.25); K.item('crate_s', -0.9, eave + 0.25);
  K.hang(0.4, top, ceil, 0.7);
  return K;
}

function buildTownhouse(x, y, flip, rec) {
  const K = HKit(x, flip, rec, y || 0);
  const hw = 3.2, t = 0.25, sty = 'plaster', paint = '#d9c9a6';
  const fnd = K.slab(-hw - 0.1, hw + 0.1, GF, GF, { style: 'foundation', floor: 'none', ceiling: false });
  const f1 = GF + ST + 0.25, f2 = f1 + ST, roofTop = f2 + 0.3;
  // ground floor: hall with stairs up, and a kitchen
  K.back(-hw + t, hw - t, GF, GF + ST, { style: 'paint', col: '#c7d0c2', dado: 1.0,
    deco: [{ t: 'stairs', x0: -2.8, y0: -1.5, x1: -0.3, y1: 1.5 }, { t: 'kitchen', x: 1.15, y: -1.5, w: 2.3 }, { t: 'clock', x: -0.1, y: 0.8 }, { t: 'switch', x: -2.85, y: -0.4 }] });
  const door = K.door(-hw + t / 2, GF, GF + 2.15, { style: 'glazed', paint: '#2f4f5f' });
  const lintel = K.wall(-hw + t / 2, GF + 2.15, GF + ST, sty, 1, { paint });
  K.wall(hw - t / 2, GF, GF + 0.95, sty, -1, { paint });
  K.win(hw - t / 2, GF + 0.95, GF + 2.25, -1, { curtain: '#b8b090' });
  K.wall(hw - t / 2, GF + 2.25, GF + ST, sty, -1, { paint });
  const s1 = K.slab(-hw - 0.1, hw + 0.1, f1, 0.25, { floor: 'carpet', floorCol: '#5a4a6a' });
  // balcony slab off the first floor
  K.slab(hw + 0.1, hw + 1.6, f1, 0.25, { floor: 'tiles', ceiling: false, seed: 3 });
  K.put('brail', hw + 1.57, f1 + 0.5, { h: 1.0, w: 1.45 });
  // first floor: bedroom with damask paper
  K.back(-hw + t, hw - t, f1, f2 - 0.25, { style: 'damask', col: '#8c9db0', col2: '#7a8ba0', cornice: true,
    deco: [{ t: 'win', x: -1.4, y: 0.2, w: 1.0, h: 1.2, curtain: '#e0d8c0' }, { t: 'bookcase', x: 1.6, y: -1.37, w: 1.0, h: 2.0 }, { t: 'pic', x: 0.2, y: 0.4, w: 0.7, h: 0.5, art: 2 }, { t: 'lamp', x: 0.2, y: 1.37 }] });
  K.wall(-hw + t / 2, f1, f1 + 0.95, sty, 1, { paint });
  K.win(-hw + t / 2, f1 + 0.95, f1 + 2.25, 1, { curtain: '#e0d8c0' });
  K.wall(-hw + t / 2, f1 + 2.25, f2 - 0.25, sty, 1, { paint });
  const bdoor = K.door(hw - t / 2, f1, f1 + 2.15, { style: 'glazed', paint: '#2f4f5f' });
  const blintel = K.wall(hw - t / 2, f1 + 2.15, f2 - 0.25, sty, -1, { paint });
  // flat roof with a parapet
  K.slab(-hw - 0.1, hw + 0.1, f2 + 0.05, 0.3, { floor: 'none', paint: '#6f7275' });
  K.wall(-hw + t / 2 - 0.1, f2 + 0.05, f2 + 0.75, sty, 1, { paint, inside: false });
  K.wall(hw - t / 2 + 0.1, f2 + 0.05, f2 + 0.75, sty, -1, { paint, inside: false });
  K.put('bchimney', -1.2, f2 + 0.05 + 0.75, { w: 0.5, h: 1.5 });
  K.weldAll();
  K.tie(lintel, fnd, -hw + t / 2, GF + 2.15);
  K.tie(blintel, s1, hw - t / 2, f1 + 2.15);
  K.hinge(door, -hw + t / 2, GF + 2.15, lintel);
  K.hinge(bdoor, hw - t / 2, f1 + 2.15, blintel);
  K.item('table', 0.5, GF); K.item('chair', 1.6, GF, true);
  K.item('bed', -0.2, f1); K.item('crate_s', 2.4, f1 + 0.25);
  K.item('acunit', 1.5, f2 + 0.05 + 0.3);
  K.hang(0.2, GF + ST, s1, 0.6);
  return K;
}

function buildBarn(x, y, flip, rec) {
  const K = HKit(x, flip, rec, y || 0);
  const hw = 4.0, t = 0.16, paint = '#8a2f24', top = GF + 3.4;
  const fL = K.slab(-hw - 0.1, 0, GF, GF, { style: 'foundation', floor: 'none', ceiling: false });
  K.slab(0, hw + 0.1, GF, GF, { style: 'foundation', floor: 'none', ceiling: false, seed: 4 });
  K.back(-hw + t, hw - t, GF, top, { style: 'planks', col: '#5a3d26',
    deco: [{ t: 'stall', x0: 0.6, x1: 3.6, y: -1.7 }, { t: 'tools', x: -3.3, y: 0.9, n: 4 }, { t: 'hay', x: 2.1, y: -1.7, w: 2.6, h: 0.7 }, { t: 'lamp', x: -1.5, y: 1.7 }] });
  const bd = K.door(-hw + t / 2, GF, GF + 2.6, { style: 'barn', paint, t: 0.1 });
  const above = K.wall(-hw + t / 2, GF + 2.6, top, 'timber', 1, { paint, inside: false });
  K.wall(hw - t / 2, GF, top, 'timber', -1, { paint, inside: false, t });
  // hayloft on a post
  K.put('bbeam', -0.05, (GF + top - 0.2) / 2, { len: top - 0.2 - GF, h: 0.18, style: 'timber', vert: true });
  K.slab(-0.14, hw - t, top, 0.2, { style: 'timber', floor: 'boards', ceiling: false });
  K.roof(hw, top, 40, 0.4, { style: 'metal', paint: '#8a8f94', t: 0.16 });
  K.put('bback', 0, top, { pts: vpoly(-hw, 0, hw, 0, 0, hw * Math.tan(40 * Math.PI / 180)), style: 'attic', col: '#5a3d26' });
  K.weldAll();
  K.tie(above, fL, -hw + t / 2, GF + 2.6);
  K.hinge(bd, -hw + t / 2, GF + 2.6, above);
  for (const [lx, ly] of [[0.9, top + 0.3], [2.0, top + 0.3], [1.45, top + 0.9], [3.1, top + 0.3]]) K.item('haybale', lx, ly);
  K.item('haybale', 2.6, GF + 0.3); K.item('haybale', 2.6, GF + 0.9);
  if (!rec) spawnItem('pitchfork', K.X(-1.4), (y || 0) + GF + 0.4, flip, Math.PI / 2 - 0.25);
  return K;
}

function buildBunker(x, y, flip, rec) {
  const K = HKit(x, flip, rec, y || 0);
  const hw = 3.0, t = 0.4, top = GF + 2.7;
  const fnd = K.slab(-hw - 0.15, hw + 0.15, GF, GF, { style: 'foundation', floor: 'none', ceiling: false });
  K.back(-hw + t, hw - t, GF, top, { style: 'concrete', col: '#6b6e70',
    deco: [{ t: 'map', x: -0.6, y: 0.2, w: 1.2, h: 0.8 }, { t: 'crates', x: 0.3, y: -1.35, n: 4 }, { t: 'pipe', a: [-2.6, 1.15], b: [2.6, 1.15] }, { t: 'text', str: 'SECTOR 7', x: -1.6, y: 0.9, s: 0.22, c: 'rgba(230,220,150,0.55)' }, { t: 'lamp', x: 0, y: 1.35 }] });
  const door = K.door(-hw + t / 2, GF, GF + 2.0, { style: 'steel', paint: '#4a5040', t: 0.08 });
  const lintel = K.wall(-hw + t / 2, GF + 2.0, top, 'concrete', 1, { t, wallIn: '#7a7d80' });
  const sill = K.wall(hw - t / 2, GF, GF + 1.25, 'concrete', -1, { t, wallIn: '#7a7d80' });
  const head = K.wall(hw - t / 2, GF + 1.5, top, 'concrete', -1, { t, wallIn: '#7a7d80' });     // firing slit below
  K.slab(-hw - 0.2, hw + 0.2, top + 0.5, 0.5, { floor: 'none', paint: '#6f7275', ceilCol: '#7a7d80' });
  K.weldAll();
  K.tie(lintel, fnd, -hw + t / 2, GF + 2.0);
  K.tie(head, sill, hw - t / 2, GF + 1.37);
  K.hinge(door, -hw + t / 2, GF + 2.0, lintel);
  for (const [lx, ly] of [[3.7, 0.12], [4.45, 0.12], [4.05, 0.36], [3.7, 0.6], [4.45, 0.6], [4.05, 0.84]]) K.item('sandbag', lx, ly);
  for (const [lx, ly] of [[-1.5, top + 0.62], [-0.75, top + 0.62], [0, top + 0.62], [0.75, top + 0.62], [1.5, top + 0.62]]) K.item('sandbag', lx, ly);
  K.item('mcrate', -1.8, GF + 0.36);
  return K;
}

function buildGasStation(x, y, flip, rec) {
  const K = HKit(x, flip, rec, y || 0);
  // forecourt canopy on steel columns
  K.slab(-7.6, -0.2, 0.2, 0.2, { floor: 'none', ceiling: false, paint: '#5f6266' });
  for (const lx of [-6.15, -1.65]) K.put('bbeam', lx, 0.2 + 2.4, { len: 4.8, h: 0.22, style: 'steel', vert: true, paint: '#d8d8d4' });
  K.slab(-7.6, -0.2, 5.0 + 0.55, 0.55, { style: 'canopy', floor: 'none', ceiling: false, text: 'FUEL · OPEN 24H' });
  // mini mart
  const x0 = 0.5, x1 = 6.6, t = 0.25, top = GF + ST;
  K.slab(x0 - 0.1, x1 + 0.1, GF, GF, { style: 'foundation', floor: 'none', ceiling: false });
  K.back(x0 + t, x1 - t, GF, top, { style: 'paint', col: '#e2e0d8',
    deco: [{ t: 'shopshelf', x: 2.3 - 3.55, y: -1.5, w: 1.6, h: 1.8 }, { t: 'cooler', x: 4.6 - 3.55, y: -1.5, w: 1.2 }, { t: 'counter', x: 5.6 - 3.55, y: -1.5, w: 1.3 },
      { t: 'poster', x: 2.3 - 3.55, y: 0.95, w: 1.1, h: 0.5, str: 'SALE', sub: '2 FOR 1 SNACKS', c: '#c42b28' }, { t: 'clock', x: 5.6 - 3.55, y: 0.95 }] });
  K.wall(x0 + t / 2, GF, GF + 0.4, 'plaster', 1, { paint: '#e8e4da' });
  K.win(x0 + t / 2, GF + 0.4, GF + 2.6, 1, { style: 'shop', frame: '#3a3d42' });
  K.wall(x0 + t / 2, GF + 2.6, top, 'plaster', 1, { paint: '#e8e4da' });
  K.wall(x1 - t / 2, GF, top, 'brick', -1);
  K.slab(x0 - 0.1, x1 + 0.1, top + 0.3, 0.3, { floor: 'none', paint: '#6f7275' });
  K.put('bsign', (x0 + x1) / 2, top + 0.3 + 0.35, { w: 3.2, h: 0.7, text: ['MINI MART'], bg: '#1f4e8c' });
  // price sign on a pole
  K.put('bbeam', -9.0, 2.5, { len: 5.0, h: 0.18, style: 'steel', vert: true, paint: '#d8d8d4' });
  K.put('bsign', -9.0, 5.0 + 0.6, { w: 1.8, h: 1.2, text: ['REG 3.49', 'DSL 3.89'], bg: '#c42b28' });
  K.weldAll();
  K.item('fuelpump', -4.6, 0.2); K.item('fuelpump', -3.2, 0.2);
  K.item('crate_s', 5.0, GF + 0.25);
  for (let i = 0; i < 3; i++) K.item('tire', 7.3, 0.36 + i * 0.5);
  return K;
}

function buildTower(x, y, flip, rec) {
  const K = HKit(x, flip, rec, y || 0);
  const hw = 1.2, p1 = 5.0, p2 = 7.4;
  for (const lx of [-hw, hw]) K.put('bbeam', lx, p1 / 2, { len: p1, h: 0.2, style: 'timber', vert: true });
  K.put('bback', 0, p1 / 2, { w: hw * 2 - 0.2, h: p1, style: 'lattice', col: '#6a4a2c', z: 8.8, deco: [{ t: 'ladder', x: 0.4, y0: -p1 / 2, y1: p1 / 2 }] });
  K.slab(-hw - 0.4, hw + 0.4, p1 + 0.2, 0.2, { style: 'timber', floor: 'boards', ceiling: false });
  for (const lx of [-hw, hw]) K.put('bbeam', lx, p1 + 0.2 + (p2 - p1 - 0.2) / 2, { len: p2 - p1 - 0.2, h: 0.16, style: 'timber', vert: true });
  K.put('brail', -hw - 0.37, p1 + 0.7, { h: 1.0, w: 0.01 }, true);
  K.put('brail', hw + 0.37, p1 + 0.7, { h: 1.0, w: 0.01 });
  K.slab(-hw - 0.5, hw + 0.5, p2 + 0.16, 0.16, { style: 'timber', floor: 'none', ceiling: false });
  K.weldAll();
  return K;
}

function buildTownStreet(x, y, flip) {
  const f = flip ? -1 : 1, Y = (lx) => groundMax(x + lx * f - 4, x + lx * f + 4);
  buildTownhouse(x - 16 * f, Y(-16), flip);
  new Item(ITEM.streetlamp, x - 10.6 * f, groundY(x - 10.6 * f), flip);
  new Item(ITEM.bench, x - 9.2 * f, groundY(x - 9.2 * f) + 0.02, flip);
  buildHouse(x - 3 * f, Y(-3), flip);
  new Item(ITEM.streetlamp, x + 2.6 * f, groundY(x + 2.6 * f), !flip);
  buildGasStation(x + 14 * f, Y(14), flip);
  for (const lx of [-12.5, -8, 1, 4.8]) new Dummy(x + lx * f, groundY(x + lx * f), Math.random() < 0.5 ? 1 : -1);
}

/* ---------- catalog: pictures drawn from the same parts the preset spawns ---------- */
function recordBuild(fn) { const K = fn(0, 0, false, true); return K.rec; }
function drawRecord(ctx, rec, flip) {
  const rows = rec.map((r) => {
    if (r.item) return { r, z: ITEM[r.item] && ITEM[r.item].z != null ? ITEM[r.item].z : 12 };
    const p = Object.assign({}, COMP[r.type].defaults, r.p);
    return { r, p, z: COMP[r.type].z ? COMP[r.type].z(p) : 9 };
  }).sort((a, b) => a.z - b.z);
  ctx.save(); if (flip) ctx.scale(-1, 1);
  for (const { r, p } of rows) {
    ctx.save(); ctx.translate(r.x, r.y); if (r.ang) ctx.rotate(r.ang);
    if (r.mirror) ctx.scale(-1, 1);
    try {
      if (r.item) { const d = ITEM[r.item]; if (d.draw) d.draw(ctx, { st: { on: true }, sy: 1, def: d }); }
      else COMP[r.type].draw(ctx, p, { st: {}, sy: r.mirror ? -1 : 1 });
    } catch (e) { /* a picture never breaks the catalog */ }
    ctx.restore();
  }
  ctx.restore();
}
function recordBounds(rec) {
  let x0 = 1e9, y0 = 0, x1 = -1e9, y1 = -1e9;
  for (const r of rec) {
    if (r.item) { x0 = Math.min(x0, r.x - 0.5); x1 = Math.max(x1, r.x + 0.5); y1 = Math.max(y1, r.y + 0.5); continue; }
    const p = Object.assign({}, COMP[r.type].defaults, r.p);
    let b;
    if (r.type === 'bback' && p.pts) b = polyBounds(p.pts);
    else if (r.type === 'bslab' || r.type === 'bback') b = [-p.w / 2, -(p.t || p.h) / 2, p.w / 2, (p.t || p.h) / 2];
    else if (r.type === 'broof') { const c = Math.abs(Math.cos(r.ang)) * p.len / 2, s = Math.abs(Math.sin(r.ang)) * p.len / 2; b = [-c, -s, c, s]; }
    else if (r.type === 'bbeam') b = p.vert ? [-p.h / 2, -p.len / 2, p.h / 2, p.len / 2] : [-p.len / 2, -p.h / 2, p.len / 2, p.h / 2];
    else { const w = p.w || p.t || 0.3, h = p.h || 0.3; b = [-w / 2, -h / 2, w / 2, h / 2]; }
    x0 = Math.min(x0, r.x + b[0]); x1 = Math.max(x1, r.x + b[2]); y1 = Math.max(y1, r.y + b[3]);
  }
  return [x0 - 0.2, -0.05, x1 + 0.2, y1 + 0.2];
}
const HPRESETS = [
  ['house', 'House', 'Brick cottage built from parts: foundation, walls, a hung door, a curtained window, joisted ceiling, an attic, a tiled roof and a smoking chimney.', buildHouse],
  ['townhouse', 'Townhouse', 'Two rendered storeys: hall and kitchen below, bedroom and balcony above, flat roof with a parapet. All parts, all breakable.', buildTownhouse],
  ['barn', 'Barn', 'Plank barn with a hayloft on a post, a hung barn door and a tin roof. Burns.', buildBarn],
  ['bunker', 'Bunker', 'Thick concrete pillbox with a firing slit, a steel door and sandbags on the roof. Takes a lot to crack.', buildBunker],
  ['gasstation', 'Gas Station', 'Canopy on steel columns, explosive fuel pumps, a mini mart with a plate-glass front, shelves and a lit sign.', buildGasStation],
  ['tower', 'Watchtower', 'Timber posts with cross bracing and a ladder, a railed platform and a lookout roof. Good for fall testing.', buildTower],
];
for (const [id, name, desc, fn] of HPRESETS) {
  const rec = recordBuild(fn), bb = recordBounds(rec);
  defItem({ id, name, desc, cat: 'structures', ground: true, bb, spawn: (x, y, f) => fn(x, groundMax(x + bb[0], x + bb[2]), f), ghost: (ctx, flip) => drawRecord(ctx, rec, flip), icon: (ctx) => drawRecord(ctx, rec, false) });
}
{
  const rec = [...recordBuild(buildTownhouse).map((r) => Object.assign({}, r, { x: r.x - 16 })), ...recordBuild(buildHouse).map((r) => Object.assign({}, r, { x: r.x - 3 })), ...recordBuild(buildGasStation).map((r) => Object.assign({}, r, { x: r.x + 14 }))];
  defItem({ id: 'townstreet', name: 'Town Street', desc: 'A whole street of part-built buildings, lamps, a bench and some locals.', cat: 'structures', ground: true, bb: recordBounds(rec),
    spawn: (x, y, f) => buildTownStreet(x, 0, f), ghost: (ctx, flip) => drawRecord(ctx, rec, flip), icon: (ctx) => drawRecord(ctx, rec, false) });
}
