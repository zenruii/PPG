'use strict';
/* ============================================================
   Vehicle part types (see components.js for how parts join and run)
   panel   any flat piece with an outline: body panels, doors, bumpers,
           frame rails, floors, armour plates, interior trim
   window  glass with an outline
   wheel   tyres, track road wheels, sprockets, idlers
   engine, seat, cannon, light, fuel, ammo
   Coordinates are part-local, for a part facing right.
   ============================================================ */

/* ---------------------------------------------------------------- panel */
const FINISH_DENSITY = { gloss: 60, matte: 70, frame: 220, tread: 160, rubber: 50, chrome: 70, canvas: 12, wood: 45, cabin: 6, hull: 6, plain: 60 };
function panelArea(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; }
defComp('panel', {
  mat: 'sheet',
  defaults: { pts: [[-0.5, -0.3], [0.5, -0.3], [0.5, 0.3], [-0.5, 0.3]], paint: '#7d8288', finish: 'gloss', layer: 'shell' },
  layer: (p) => p.layer || 'shell',
  z: (p) => p.z != null ? p.z : p.layer === 'base' ? 17 : p.layer === 'inner' ? 8 : 24,
  fix: (p) => [{ poly: ccw(p.pts) }],
  mass: (p) => p.mass || panelArea(p.pts) * (p.armor >= 8 ? 180 + p.armor * 5 : FINISH_DENSITY[p.finish] || 60),
  init(it, p) {
    if (p.layer === 'inner') return;
    if (p.finish === 'canvas') it.body.getUserData().flammable = true;
    partHp(it, p.hp || (p.armor >= 8 ? 160 + p.armor * 2.4 : p.finish === 'frame' ? 420 : 70), { shot: p.armor >= 8 ? 0.02 : p.finish === 'frame' ? 0.05 : 0.22, armor: p.armor || 0 });
  },
  draw: drawPanel,
});

function drawPanel(ctx, p, it) {
  const pts = flatPts(p.pts);
  const [x0, y0, x1, y1] = polyBounds(p.pts);
  const fin = p.finish || 'gloss';
  ctx.save();
  if (p.arches && p.arches.length) {
    // wheel arches are cut out of the outline so the wheel shows through
    ctx.beginPath(); ctx.rect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    for (const a of p.arches) { ctx.moveTo(a.x + a.r, a.y); ctx.arc(a.x, a.y, a.r, 0, TAU, true); }
    ctx.clip('evenodd');
  }
  polyPath(ctx, pts);
  const base = p.paint || '#7d8288';
  ctx.fillStyle = base; ctx.fill();
  ctx.save(); polyPath(ctx, pts); ctx.clip();
  const H = y1 - y0 || 1;
  switch (fin) {
    case 'gloss': case 'chrome': {
      const g = ctx.createLinearGradient(0, y1, 0, y0);
      g.addColorStop(0, fin === 'chrome' ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.2)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.03)'); g.addColorStop(0.55, 'rgba(0,0,0,0.02)'); g.addColorStop(1, 'rgba(0,0,0,0.32)');
      ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, H);
      // a soft reflection of the horizon runs along the side
      const ry = p.reflect != null ? p.reflect : y0 + H * 0.62;
      ctx.fillStyle = fin === 'chrome' ? 'rgba(40,44,50,0.45)' : 'rgba(255,255,255,0.09)'; ctx.fillRect(x0, ry - H * 0.05, x1 - x0, H * 0.05);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x0, ry, x1 - x0, Math.min(0.012, H * 0.03));
      break;
    }
    case 'matte': {
      const g = ctx.createLinearGradient(0, y1, 0, y0);
      g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
      ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, H);
      ctx.fillStyle = 'rgba(0,0,0,0.05)';
      for (let i = 0; i < 14; i++) ctx.fillRect(lerp(x0, x1, hash(i, p.seed || 3)), lerp(y0, y1, hash(i, 9)), 0.08, 0.03);
      break;
    }
    case 'frame': {
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x0, y0 + H * 0.35, x1 - x0, H * 0.3);
      for (let x = x0 + 0.25; x < x1 - 0.1; x += 0.45) fillRR(ctx, x - 0.06, y0 + H * 0.3, 0.12, H * 0.4, H * 0.18, 'rgba(0,0,0,0.55)');
      for (let x = x0 + 0.1; x < x1; x += 0.22) for (const y of [y0 + H * 0.15, y1 - H * 0.15]) fillCircle(ctx, x, y, 0.009, 'rgba(255,255,255,0.18)');
      break;
    }
    case 'tread': {
      for (let x = x0 + 0.05; x < x1; x += 0.1) for (let y = y0 + 0.03; y < y1; y += 0.06) line(ctx, x - 0.02, y - 0.01, x + 0.02, y + 0.01, 'rgba(255,255,255,0.12)', 0.008);
      break;
    }
    case 'rubber': {
      const g = ctx.createLinearGradient(0, y1, 0, y0);
      g.addColorStop(0, 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
      ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, H);
      break;
    }
    case 'canvas': {
      for (let x = x0 + 0.15; x < x1; x += 0.32) { const g = ctx.createLinearGradient(x - 0.16, 0, x + 0.16, 0); g.addColorStop(0, 'rgba(0,0,0,0.14)'); g.addColorStop(0.5, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0.14)'); ctx.fillStyle = g; ctx.fillRect(x - 0.16, y0, 0.32, H); }
      for (let y = y0 + 0.08; y < y1; y += 0.06) line(ctx, x0, y, x1, y + 0.004, 'rgba(0,0,0,0.05)', 0.006);
      break;
    }
    case 'wood': {
      for (let y = y0 + 0.1; y < y1; y += 0.1) line(ctx, x0, y, x1, y, 'rgba(30,15,8,0.5)', 0.01);
      grainPoly(ctx, pts, 'rgba(40,20,8,0.25)', 0.025);
      break;
    }
    case 'cabin': case 'hull': {
      // the far side of the cabin, seen past the occupants
      const dark = fin === 'hull';
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.18)'; ctx.fillRect(x0, y0, x1 - x0, H);
      if (dark) {
        for (let x = x0 + 0.3; x < x1; x += 0.55) line(ctx, x, y0, x, y1, 'rgba(255,255,255,0.035)', 0.06);
        line(ctx, x0, y0 + H * 0.72, x1, y0 + H * 0.72, 'rgba(255,255,255,0.05)', 0.03);
        for (let x = x0 + 0.1; x < x1; x += 0.3) fillCircle(ctx, x, y0 + H * 0.72, 0.014, 'rgba(0,0,0,0.5)');
      } else {
        for (let x = x0 + 0.06; x < x1; x += 0.09) line(ctx, x, y0, x, y1, 'rgba(255,255,255,0.025)', 0.03);
      }
      break;
    }
  }
  if (p.armor >= 8) {
    // rolled steel: mottled, with camouflage if painted on
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let i = 0; i < 18; i++) ctx.fillRect(lerp(x0, x1, hash(i, (p.seed || 1) + 2)), lerp(y0, y1, hash(i, (p.seed || 1) + 7)), 0.12, 0.05);
    if (p.camo) {
      const cols = p.camo;
      for (let i = 0; i < 6; i++) {
        const cx = lerp(x0, x1, hash(i, (p.seed || 1) * 3.1)), cy = lerp(y0, y1, hash(i, (p.seed || 1) * 1.7));
        ctx.fillStyle = cols[i % cols.length];
        ctx.beginPath(); ctx.ellipse(cx, cy, 0.25 + hash(i, 5) * 0.25, 0.12 + hash(i, 6) * 0.1, hash(i, 8) * 3, 0, TAU); ctx.fill();
      }
    }
  }
  if (p.deco) drawDeco(ctx, p.deco, p, it);
  // damage: dents and scorching darken the panel as it gets beaten up
  if (it && it.st && it.st.maxHp && it.st.hp < it.st.maxHp) { ctx.fillStyle = `rgba(10,8,6,${clamp(1 - it.st.hp / it.st.maxHp, 0, 1) * 0.45})`; ctx.fillRect(x0, y0, x1 - x0, H); }
  ctx.restore();
  polyPath(ctx, pts);
  ctx.strokeStyle = p.edge || (fin === 'cabin' || fin === 'hull' ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.6)'); ctx.lineWidth = fin === 'canvas' ? 0.012 : 0.016; ctx.stroke();
  if (fin !== 'cabin' && fin !== 'hull') { ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 0.006; ctx.stroke(); }
  if (p.armor >= 8 && p.bolts !== false) {
    let cx = 0, cy = 0; for (const q of p.pts) { cx += q[0]; cy += q[1]; } cx /= p.pts.length; cy /= p.pts.length;
    for (const v of p.pts) {
      const dx = cx - v[0], dy = cy - v[1], l = Math.hypot(dx, dy) || 1, k = Math.min(0.07, l * 0.4);
      const bx = v[0] + dx / l * k, by = v[1] + dy / l * k;
      fillCircle(ctx, bx, by, 0.022, 'rgba(20,20,16,0.8)'); fillCircle(ctx, bx - 0.006, by + 0.006, 0.009, 'rgba(255,255,255,0.25)');
    }
  }
  if (p.arches) for (const a of p.arches) {
    // the lip of the arch
    ctx.save(); polyPath(ctx, pts); ctx.clip();
    ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 0.012, 0, TAU); ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.03; ctx.stroke();
    ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 0.035, Math.PI * 0.05, Math.PI * 0.95); ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 0.012; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/* decorations a panel can carry: handles, seams, grilles, insignia, hatches... */
function drawDeco(ctx, list, p, it) {
  for (const d of list) {
    switch (d.t) {
      case 'seam': line(ctx, d.a[0], d.a[1], d.b[0], d.b[1], 'rgba(0,0,0,0.55)', 0.012); line(ctx, d.a[0] + 0.006, d.a[1] - 0.006, d.b[0] + 0.006, d.b[1] - 0.006, 'rgba(255,255,255,0.08)', 0.006); break;
      case 'crease': line(ctx, d.a[0], d.a[1], d.b[0], d.b[1], 'rgba(255,255,255,0.16)', 0.01); line(ctx, d.a[0], d.a[1] - 0.012, d.b[0], d.b[1] - 0.012, 'rgba(0,0,0,0.18)', 0.012); break;
      case 'line': line(ctx, d.a[0], d.a[1], d.b[0], d.b[1], d.c || 'rgba(0,0,0,0.4)', d.w || 0.012); break;
      case 'handle': fillRR(ctx, d.x - 0.08, d.y - 0.018, 0.16, 0.036, 0.016, d.c || 'rgba(20,20,22,0.85)'); line(ctx, d.x - 0.06, d.y + 0.008, d.x + 0.06, d.y + 0.008, 'rgba(255,255,255,0.3)', 0.006); break;
      case 'rect': fillRR(ctx, d.x, d.y, d.w, d.h, d.r || 0, d.c, d.s, d.lw || 0.01); break;
      case 'circle': fillCircle(ctx, d.x, d.y, d.r, d.c, d.s, d.lw || 0.01); break;
      case 'poly': fillPoly(ctx, d.pts.flatMap((q) => q), d.c, d.s, d.lw || 0.01); break;
      case 'grille': {
        fillRR(ctx, d.x, d.y, d.w, d.h, 0.02, '#121315', 'rgba(220,224,228,0.7)', 0.014);
        for (let y = d.y + 0.03; y < d.y + d.h - 0.01; y += 0.035) line(ctx, d.x + 0.01, y, d.x + d.w - 0.01, y, 'rgba(200,205,210,0.45)', 0.008);
        break;
      }
      case 'vents': for (let i = 0; i < (d.n || 4); i++) fillRR(ctx, d.x + i * (d.gap || 0.06), d.y, d.w || 0.035, d.h || 0.14, 0.01, 'rgba(0,0,0,0.6)'); break;
      case 'plate': fillRR(ctx, d.x - 0.13, d.y - 0.045, 0.26, 0.09, 0.01, '#eae7dc', 'rgba(0,0,0,0.6)', 0.008); fillRR(ctx, d.x - 0.11, d.y - 0.02, 0.22, 0.04, 0, 'rgba(30,40,90,0.65)'); break;
      case 'star': {
        const s = d.s || 0.22;
        if (d.ring !== false) fillCircle(ctx, d.x, d.y, s * 1.15, null, d.c || '#e8e6dc', s * 0.15);
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.39 : s; ctx.lineTo(d.x + Math.cos(a) * r, d.y + Math.sin(a) * r); }
        ctx.closePath(); ctx.fillStyle = d.c || '#e8e6dc'; ctx.fill();
        break;
      }
      case 'cross': {
        const a = d.s || 0.2, w = a * 0.35;
        ctx.fillStyle = '#e8e6dc';
        ctx.fillRect(d.x - a - 0.03, d.y - w - 0.03, (a + 0.03) * 2, (w + 0.03) * 2); ctx.fillRect(d.x - w - 0.03, d.y - a - 0.03, (w + 0.03) * 2, (a + 0.03) * 2);
        ctx.fillStyle = '#16171a';
        ctx.fillRect(d.x - a, d.y - w, a * 2, w * 2); ctx.fillRect(d.x - w, d.y - a, w * 2, a * 2);
        break;
      }
      case 'wheel': {
        // steering wheel seen edge-on, on its column
        line(ctx, d.x, d.y, d.x + 0.22, d.y - 0.18, '#1c1d20', 0.03);
        ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(-0.45);
        ctx.beginPath(); ctx.ellipse(0, 0, 0.035, 0.17, 0, 0, TAU); ctx.strokeStyle = '#1c1d20'; ctx.lineWidth = 0.03; ctx.stroke();
        ctx.restore();
        break;
      }
      case 'hatch': {
        fillRR(ctx, d.x - d.w / 2, d.y, d.w, d.h || 0.06, 0.02, d.c || 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.5)', 0.01);
        fillCircle(ctx, d.x - d.w / 2 + 0.04, d.y + (d.h || 0.06) / 2, 0.018, 'rgba(0,0,0,0.6)');
        break;
      }
      case 'rivets': { const n = Math.max(2, Math.round(Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) / (d.step || 0.12))); for (let i = 0; i <= n; i++) { const t = i / n; fillCircle(ctx, lerp(d.a[0], d.b[0], t), lerp(d.a[1], d.b[1], t), d.r || 0.012, 'rgba(0,0,0,0.45)'); } break; }
      case 'stripe': ctx.fillStyle = d.c; ctx.fillRect(d.x0, d.y, d.x1 - d.x0, d.h); break;
      case 'text': {
        ctx.save(); ctx.translate(d.x, d.y); ctx.scale(it && it.sy < 0 ? -1 : 1, -1);
        ctx.fillStyle = d.c || '#e8e6dc'; ctx.font = `bold ${d.s || 0.12}px "Chakra Petch", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(d.str, 0, 0); ctx.restore();
        break;
      }
      case 'bows': { // tarp hoops seen through a canvas cover
        for (const x of d.xs) line(ctx, x, d.y0, x, d.y1, 'rgba(0,0,0,0.16)', 0.035);
        break;
      }
    }
  }
}

/* ---------------------------------------------------------------- window */
defComp('window', {
  mat: 'glass',
  defaults: { pts: [[-0.4, -0.25], [0.4, -0.25], [0.4, 0.25], [-0.4, 0.25]], tint: '120,165,200', layer: 'shell' },
  layer: () => 'shell',
  z: (p) => p.z || 24.5,
  fix: (p) => [{ poly: ccw(p.pts) }],
  mass: (p) => panelArea(p.pts) * 30,
  init(it) {
    const ud = it.body.getUserData();
    ud.noStain = true;
    ud.onShot = () => shatterGlass(it, it.body, 7);
    ud.onBlast = (b, k) => { if (k > 0.06) shatterGlass(it, it.body, 7); };
    ud.onShell = ud.onShot;
    ud.onImpact = (b, dv) => { if (dv > 7) shatterGlass(it, it.body, 7); };
  },
  draw(ctx, p) {
    const pts = flatPts(p.pts);
    const [x0, y0, x1, y1] = polyBounds(p.pts);
    const g = ctx.createLinearGradient(x0, y1, x1, y0);
    g.addColorStop(0, `rgba(${p.tint},0.55)`); g.addColorStop(0.5, `rgba(${p.tint},0.32)`); g.addColorStop(1, `rgba(${p.tint},0.5)`);
    fillPoly(ctx, pts, g);
    ctx.save(); polyPath(ctx, pts); ctx.clip();
    // reflections
    const W = x1 - x0, H = y1 - y0;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.moveTo(x0 + W * 0.15, y1); ctx.lineTo(x0 + W * 0.32, y1); ctx.lineTo(x0 + W * 0.12, y0); ctx.lineTo(x0 - W * 0.05, y0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.moveTo(x0 + W * 0.42, y1); ctx.lineTo(x0 + W * 0.48, y1); ctx.lineTo(x0 + W * 0.3, y0); ctx.lineTo(x0 + W * 0.24, y0); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x0, y0, W, H * 0.25);
    ctx.restore();
    fillPoly(ctx, pts, null, p.seal || '#141517', 0.026);
  },
});

/* ---------------------------------------------------------------- wheel */
const WHEEL_STYLE = { car: 'rubber', truck: 'rubber', offroad: 'rubber', road: 'rubber', sprocket: 'metal', idler: 'metal' };
defComp('wheel', {
  mat: 'rubber', joint: 'axle',
  defaults: { r: 0.33, style: 'car', rim: '#b9bec4', drive: true, hz: 4.5, damp: 0.7 },
  z: (p) => p.track ? 20.6 : 19,
  fix: (p) => [{ circle: [p.r], mat: WHEEL_STYLE[p.style] || 'rubber', friction: p.style === 'road' ? 1.6 : 1.3, restitution: 0.05, mask: 0xffff & ~CAT.CREW }],
  mass: (p) => p.mass || (p.style === 'road' ? 160 : p.style === 'sprocket' || p.style === 'idler' ? 180 : 22 + p.r * p.r * 160),
  init(it, p) {
    const ud = it.body.getUserData();
    ud.onShot = (b, pt, dmg) => {
      if (p.flat || !(p.style === 'car' || p.style === 'truck' || p.style === 'offroad')) return;
      const lp = b.getLocalPoint(pt);
      if (Math.hypot(lp.x, lp.y) > p.r * 0.66 && dmg > 6) flatTyre(it);
    };
    ud.onBlast = (b, k) => { if (k > 0.35 && (p.style === 'car' || p.style === 'truck' || p.style === 'offroad')) flatTyre(it); };
    if (p.flat) { p.flat = false; flatTyre(it, true); }
  },
  draw(ctx, p, it) { drawWheel(ctx, p, it); },
});
function flatTyre(it, quiet) {
  const p = it.p;
  if (p.flat || it.dead) return;
  p.flat = true;
  defer(() => {
    if (it.dead) return;
    const b = it.body, f = b.getFixtureList(), m = b.getMass();
    const o = { density: f.getDensity(), friction: f.getFriction() * 0.8, restitution: 0.02, filterGroupIndex: f.getFilterGroupIndex(), filterCategoryBits: f.getFilterCategoryBits(), filterMaskBits: f.getFilterMaskBits(), userData: f.getUserData() };
    b.destroyFixture(f);
    b.createFixture(new PL.Circle(v2(0, 0), p.r * 0.86), o);
    setMass(b, m);
    b.getUserData()._path = null;
    if (!quiet) { const c = b.getPosition(); smoke(c.x, c.y, 4, 0.08, 'rgba(200,200,205,', 0.6); Sound.play('rubber', 0.8); }
  });
}
function drawWheel(ctx, p, it) {
  const r = p.flat ? p.r * 0.9 : p.r, st = p.style;
  if (st === 'sprocket' || st === 'idler') {
    const n = st === 'sprocket' ? 11 : 0;
    if (n) { ctx.fillStyle = '#2c2e31'; ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, rr = i % 2 ? r * 0.86 : r * 1.04; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
    fillCircle(ctx, 0, 0, r * 0.84, p.rim || '#4b4f45', 'rgba(0,0,0,0.6)', 0.014);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; fillCircle(ctx, Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, r * (st === 'idler' ? 0.15 : 0.1), 'rgba(0,0,0,0.55)'); }
    fillCircle(ctx, 0, 0, r * 0.26, shade(p.rim || '#4b4f45', 0.15), 'rgba(0,0,0,0.5)', 0.01);
    fillCircle(ctx, 0, 0, r * 0.1, 'rgba(0,0,0,0.5)');
    return;
  }
  if (st === 'road') {
    fillCircle(ctx, 0, 0, r, '#1f2022', 'rgba(255,255,255,0.08)', 0.01);
    fillCircle(ctx, 0, 0, r * 0.8, p.rim || '#4b5040', 'rgba(0,0,0,0.5)', 0.012);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.012; ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.stroke();
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; fillCircle(ctx, Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.055, 'rgba(15,15,12,0.75)'); }
    fillCircle(ctx, 0, 0, r * 0.26, shade(p.rim || '#4b5040', 0.12), 'rgba(0,0,0,0.45)', 0.01);
    fillCircle(ctx, 0, 0, r * 0.09, 'rgba(0,0,0,0.5)');
    return;
  }
  // tyre: dark sidewall, tread blocks round the edge
  fillCircle(ctx, 0, 0, r, '#151618');
  const lug = st === 'car' ? 28 : 18;
  for (let i = 0; i < lug; i++) {
    const a = i * TAU / lug;
    if (st === 'car') line(ctx, Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94, Math.cos(a) * r, Math.sin(a) * r, '#2a2b2e', 0.012);
    else { ctx.save(); ctx.rotate(a); fillRR(ctx, r * 0.9, -r * 0.07, r * 0.12, r * 0.14, 0.01, '#232427'); ctx.restore(); }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = r * 0.05; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, TAU); ctx.stroke();
  const rr = st === 'car' ? r * 0.64 : r * 0.56;
  if (st === 'car') {
    // alloy: five spokes over a dark brake disc
    fillCircle(ctx, 0, 0, rr, '#2a2c2f');
    fillCircle(ctx, 0, 0, rr * 0.8, '#55595e');
    for (let i = 0; i < 5; i++) {
      ctx.save(); ctx.rotate(i * TAU / 5);
      fillPoly(ctx, [rr * 0.2, -rr * 0.1, rr * 0.98, -rr * 0.2, rr * 0.98, rr * 0.2, rr * 0.2, rr * 0.1], p.rim || '#b9bec4');
      line(ctx, rr * 0.25, rr * 0.04, rr * 0.95, rr * 0.14, 'rgba(255,255,255,0.35)', 0.008);
      ctx.restore();
    }
    ctx.strokeStyle = p.rim || '#b9bec4'; ctx.lineWidth = rr * 0.1; ctx.beginPath(); ctx.arc(0, 0, rr * 0.95, 0, TAU); ctx.stroke();
  } else {
    // pressed steel wheel
    fillCircle(ctx, 0, 0, rr, p.rim || '#d8d8d4', 'rgba(0,0,0,0.5)', 0.012);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.014; ctx.beginPath(); ctx.arc(0, 0, rr * 0.78, 0, TAU); ctx.stroke();
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; fillCircle(ctx, Math.cos(a) * rr * 0.6, Math.sin(a) * rr * 0.6, rr * 0.1, 'rgba(0,0,0,0.55)'); }
    if (st === 'offroad') for (let i = 0; i < 12; i++) { const a = i * TAU / 12; fillCircle(ctx, Math.cos(a) * rr * 0.9, Math.sin(a) * rr * 0.9, 0.009, 'rgba(0,0,0,0.6)'); }
  }
  fillCircle(ctx, 0, 0, rr * 0.3, shade(p.rim || '#b9bec4', -0.15), 'rgba(0,0,0,0.4)', 0.01);
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.3; fillCircle(ctx, Math.cos(a) * rr * 0.19, Math.sin(a) * rr * 0.19, 0.008, '#1b1c1e'); }
}

/* ---------------------------------------------------------------- engine */
defComp('engine', {
  mat: 'metal',
  defaults: { w: 0.7, h: 0.45, style: 'inline', paint: '#3b3e43', accent: '#b02a22', force: 7000, top: 16, hp: 140, hum: 48 },
  layer: () => 'base',
  z: () => 16,
  fix: (p) => [{ box: [p.w / 2, p.h / 2] }],
  mass: (p) => p.mass || p.w * p.h * 600,
  init(it, p) {
    it.st.hp = p.hp;
    it.core = it.body; it.f = it.sy; it.fire = () => fireMachine(machineOf(it));
    Object.defineProperty(it, 'statusText', { get: () => machineStatus(machineOf(it)) });
    const ud = it.body.getUserData();
    const hurt = (d) => {
      if (it.st.dead) return;
      it.st.hp -= d;
      if (it.st.hp <= 0) {
        it.st.dead = true; it.st.hp = 0;
        const c = it.body.getWorldCenter();
        smoke(c.x, c.y, 10, 0.25, 'rgba(40,40,42,', 2.5);
        Sound.play('metal', 0.9);
        if (Math.random() < 0.55) Combat.ignite(it.body, 8);
      }
    };
    ud.onShot = (b, pt, dmg) => hurt(dmg * 0.22);
    ud.onShell = (b, pen) => hurt(pen * 0.8);
    ud.onBlast = (b, k) => hurt(k * 160);
    ud.flammable = false;
  },
  activate(it) { enterMachine(it); },
  update(it, dt, p) {
    const M = machineOf(it);
    const lead = M.engines.find((e) => !e.st.dead) || M.engines[0];
    if (lead === it) driveMachine(M, it, dt);
    else if (it.hum) { it.hum.stop(); it.hum = null; }
    const ud = it.body.getUserData();
    if (ud.burning > 0) it.st.hp -= dt * 4;
    if (it.st.hp < p.hp * 0.45 && Math.random() < (it.st.dead ? 0.35 : 0.12)) {
      const c = it.body.getWorldCenter();
      smoke(c.x, c.y + p.h * 0.4, 1, 0.15, it.st.dead ? 'rgba(25,25,27,' : 'rgba(110,110,115,', 2.2, 0, 0.9);
    }
  },
  onRemove(it) { if (G.vehicle === it) G.vehicle = null; },
  draw(ctx, p, it) { drawEngine(ctx, p, it); },
});
function drawEngine(ctx, p, it) {
  const w = p.w, h = p.h, x0 = -w / 2, y0 = -h / 2, dead = it && it.st && it.st.dead;
  const blk = p.paint, acc = p.accent;
  // oil pan
  fillRR(ctx, x0 + w * 0.12, y0, w * 0.7, h * 0.16, 0.02, shade(blk, -0.25), 'rgba(0,0,0,0.5)', 0.01);
  // block with ribs
  fillRR(ctx, x0 + w * 0.06, y0 + h * 0.14, w * 0.82, h * 0.5, 0.025, blk, 'rgba(0,0,0,0.6)', 0.012);
  for (let x = x0 + w * 0.16; x < x0 + w * 0.84; x += w * 0.12) line(ctx, x, y0 + h * 0.18, x, y0 + h * 0.6, 'rgba(0,0,0,0.25)', 0.012);
  // head and valve cover
  fillRR(ctx, x0 + w * 0.08, y0 + h * 0.62, w * 0.78, h * 0.12, 0.01, shade(blk, 0.1), 'rgba(0,0,0,0.5)', 0.01);
  fillRR(ctx, x0 + w * 0.12, y0 + h * 0.72, w * 0.68, h * 0.17, 0.04, acc, 'rgba(0,0,0,0.55)', 0.012);
  for (let x = x0 + w * 0.2; x < x0 + w * 0.76; x += w * 0.09) line(ctx, x, y0 + h * 0.75, x, y0 + h * 0.86, 'rgba(255,255,255,0.18)', 0.008);
  // intake runners and air box
  if (p.style === 'diesel') {
    fillRR(ctx, x0 + w * 0.15, y0 + h * 0.88, w * 0.5, h * 0.12, 0.03, '#6c6f72', 'rgba(0,0,0,0.5)', 0.01);
    fillCircle(ctx, x0 + w * 0.82, y0 + h * 0.8, h * 0.12, '#8a5a38', 'rgba(0,0,0,0.5)', 0.01);   // turbo
    fillCircle(ctx, x0 + w * 0.82, y0 + h * 0.8, h * 0.05, '#3a2a20');
  } else {
    for (let i = 0; i < 4; i++) fillRR(ctx, x0 + w * (0.2 + i * 0.13), y0 + h * 0.86, w * 0.06, h * 0.1, 0.01, '#8d9196');
    fillRR(ctx, x0 + w * 0.18, y0 + h * 0.93, w * 0.55, h * 0.07, 0.02, '#2b2d30');
  }
  // exhaust manifold (rusty) along the side
  ctx.strokeStyle = '#7a4a2c'; ctx.lineWidth = h * 0.06; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0 + w * 0.2, y0 + h * 0.5); ctx.lineTo(x0 + w * 0.7, y0 + h * 0.5); ctx.quadraticCurveTo(x0 + w * 0.8, y0 + h * 0.5, x0 + w * 0.8, y0 + h * 0.25); ctx.stroke(); ctx.lineCap = 'butt';
  // front pulleys and belt
  const px = x0 + w * 0.94;
  fillCircle(ctx, px, y0 + h * 0.3, h * 0.11, '#5a5e63', 'rgba(0,0,0,0.6)', 0.01);
  fillCircle(ctx, px - w * 0.02, y0 + h * 0.62, h * 0.07, '#5a5e63', 'rgba(0,0,0,0.6)', 0.01);
  line(ctx, px + h * 0.1, y0 + h * 0.3, px + h * 0.06, y0 + h * 0.62, '#151617', 0.016);
  line(ctx, px - h * 0.1, y0 + h * 0.3, px - h * 0.08, y0 + h * 0.62, '#151617', 0.016);
  fillCircle(ctx, px, y0 + h * 0.3, h * 0.035, '#2b2d30');
  if (dead) { ctx.fillStyle = 'rgba(15,12,10,0.55)'; ctx.fillRect(x0, y0, w, h); }
}

/* ---------------------------------------------------------------- seat */
defComp('seat', {
  mat: 'plastic',
  defaults: { style: 'car', color: '#3c3f46', role: 'passenger', hx: 0, hy: 0.12, recline: 0.28, legs: [1.25, -1.35] },
  layer: () => 'base',
  z: () => 17.5,
  fix: (p) => p.style === 'crew' ? [{ box: [0.16, 0.04, 0, 0] }, { box: [0.03, 0.16, -0.17, 0.14, 0], density: 30 }]
    : p.style === 'bench' ? [{ box: [0.26, 0.07, 0, 0] }, { box: [0.05, 0.3, -0.27, 0.26, 0.22] }]
    : [{ box: [0.23, 0.07, 0, 0] }, { box: [0.05, 0.3, -0.25, 0.27, 0.25] }],
  mass: (p) => p.style === 'crew' ? 10 : 18,
  init(it, p) {
    Object.defineProperty(it, 'statusText', { get: () => it.occ && !it.occ.dead ? `${it.occ.name} · ${it.occ.statusText}` : 'Empty seat' });
    partHp(it, 60, { shot: 0.25 });
  },
  update(it) {
    const d = it.occ;
    if (!d) return;
    if (d.dead || !d.seat || d.seat._dead) { if (d.seat && d.seat._dead) unseatDummy(d); it.occ = null; return; }
    const F = d.seat.getReactionForce(1 / DT);
    if (Math.hypot(F.x, F.y) > 9000) { unseatDummy(d); it.occ = null; }
  },
  onRemove(it) { if (it.occ && !it.occ.dead) unseatDummy(it.occ); },
  draw(ctx, p) {
    if (p.style === 'crew') {
      line(ctx, 0, -0.04, 0, -0.3, '#3d4044', 0.03);
      fillRR(ctx, -0.17, -0.04, 0.34, 0.08, 0.02, p.color, 'rgba(0,0,0,0.55)', 0.01);
      fillRR(ctx, -0.2, 0.0, 0.06, 0.3, 0.02, shade(p.color, 0.08), 'rgba(0,0,0,0.5)', 0.01);
      return;
    }
    const c = p.color, wide = p.style === 'bench';
    // rails and frame
    fillRR(ctx, -0.22, -0.09, 0.42, 0.03, 0.01, '#2a2b2e');
    // cushion
    fillRR(ctx, wide ? -0.27 : -0.24, -0.07, wide ? 0.52 : 0.48, 0.14, 0.05, c, 'rgba(0,0,0,0.55)', 0.01);
    line(ctx, -0.18, 0.02, 0.18, 0.02, 'rgba(255,255,255,0.08)', 0.01);
    // backrest, leaning back
    ctx.save(); ctx.translate(-0.24, 0.0); ctx.rotate(0.25);
    fillRR(ctx, -0.06, 0.02, 0.12, 0.56, 0.05, c, 'rgba(0,0,0,0.55)', 0.01);
    line(ctx, -0.02, 0.08, -0.02, 0.5, 'rgba(255,255,255,0.08)', 0.01);
    if (!wide) { line(ctx, 0, 0.58, 0, 0.64, '#8d9196', 0.012); fillRR(ctx, -0.05, 0.62, 0.1, 0.14, 0.04, shade(c, 0.05), 'rgba(0,0,0,0.5)', 0.01); }
    ctx.restore();
  },
});

/* ---------------------------------------------------------------- cannon */
defComp('cannon', {
  mat: 'metal', joint: 'mount',
  defaults: { cal: 75, len: 2.9, r: 0.045, mantlet: [0.2, 0.22], pen: 95, reload: 3.2, recoil: 220, elev: [-0.12, 0.32], he: { r: 2.4, power: 50, dmg: 120 }, paint: '#5c6138', brake: false, sleeve: false, armor: 80 },
  layer: () => 'shell',
  z: () => 24.6,
  fix: (p) => [{ box: [p.len / 2, p.r, p.len / 2, 0] }, { box: [p.mantlet[0], p.mantlet[1], p.mantlet[0] * 0.4, 0] }],
  mass: (p) => p.mass || p.cal * 3.2,
  init(it) { Object.defineProperty(it, 'statusText', { get: () => it.st.out ? 'Gun knocked out' : it.cool > 0 ? `Reloading ${it.cool.toFixed(1)} s` : 'Loaded' }); },
  activate(it) { fireCannon(it); },
  draw(ctx, p, it) {
    const rt = it && it.st && it.st.recoilT != null ? it.st.recoilT : -9;
    const rk = clamp(1 - (G.time - rt) / 0.35, 0, 1);
    ctx.save(); ctx.translate(-Math.sin(rk * Math.PI * 0.5) * 0.3, 0);
    const r = p.r, L = p.len, col = p.paint;
    fillRR(ctx, 0, -r, L, r * 2, r * 0.5, shade(col, -0.08), 'rgba(0,0,0,0.55)', 0.016);
    line(ctx, 0.1, r * 0.4, L - 0.1, r * 0.4, 'rgba(255,255,255,0.12)', 0.01);
    if (p.sleeve) { for (let i = 1; i < 5; i++) fillRR(ctx, L * i / 5.3, -r * 1.25, 0.07, r * 2.5, 0.01, shade(col, -0.25)); fillRR(ctx, L - 0.12, -r * 1.3, 0.1, r * 2.6, 0.01, shade(col, -0.35)); }
    if (p.brake) { fillRR(ctx, L - 0.28, -r * 2, 0.28, r * 4, 0.02, shade(col, -0.25), 'rgba(0,0,0,0.6)', 0.012); line(ctx, L - 0.14, -r * 2, L - 0.14, r * 2, 'rgba(0,0,0,0.6)', 0.03); }
    if (!p.brake && !p.sleeve) fillRR(ctx, L - 0.16, -r * 1.25, 0.16, r * 2.5, 0.01, shade(col, -0.25));
    ctx.restore();
    const mw = p.mantlet[0], mh = p.mantlet[1];
    fillRR(ctx, -mw * 0.6, -mh, mw * 2, mh * 2, 0.04, shade(col, 0.03), 'rgba(0,0,0,0.55)', 0.018);
    for (const [bx, by] of [[-mw * 0.4, mh * 0.75], [mw * 1.2, mh * 0.75], [-mw * 0.4, -mh * 0.75], [mw * 1.2, -mh * 0.75]]) fillCircle(ctx, bx, by, 0.024, 'rgba(20,20,16,0.8)');
  },
});

/* ---------------------------------------------------------------- light */
defComp('light', {
  mat: 'glass', joint: 'attach',
  defaults: { kind: 'head', w: 0.07, h: 0.1, layer: 'shell' },
  layer: () => 'shell',
  z: () => 24.7,
  fix: (p) => [{ box: [p.w, p.h] }],
  mass: () => 2,
  init(it) {
    const ud = it.body.getUserData();
    ud.noStain = true;
    ud.onShot = () => { if (!it.st.broken) { it.st.broken = true; Sound.play('glass', 0.6); const c = it.body.getPosition(); debrisBurst(c.x, c.y, 0, 1, 8, 'rgba(230,230,220,0.8)', 2, 0.015); } };
    ud.onBlast = (b, k) => { if (k > 0.1) ud.onShot(); };
  },
  lightFx(it, p) {
    if (it.st.broken) return;
    const M = it._m, on = (M && M.running) || p.always;
    if (!on) return;
    const c = it.body.getPosition();
    if (p.kind === 'tail') { addLight(c.x, c.y, 0.9, '255,40,30', M && !M.thr ? 0.5 : 0.28); return; }
    const d = it.body.getWorldVector(v2(1, 0));
    addLight(c.x, c.y, 0.5, '255,246,220', 0.7);
    for (let i = 1; i <= 3; i++) addLight(c.x + d.x * i * 1.3, c.y + d.y * i * 1.3 - i * 0.12, 0.8 + i * 0.6, '255,240,205', 0.16 / i);
  },
  draw(ctx, p, it) {
    const on = it && it._m && it._m.running && !(it.st && it.st.broken);
    const broken = it && it.st && it.st.broken;
    fillRR(ctx, -p.w, -p.h, p.w * 2, p.h * 2, Math.min(p.w, p.h) * 0.8, '#c9ccd0', 'rgba(0,0,0,0.6)', 0.01);
    const lens = p.kind === 'tail' ? (on ? '#ff3b2e' : '#a3201a') : p.kind === 'amber' ? '#e09a2a' : (on ? '#fffbe8' : '#dfe6ea');
    fillRR(ctx, -p.w * 0.75, -p.h * 0.75, p.w * 1.5, p.h * 1.5, Math.min(p.w, p.h) * 0.6, broken ? '#2a2b2d' : lens);
    if (!broken) line(ctx, -p.w * 0.4, p.h * 0.4, p.w * 0.2, p.h * 0.5, 'rgba(255,255,255,0.7)', 0.01);
  },
});

/* ---------------------------------------------------------------- fuel tank */
defComp('fuel', {
  mat: 'metal',
  defaults: { w: 0.5, h: 0.22, style: 'tank', paint: '#2f3134' },
  layer: () => 'base',
  z: (p) => p.style === 'jerrycan' ? 23 : 16.5,
  fix: (p) => [{ box: [p.w / 2, p.h / 2] }],
  mass: (p) => p.mass || p.w * p.h * 500,
  init(it, p) {
    const ud = it.body.getUserData();
    it.st.hp = 40; ud.flammable = true;
    const boom = (delay) => {
      if (it.st.boom) return; it.st.boom = true;
      defer(() => {
        if (it.dead) return;
        const c = it.body.getWorldCenter(); it.remove();
        Combat.explode(c.x, c.y, { r: 3.6, power: 70, dmg: 90, shrapnel: 8 });
        Combat.addFirePool(c.x, 0.02, 1.6, 10);
      }, delay);
    };
    ud.onShot = (b, pt, dmg) => { it.st.hp -= dmg * 0.6; it.st.leak = (it.st.leak || 0) + 1; if (it.st.hp <= 0 || Math.random() < 0.04) boom(0.05); };
    ud.onShell = () => boom(rand(0.05, 0.3));
    ud.onBlast = (b, k) => { if (k > 0.25) boom(rand(0.1, 0.5)); };
    ud.onBreak = () => boom(0.05);
  },
  update(it) {
    const ud = it.body.getUserData();
    if (ud.burning > 0) { it.st.hp -= 0.12; if (it.st.hp <= 0) ud.onBreak(); }
    if (it.st.leak && Math.random() < 0.25 * Math.min(3, it.st.leak)) { const c = it.body.getWorldCenter(); addP({ type: 'blood', x: c.x, y: c.y - 0.08, vx: rand(-0.2, 0.2), vy: 0, life: 2, size: 0.014, color: 'rgba(180,160,90,0.7)' }); }
  },
  draw(ctx, p) {
    const w = p.w, h = p.h;
    if (p.style === 'jerrycan') {
      fillRR(ctx, -w / 2, -h / 2, w, h, 0.03, p.paint, 'rgba(0,0,0,0.6)', 0.012);
      line(ctx, -w / 2 + 0.03, -h / 2 + 0.03, w / 2 - 0.03, h / 2 - 0.03, 'rgba(0,0,0,0.25)', 0.012);
      line(ctx, -w / 2 + 0.03, h / 2 - 0.03, w / 2 - 0.03, -h / 2 + 0.03, 'rgba(0,0,0,0.25)', 0.012);
      fillRR(ctx, -w * 0.3, h / 2 - 0.01, w * 0.45, 0.04, 0.01, shade(p.paint, -0.2));
      fillRR(ctx, w * 0.22, h / 2 - 0.01, 0.05, 0.06, 0.01, '#9a9a90');
      return;
    }
    fillRR(ctx, -w / 2, -h / 2, w, h, h * 0.4, p.paint, 'rgba(0,0,0,0.6)', 0.012);
    for (const x of [-w * 0.25, w * 0.25]) line(ctx, x, -h / 2, x, h / 2, 'rgba(0,0,0,0.45)', 0.02);
    line(ctx, -w / 2 + 0.04, h * 0.25, w / 2 - 0.04, h * 0.25, 'rgba(255,255,255,0.1)', 0.01);
    fillRR(ctx, w * 0.3, h / 2 - 0.01, 0.05, 0.04, 0.01, '#8d9196');
  },
});

/* ---------------------------------------------------------------- ammunition rack */
defComp('ammo', {
  mat: 'metal',
  defaults: { w: 0.66, h: 0.5, n: 6, cal: 75 },
  layer: (p) => p.layer || 'base',
  z: () => 16.5,
  fix: (p) => [{ box: [p.w / 2, p.h / 2] }],
  mass: (p) => p.n * 18 + 30,
  init(it) {
    const ud = it.body.getUserData();
    const cook = () => {
      if (it.st.cook) return; it.st.cook = true;
      const M = machineOf(it);
      M.burnT = Math.max(M.burnT, 30);
      defer(() => {
        if (it.dead) return;
        const M2 = machineOf(it), c = it.body.getWorldCenter();
        Combat.explode(c.x, c.y + 0.3, { r: 4.5, power: 120, dmg: 220, shrapnel: 20 });
        // the turret goes up with it
        const tg = -(G.groupCounter++);
        for (const e of M2.items) {
          if (!e.p.turret || e.dead) continue;
          for (let i = G.welds.length - 1; i >= 0; i--) {
            const w = G.welds[i], o = w.a === e.body ? w.b : w.b === e.body ? w.a : null;
            if (o && !(entOf(o) && entOf(o).p && entOf(o).p.turret)) { killJoint(w.j); G.welds.splice(i, 1); }
          }
          setGroup(e.body, tg);
          e.body.applyLinearImpulse(v2(rand(-1, 1) * e.body.getMass() * 3, e.body.getMass() * rand(9, 13)), e.body.getWorldCenter(), true);
          e.body.applyAngularImpulse(rand(-1, 1) * e.body.getMass() * 0.6, true);
        }
        M2.burnT = 40;
        it.remove();
      }, rand(1.2, 3));
    };
    ud.onShot = (b, pt, dmg) => { if (dmg > 120 || Math.random() < 0.03) cook(); };
    ud.onShell = cook;
    ud.onBlast = (b, k) => { if (k > 0.2 && Math.random() < 0.35 + k) cook(); };
    it.st.cookFn = cook;
  },
  update(it) { if (it.body.getUserData().burning > 0 && Math.random() < 0.01) it.st.cookFn(); },
  draw(ctx, p) {
    const w = p.w, h = p.h, n = p.n, sw = w / n;
    fillRR(ctx, -w / 2, -h / 2, w, h * 0.12, 0.01, '#33362f', 'rgba(0,0,0,0.5)', 0.01);
    fillRR(ctx, -w / 2, h / 2 - h * 0.08, w, h * 0.08, 0.01, '#33362f');
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + sw * (i + 0.5);
      fillRR(ctx, x - sw * 0.36, -h / 2 + h * 0.1, sw * 0.72, h * 0.62, 0.015, '#b89648', 'rgba(0,0,0,0.45)', 0.008);
      line(ctx, x - sw * 0.2, -h / 2 + h * 0.15, x - sw * 0.2, -h / 2 + h * 0.66, 'rgba(255,255,255,0.25)', 0.008);
      fillPoly(ctx, [x - sw * 0.3, h * 0.22, x + sw * 0.3, h * 0.22, x + sw * 0.18, h * 0.4, x, h * 0.44, x - sw * 0.18, h * 0.4], '#6a6f74', 'rgba(0,0,0,0.4)', 0.006);
    }
  },
});

/* ============================================================ catalog: Vehicle Parts */
{
  const i = CATS.findIndex((c) => c.id === 'vehicles');
  CATS.splice(i + 1, 0, { id: 'vparts', name: 'Vehicle Parts' });
}
const vbox = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const VP = (id, name, desc, type, p) => partDef(id, type, p, { name, desc, cat: 'vparts' });
VP('vp_rail', 'Frame Rail', '2 m steel chassis rail. Everything else bolts to it. Place wheels against it for a sprung axle.', 'panel', { pts: vbox(-1, -0.07, 1, 0.07), finish: 'frame', paint: '#2d2f32', layer: 'base', mat: 'metal', mass: 120 });
VP('vp_rail_long', 'Long Frame Rail', '4 m chassis rail for trucks and buses.', 'panel', { pts: vbox(-2, -0.08, 2, 0.08), finish: 'frame', paint: '#2d2f32', layer: 'base', mat: 'metal', mass: 260 });
VP('vp_floor', 'Floor Plate', '1.5 m chequer-plate floor. Seats and crew stand on it.', 'panel', { pts: vbox(-0.75, -0.04, 0.75, 0.04), finish: 'tread', paint: '#5d6166', layer: 'base', mat: 'metal' });
VP('vp_panel', 'Body Panel', '1 m painted sheet-metal panel. Bullets go through.', 'panel', { pts: vbox(-0.5, -0.3, 0.5, 0.3), paint: '#a8322b', deco: [{ t: 'crease', a: [-0.48, 0.12], b: [0.48, 0.12] }] });
VP('vp_slope', 'Sloped Panel', 'A wedge of sheet metal for hoods, noses and tails.', 'panel', { pts: [[-0.5, -0.25], [0.5, -0.25], [0.5, 0.05], [-0.5, 0.25]], paint: '#a8322b' });
VP('vp_door', 'Door', 'Door skin with a handle and a panel gap.', 'panel', { pts: vbox(-0.55, -0.33, 0.55, 0.33), paint: '#a8322b', deco: [{ t: 'seam', a: [-0.53, -0.31], b: [-0.53, 0.31] }, { t: 'handle', x: 0.3, y: 0.18 }, { t: 'crease', a: [-0.53, 0.08], b: [0.53, 0.08] }] });
VP('vp_bumper', 'Bumper', 'Rubber-faced bumper. Soaks up knocks and comes off in a crash.', 'panel', { pts: [[-0.18, -0.14], [0.14, -0.14], [0.18, 0.1], [-0.18, 0.14]], paint: '#222326', finish: 'rubber', mat: 'rubber' });
VP('vp_canvas', 'Canvas Cover', '2 m canvas tarp for a truck bed. Burns.', 'panel', { pts: vbox(-1, -0.5, 1, 0.5), paint: '#5d6142', finish: 'canvas', mat: 'plastic', deco: [{ t: 'bows', xs: [-0.6, 0, 0.6], y0: -0.5, y1: 0.5 }] });
VP('vp_window', 'Window', 'A pane of glass. Shatters when shot.', 'window', { pts: vbox(-0.4, -0.22, 0.4, 0.22) });
VP('vp_windshield', 'Windshield', 'Raked glass for the front of a cab.', 'window', { pts: [[-0.3, -0.3], [-0.1, -0.3], [0.3, 0.3], [0.1, 0.3]] });
VP('vp_wheel', 'Car Wheel', 'Alloy wheel on a road tyre. Drop it against a frame for a sprung axle. Shoot the tyre to flatten it.', 'wheel', { r: 0.33, style: 'car' });
VP('vp_wheel_big', 'Off-road Wheel', 'Big lugged tyre on a steel rim.', 'wheel', { r: 0.46, style: 'offroad', rim: '#4b5040', hz: 3.6 });
VP('vp_roadwheel', 'Road Wheel', 'Track road wheel. A track runs round all the road wheels, sprockets and idlers of a machine.', 'wheel', { r: 0.32, style: 'road', track: true, rim: '#4b5040', hz: 5 });
VP('vp_sprocket', 'Drive Sprocket', 'Toothed track wheel.', 'wheel', { r: 0.3, style: 'sprocket', track: true, rim: '#4b5040', hz: 9, damp: 1 });
VP('vp_idler', 'Idler Wheel', 'Track tensioning wheel.', 'wheel', { r: 0.26, style: 'idler', track: true, rim: '#4b5040', hz: 9, damp: 1 });
VP('vp_engine', 'Petrol Engine', 'Inline four. Anything welded to an engine becomes a machine: right-click any part and pick Drive.', 'engine', { w: 0.62, h: 0.42, force: 7000, top: 17, hp: 120, hum: 52, exhaust: [-0.3, -0.2], mass: 160 });
VP('vp_v8', 'V8 Engine', 'Big petrol V8 for trucks. More pull, lower top speed.', 'engine', { w: 0.78, h: 0.5, force: 11000, top: 15, hp: 160, hum: 40, accent: '#2b5aa8', exhaust: [-0.4, -0.2], mass: 240 });
VP('vp_diesel', 'Tank Diesel', 'Huge diesel power pack. Enormous pull, crawling speed.', 'engine', { w: 1.1, h: 0.7, style: 'diesel', force: 34000, top: 3.4, hp: 320, hum: 30, paint: '#3a3f33', accent: '#4a5040', diesel: true, exhaust: [-0.55, 0.4], mass: 900 });
VP('vp_fuel', 'Fuel Tank', 'Petrol tank. Leaks when shot, explodes if it catches.', 'fuel', { w: 0.5, h: 0.22 });
VP('vp_jerrycan', 'Jerry Can', 'Strap-on fuel can.', 'fuel', { w: 0.2, h: 0.3, style: 'jerrycan', paint: '#4f5a36' });
VP('vp_seat', 'Car Seat', 'Reclined seat. Drop a dummy on it to sit them down. A machine with seats needs a conscious driver.', 'seat', { style: 'car', role: 'driver' });
VP('vp_bench', 'Bench Seat', 'Rear bench for passengers.', 'seat', { style: 'bench', role: 'passenger', color: '#4a4d55' });
VP('vp_crewseat', 'Crew Seat', 'Upright steel seat for tank crews. Set as a gunner seat: a cannon needs a conscious gunner.', 'seat', { style: 'crew', role: 'gunner', color: '#3d4235', recline: -0.05, legs: [1.45, -1.0], hy: 0.04 });
VP('vp_headlight', 'Headlight', 'Lights up when the machine is driven.', 'light', { kind: 'head' });
VP('vp_taillight', 'Tail Light', 'Glows red, brighter when braking.', 'light', { kind: 'tail', w: 0.05, h: 0.09 });
VP('vp_armor20', 'Light Armour Plate', '20 mm steel. Stops rifle fire, not cannon.', 'panel', { pts: vbox(-0.5, -0.4, 0.5, 0.4), armor: 20, finish: 'matte', paint: '#5c6138', mat: 'metal' });
VP('vp_armor50', 'Armour Plate', '50 mm rolled steel plate.', 'panel', { pts: vbox(-0.5, -0.4, 0.5, 0.4), armor: 50, finish: 'matte', paint: '#5c6138', mat: 'metal' });
VP('vp_armor100', 'Heavy Armour Plate', '100 mm plate. Slope it to make it count for more.', 'panel', { pts: vbox(-0.5, -0.4, 0.5, 0.4), armor: 100, finish: 'matte', paint: '#8c7f52', mat: 'metal' });
VP('vp_armor_slope', 'Sloped Armour', '60 mm wedge. Shells striking at a shallow angle bounce off.', 'panel', { pts: [[-0.6, -0.35], [0.6, -0.35], [-0.2, 0.35], [-0.6, 0.35]], armor: 60, finish: 'matte', paint: '#5c6138', mat: 'metal' });
VP('vp_composite', 'Composite Armour', '600 mm-equivalent composite block from a modern tank.', 'panel', { pts: vbox(-0.5, -0.3, 0.5, 0.3), armor: 600, finish: 'matte', paint: '#4b5a3c', mat: 'metal', mass: 900 });
VP('vp_trim', 'Interior Panel', 'Background trim behind the occupants. Never collides.', 'panel', { pts: vbox(-0.7, -0.45, 0.7, 0.45), finish: 'cabin', paint: '#5b5750', layer: 'inner' });
VP('vp_gun75', '75 mm Cannon', 'Tank gun on an elevating mount. Place its breech on a turret. W / S aims, Space fires.', 'cannon', { cal: 75, len: 2.95, pen: 95, reload: 3.2, recoil: 220 });
VP('vp_gun88', '88 mm Cannon', 'Long 88 with a muzzle brake.', 'cannon', { cal: 88, len: 4.45, r: 0.052, mantlet: [0.24, 0.32], brake: true, pen: 165, reload: 4.6, recoil: 380, elev: [-0.1, 0.28], he: { r: 2.8, power: 60, dmg: 140 }, paint: '#8c7f52' });
VP('vp_gun120', '120 mm Smoothbore', 'Modern smoothbore with a thermal sleeve. Goes through nearly anything.', 'cannon', { cal: 120, len: 5.1, r: 0.056, mantlet: [0.26, 0.2], sleeve: true, pen: 620, reload: 4.0, recoil: 460, elev: [-0.1, 0.3], he: { r: 3.0, power: 65, dmg: 160 }, paint: '#4b5a3c' });
VP('vp_ammo', 'Ammo Rack', 'Rack of shells. Penetrate it and it cooks off, throwing the turret.', 'ammo', { w: 0.66, h: 0.5, n: 6 });
