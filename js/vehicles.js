'use strict';
/* ============================================================
   Vehicles as blueprints of universal parts (components.js, vparts.js)
   A blueprint is a list of parts, each with its parameters, position
   and how it joins the rest. Nothing here is vehicle-specific code:
   a sedan, a truck and a Tiger are the same panels, windows, wheels,
   engines, seats and cannons put together differently. The same list
   spawns the vehicle and draws its catalog picture.
   Coordinates are for a vehicle facing right, ground at y = 0.
   Joins: 'core' is the chassis everything welds to; 'w:key' welds to
   another part; 'a:key' is a sprung axle; 'm:key' is a gun mount.
   ============================================================ */

/* hidden part definitions: the blueprint supplies every parameter */
for (const t of ['panel', 'window', 'wheel', 'engine', 'seat', 'cannon', 'light', 'fuel', 'ammo']) partDef('vx_' + t, t, {}, { hidden: true, name: 'Part', cat: 'vparts' });

const VB = {};
function vpoly(...a) { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; }

/* ---------- building and drawing from a blueprint ---------- */
function buildVehicle(key, x, flip, y0 = 0.02) {
  const B = VB[key], f = flip ? -1 : 1, g = -(G.groupCounter++);
  const parts = {}, list = [];
  for (const e of B.parts) {
    const p = Object.assign({ vname: B.short }, e.p, { _g: g });
    const it = spawnPart('vx_' + e.t, p, x + e.x * f, y0 + e.y, flip, (e.a || 0) * f);
    it.vkey = e.k;
    parts[e.k] = it; list.push([e, it]);
  }
  const core = parts[B.core];
  for (const [e, it] of list) {
    if (it === core) continue;
    const j = e.j || 'core', to = j === 'core' ? core : parts[j.slice(2)];
    if (!to) continue;
    if (j[0] === 'a') axleJoin(it, to, e.p.hz, e.p.damp);
    else if (j[0] === 'm') mountJoin(it, to);
    else weldParts(it, to, it.body.getWorldCenter(), e.bf || (e.t === 'seat' ? 40000 : e.t === 'window' ? 9000 : undefined));
  }
  // crew take their seats
  for (const [e, it] of list) {
    if (e.t !== 'seat' || !e.crew) continue;
    const s = it.wp(e.p.hx || 0, e.p.hy || 0.12);
    const d = new Dummy(s.x, 80, f);
    seatDummy(it, d);
  }
  MachFx.ensure();
  scanMachine(core);
  return core;
}

function partBounds(t, p) {
  switch (t) {
    case 'panel': case 'window': return polyBounds(p.pts);
    case 'wheel': return [-p.r, -p.r, p.r, p.r];
    case 'cannon': return [-p.mantlet[0] * 0.6, -p.mantlet[1], p.len, p.mantlet[1]];
    case 'seat': return [-0.3, -0.1, 0.3, 0.8];
    case 'light': return [-p.w, -p.h, p.w, p.h];
    default: return [-p.w / 2, -p.h / 2, p.w / 2, p.h / 2];
  }
}
function blueprintBounds(B) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const e of B.parts) {
    const p = Object.assign({}, COMP[e.t].defaults, e.p);
    if (p.layer === 'inner' && e.t === 'panel' && !p.icon) continue;
    const b = partBounds(e.t, p);
    x0 = Math.min(x0, e.x + b[0]); x1 = Math.max(x1, e.x + b[2]); y0 = Math.min(y0, e.y + b[1]); y1 = Math.max(y1, e.y + b[3]);
  }
  return [x0 - 0.1, Math.min(0, y0) - 0.05, x1 + 0.1, y1 + 0.1];
}
/* the catalog picture and placement ghost: every part drawn where it will be, in depth order */
function drawBlueprint(ctx, B, flip) {
  const f = flip ? -1 : 1;
  const fake = { st: {}, sy: f };
  const rows = B.parts.map((e) => { const p = Object.assign({}, COMP[e.t].defaults, e.p); return { e, p, z: COMP[e.t].z ? COMP[e.t].z(p) : 20 }; });
  rows.sort((a, b) => a.z - b.z);
  ctx.save(); ctx.scale(f, 1);
  // track belt under everything with track wheels
  const tw = rows.filter((r) => r.e.t === 'wheel' && r.p.track);
  let trackDone = false;
  for (const r of rows) {
    if (!trackDone && r.z > 20.7 && tw.length > 1) {
      trackDone = true;
      const pts = [];
      for (const w of tw) for (let i = 0; i < 16; i++) { const a = i * TAU / 16; pts.push({ x: w.e.x + Math.cos(a) * (w.p.r + 0.05), y: w.e.y + Math.sin(a) * (w.p.r + 0.05) }); }
      const h = hull(pts);
      ctx.beginPath(); h.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.strokeStyle = tw[0].p.trackCol || '#262729'; ctx.lineWidth = 0.11; ctx.stroke(); ctx.lineJoin = 'miter';
    }
    ctx.save(); ctx.translate(r.e.x, r.e.y); if (r.e.a) ctx.rotate(r.e.a);
    try { COMP[r.e.t].draw(ctx, r.p, fake); } catch (err) { /* thumbnails never break the catalog */ }
    ctx.restore();
  }
  ctx.restore();
}

function defVehicle(key, B) {
  B.key = key;
  VB[key] = B;
  const bb = blueprintBounds(B);
  defItem({
    id: key, name: B.name, desc: B.desc, cat: 'vehicles', ground: true, bb,
    spawn: (x, y, flip) => buildVehicle(key, x, flip, groundMax(x - 4.5, x + 4.5) + 0.02),
    icon(ctx) { drawBlueprint(ctx, B, false); },
    ghost(ctx, flip) { drawBlueprint(ctx, B, flip); },
  });
}

/* ---------- small helpers for writing blueprints ---------- */
const BP = (k, t, x, y, p, j, o) => Object.assign({ k, t, x, y, p, j }, o || {});

/* =========================================================== cars */
function sedan(paint) {
  const S = { paint, finish: 'gloss' };
  const L = [
    BP('frame', 'panel', 0, 0.37, { name: 'Chassis', pts: vbox(-1.95, -0.07, 1.95, 0.07), finish: 'frame', paint: '#2a2c2f', layer: 'base', mat: 'metal', mass: 360, hp: 600 }),
    BP('cabin', 'panel', 0, 0, { name: 'Interior', layer: 'inner', finish: 'cabin', paint: '#5a5550', icon: true,
      pts: vpoly(-1.32, 0.44, 1.0, 0.44, 1.0, 0.98, 0.55, 1.5, -0.8, 1.5, -1.32, 1.0),
      deco: [{ t: 'rect', x: -1.25, y: 0.44, w: 2.2, h: 0.08, c: 'rgba(0,0,0,0.3)' }, { t: 'handle', x: 0.55, y: 0.86, c: 'rgba(200,200,200,0.4)' }, { t: 'handle', x: -0.45, y: 0.86, c: 'rgba(200,200,200,0.4)' }] }),
    BP('dash', 'panel', 0, 0, { name: 'Dashboard', layer: 'inner', z: 21, finish: 'matte', paint: '#26272a', icon: true,
      pts: vpoly(0.62, 0.88, 1.0, 0.86, 1.0, 1.0, 0.74, 1.04), deco: [{ t: 'wheel', x: 0.66, y: 1.02 }] }),
    BP('engine', 'engine', 1.62, 0.66, { name: 'Engine', w: 0.62, h: 0.42, force: 7600, top: 18, hp: 120, hum: 52, exhaust: [-3.95, -0.36], mass: 170 }),
    BP('fuel', 'fuel', -1.6, 0.56, { name: 'Fuel Tank', w: 0.5, h: 0.2 }),
    BP('seatF', 'seat', 0.32, 0.55, { name: "Driver's Seat", style: 'car', role: 'driver', color: '#33353b' }, 'core', { crew: true }),
    BP('seatR', 'seat', -0.72, 0.55, { name: 'Rear Seat', style: 'bench', role: 'passenger', color: '#33353b' }, 'core', { crew: true }),
    BP('wheelF', 'wheel', 1.4, 0.33, { name: 'Front Wheel', r: 0.33, style: 'car', hz: 4.6, damp: 0.7 }, 'a:frame'),
    BP('wheelR', 'wheel', -1.42, 0.33, { name: 'Rear Wheel', r: 0.33, style: 'car', hz: 4.6, damp: 0.7 }, 'a:frame'),
    BP('fender', 'panel', 0, 0, Object.assign({ name: 'Front Wing', pts: vpoly(0.98, 0.3, 2.18, 0.3, 2.34, 0.44, 2.33, 0.74, 2.2, 0.84, 0.98, 0.98), arches: [{ x: 1.4, y: 0.33, r: 0.41 }],
      deco: [{ t: 'crease', a: [1.0, 0.72], b: [2.3, 0.62] }, { t: 'seam', a: [0.98, 0.85], b: [2.15, 0.78] }, { t: 'vents', x: 1.0, y: 0.46, n: 1, w: 0.05, h: 0.1 }] }, S)),
    BP('doorF', 'panel', 0, 0, Object.assign({ name: 'Front Door', pts: vpoly(0.0, 0.29, 0.98, 0.29, 0.98, 0.98, 0.0, 0.99), deco: [{ t: 'seam', a: [0.97, 0.3], b: [0.97, 0.97] }, { t: 'handle', x: 0.18, y: 0.86 }, { t: 'crease', a: [0.0, 0.72], b: [0.98, 0.72] }, { t: 'line', a: [0.02, 0.36], b: [0.96, 0.36], c: 'rgba(0,0,0,0.25)' }] }, S)),
    BP('doorR', 'panel', 0, 0, Object.assign({ name: 'Rear Door', pts: vpoly(-0.98, 0.29, 0.0, 0.29, 0.0, 0.99, -0.98, 1.0), deco: [{ t: 'seam', a: [-0.01, 0.3], b: [-0.01, 0.98] }, { t: 'handle', x: -0.8, y: 0.86 }, { t: 'crease', a: [-0.98, 0.72], b: [0.0, 0.72] }, { t: 'line', a: [-0.96, 0.36], b: [-0.02, 0.36], c: 'rgba(0,0,0,0.25)' }] }, S)),
    BP('quarter', 'panel', 0, 0, Object.assign({ name: 'Rear Quarter', pts: vpoly(-2.25, 0.32, -0.98, 0.29, -0.98, 1.0, -2.2, 1.02, -2.34, 0.88, -2.36, 0.5), arches: [{ x: -1.42, y: 0.33, r: 0.41 }],
      deco: [{ t: 'seam', a: [-0.99, 0.3], b: [-0.99, 0.99] }, { t: 'crease', a: [-2.33, 0.72], b: [-0.98, 0.72] }, { t: 'circle', x: -1.95, y: 0.88, r: 0.045, c: 'rgba(0,0,0,0.35)' }] }, S)),
    BP('trunk', 'panel', 0, 0, Object.assign({ name: 'Boot Lid', pts: vpoly(-2.2, 0.99, -1.3, 0.99, -1.32, 1.06, -2.16, 1.04) }, S)),
    BP('pillarA', 'panel', 0, 0, Object.assign({ name: 'A-Pillar', pts: vpoly(0.92, 0.97, 1.02, 0.97, 0.6, 1.5, 0.52, 1.5) }, S)),
    BP('roof', 'panel', 0, 0, Object.assign({ name: 'Roof', pts: vpoly(-0.82, 1.47, 0.58, 1.47, 0.52, 1.55, -0.76, 1.55) }, S)),
    BP('pillarB', 'panel', 0, 0, Object.assign({ name: 'B-Pillar', pts: vbox(-0.06, 0.98, 0.03, 1.48), paint: '#1b1c1f' })),
    BP('pillarC', 'panel', 0, 0, Object.assign({ name: 'C-Pillar', pts: vpoly(-1.36, 1.0, -0.86, 1.0, -0.74, 1.48, -0.82, 1.52) }, S)),
    BP('winF', 'window', 0, 0, { name: 'Front Window', pts: vpoly(0.03, 1.0, 0.92, 1.0, 0.54, 1.46, 0.03, 1.46) }, 'core'),
    BP('winR', 'window', 0, 0, { name: 'Rear Window', pts: vpoly(-0.86, 1.0, -0.06, 1.0, -0.06, 1.46, -0.75, 1.46) }),
    BP('bumperF', 'panel', 2.38, 0.42, { name: 'Front Bumper', pts: vpoly(-0.08, -0.12, 0.06, -0.1, 0.1, 0.06, -0.06, 0.12), finish: 'rubber', paint: '#1e1f22', mat: 'rubber' }),
    BP('bumperR', 'panel', -2.4, 0.46, { name: 'Rear Bumper', pts: vpoly(-0.08, -0.1, 0.06, -0.12, 0.08, 0.12, -0.08, 0.08), finish: 'rubber', paint: '#1e1f22', mat: 'rubber' }),
    BP('head', 'light', 2.3, 0.66, { name: 'Headlight', kind: 'head', w: 0.05, h: 0.07 }),
    BP('tail', 'light', -2.34, 0.8, { name: 'Tail Light', kind: 'tail', w: 0.04, h: 0.08 }),
    BP('mirror', 'panel', 0.9, 1.05, Object.assign({ name: 'Mirror', pts: vpoly(-0.04, -0.04, 0.06, -0.03, 0.08, 0.06, -0.04, 0.06) }, S)),
  ];
  // the number plate and badge ride on the bumpers' panels
  L.find((e) => e.k === 'quarter').p.deco.push({ t: 'plate', x: -2.22, y: 0.62 });
  return L;
}
defVehicle('sedan', { name: 'Sedan', short: 'Sedan', core: 'frame', desc: 'Four-door saloon built from parts: chassis, engine, wings, doors, glass, two seats and a driver. Shoot the tyres, glass or fuel tank; take it apart with the Delete tool and bolt on something else.',
  parts: sedan('#9e2b25') });

function pickup(paint) {
  const S = { paint, finish: 'gloss' };
  return [
    BP('frame', 'panel', 0, 0.58, { name: 'Chassis', pts: vbox(-2.45, -0.08, 2.35, 0.08), finish: 'frame', paint: '#2a2c2f', layer: 'base', mat: 'metal', mass: 520, hp: 700 }),
    BP('cabin', 'panel', 0, 0, { name: 'Interior', layer: 'inner', finish: 'cabin', paint: '#55524c', icon: true, pts: vpoly(-0.62, 0.66, 0.95, 0.66, 0.95, 1.28, 0.48, 1.94, -0.62, 1.94) }),
    BP('dash', 'panel', 0, 0, { name: 'Dashboard', layer: 'inner', z: 21, finish: 'matte', paint: '#232427', icon: true, pts: vpoly(0.58, 1.12, 0.95, 1.1, 0.95, 1.26, 0.7, 1.3), deco: [{ t: 'wheel', x: 0.58, y: 1.28 }] }),
    BP('engine', 'engine', 1.82, 0.92, { name: 'V8 Engine', w: 0.78, h: 0.5, force: 13000, top: 16, hp: 170, hum: 40, accent: '#2b5aa8', exhaust: [-4.55, -0.5], mass: 250 }),
    BP('fuel', 'fuel', -1.1, 0.42, { name: 'Fuel Tank', w: 0.6, h: 0.22 }),
    BP('seat', 'seat', 0.12, 0.8, { name: 'Bench Seat', style: 'bench', role: 'driver', color: '#6b5a44', hy: 0.12 }, 'core', { crew: true }),
    BP('wheelF', 'wheel', 1.65, 0.42, { name: 'Front Wheel', r: 0.42, style: 'offroad', rim: '#d8d8d4', hz: 4.2, damp: 0.7 }, 'a:frame'),
    BP('wheelR', 'wheel', -1.75, 0.42, { name: 'Rear Wheel', r: 0.42, style: 'offroad', rim: '#d8d8d4', hz: 4.2, damp: 0.7 }, 'a:frame'),
    BP('bed', 'panel', 0, 0, { name: 'Bed Floor', pts: vbox(-2.66, 0.66, -0.66, 0.74), finish: 'tread', paint: '#4a4d52', layer: 'base', mat: 'metal' }),
    BP('bedside', 'panel', 0, 0, Object.assign({ name: 'Bed Side', layer: 'inner', z: 23, pts: vbox(-2.68, 0.5, -0.64, 1.24), arches: [{ x: -1.75, y: 0.42, r: 0.52 }],
      deco: [{ t: 'crease', a: [-2.66, 1.06], b: [-0.66, 1.06] }, { t: 'rect', x: -2.68, y: 1.18, w: 2.04, h: 0.06, c: 'rgba(0,0,0,0.25)' }, { t: 'circle', x: -0.95, y: 0.95, r: 0.05, c: 'rgba(0,0,0,0.3)' }] }, S)),
    BP('tailgate', 'panel', 0, 0, Object.assign({ name: 'Tailgate', pts: vbox(-2.76, 0.52, -2.66, 1.24), deco: [{ t: 'line', a: [-2.71, 0.6], b: [-2.71, 1.16], c: 'rgba(0,0,0,0.3)' }] }, S)),
    BP('cabback', 'panel', 0, 0, Object.assign({ name: 'Cab Back', pts: vbox(-0.64, 0.5, -0.5, 1.96) }, S)),
    BP('fender', 'panel', 0, 0, Object.assign({ name: 'Front Wing', pts: vpoly(0.95, 0.5, 2.58, 0.5, 2.7, 0.66, 2.7, 1.08, 2.55, 1.2, 0.95, 1.28), arches: [{ x: 1.65, y: 0.42, r: 0.52 }],
      deco: [{ t: 'seam', a: [0.96, 1.18], b: [2.55, 1.12] }, { t: 'crease', a: [0.98, 0.98], b: [2.68, 0.94] }, { t: 'text', x: 2.2, y: 0.82, str: 'V8', s: 0.11, c: 'rgba(230,230,230,0.8)' }] }, S)),
    BP('door', 'panel', 0, 0, Object.assign({ name: 'Door', pts: vbox(-0.5, 0.5, 0.95, 1.28), deco: [{ t: 'seam', a: [0.94, 0.52], b: [0.94, 1.27] }, { t: 'seam', a: [-0.49, 0.52], b: [-0.49, 1.27] }, { t: 'handle', x: -0.3, y: 1.14 }, { t: 'crease', a: [-0.5, 0.98], b: [0.95, 0.98] }] }, S)),
    BP('pillarA', 'panel', 0, 0, Object.assign({ name: 'A-Pillar', pts: vpoly(0.88, 1.27, 0.98, 1.27, 0.5, 1.96, 0.42, 1.94) }, S)),
    BP('roof', 'panel', 0, 0, Object.assign({ name: 'Roof', pts: vpoly(-0.64, 1.9, 0.48, 1.9, 0.44, 1.98, -0.64, 1.98) }, S)),
    BP('win', 'window', 0, 0, { name: 'Side Window', pts: vpoly(-0.46, 1.3, 0.88, 1.3, 0.44, 1.88, -0.46, 1.88) }),
    BP('bumperF', 'panel', 2.76, 0.62, { name: 'Front Bumper', pts: vbox(-0.06, -0.12, 0.08, 0.12), finish: 'chrome', paint: '#b9bec4' }),
    BP('bumperR', 'panel', -2.82, 0.6, { name: 'Rear Bumper', pts: vbox(-0.08, -0.1, 0.06, 0.1), finish: 'chrome', paint: '#b9bec4' }),
    BP('head', 'light', 2.68, 0.94, { name: 'Headlight', kind: 'head', w: 0.05, h: 0.08 }),
    BP('tail', 'light', -2.74, 1.05, { name: 'Tail Light', kind: 'tail', w: 0.04, h: 0.1 }),
  ];
}
defVehicle('pickup', { name: 'Pickup Truck', short: 'Pickup', core: 'frame', desc: 'Single-cab pickup on big tyres with a V8. Same parts as the sedan, arranged differently. Load things in the bed.',
  parts: pickup('#2f5d86') });

function armyTruck() {
  const ol = '#4f5a36', S = { paint: ol, finish: 'matte' };
  return [
    BP('frame', 'panel', 0, 0.72, { name: 'Chassis', pts: vbox(-3.35, -0.09, 2.95, 0.09), finish: 'frame', paint: '#25271f', layer: 'base', mat: 'metal', mass: 1100, hp: 900 }),
    BP('cabin', 'panel', 0, 0, { name: 'Interior', layer: 'inner', finish: 'cabin', paint: '#3f4434', icon: true, pts: vpoly(-0.1, 0.81, 1.3, 0.81, 1.3, 2.25, -0.1, 2.25) }),
    BP('dash', 'panel', 0, 0, { name: 'Dashboard', layer: 'inner', z: 21, finish: 'matte', paint: '#2a2d24', icon: true, pts: vpoly(0.95, 1.3, 1.3, 1.3, 1.3, 1.46, 1.05, 1.5), deco: [{ t: 'wheel', x: 0.92, y: 1.5 }] }),
    BP('engine', 'engine', 2.2, 1.1, { name: 'Engine', w: 0.8, h: 0.52, style: 'diesel', paint: '#3a3f33', accent: '#4a5040', force: 26000, top: 13, hp: 220, hum: 34, diesel: true, exhaust: [-2.25, 1.2], mass: 380 }),
    BP('fuel', 'fuel', 0.6, 0.55, { name: 'Fuel Tank', w: 0.7, h: 0.3, paint: '#3a3f2c' }),
    BP('jerry', 'fuel', -0.3, 1.0, { name: 'Jerry Can', w: 0.2, h: 0.32, style: 'jerrycan', paint: '#4f5a36' }),
    BP('seat', 'seat', 0.42, 1.0, { name: "Driver's Seat", style: 'car', role: 'driver', color: '#4a4636', recline: 0.12, legs: [1.35, -1.2] }, 'core', { crew: true }),
    BP('benchA', 'seat', -1.1, 1.05, { name: 'Troop Bench', style: 'bench', role: 'passenger', color: '#5d5a40', recline: 0.05 }, 'core', { crew: true }),
    BP('benchB', 'seat', -2.45, 1.05, { name: 'Troop Bench', style: 'bench', role: 'passenger', color: '#5d5a40', recline: 0.05 }, 'core', { crew: true }),
    BP('wheelF', 'wheel', 2.05, 0.5, { name: 'Front Wheel', r: 0.5, style: 'offroad', rim: '#4b5040', hz: 4.2, damp: 0.75 }, 'a:frame'),
    BP('wheelM', 'wheel', -1.55, 0.5, { name: 'Rear Wheel', r: 0.5, style: 'offroad', rim: '#4b5040', hz: 4.2, damp: 0.75 }, 'a:frame'),
    BP('wheelR', 'wheel', -2.65, 0.5, { name: 'Rear Wheel', r: 0.5, style: 'offroad', rim: '#4b5040', hz: 4.2, damp: 0.75 }, 'a:frame'),
    BP('bed', 'panel', 0, 0, { name: 'Bed Floor', pts: vbox(-3.4, 0.81, -0.18, 0.9), finish: 'wood', paint: '#6a5a3c', layer: 'base', mat: 'wood' }),
    BP('canvas', 'panel', 0, 0, { name: 'Canvas Cover', z: 15, finish: 'canvas', paint: '#5d6142', mat: 'plastic', icon: true,
      pts: vpoly(-3.4, 1.42, -0.18, 1.42, -0.18, 2.6, -0.45, 2.82, -3.12, 2.82, -3.4, 2.6), deco: [{ t: 'bows', xs: [-2.75, -1.8, -0.85], y0: 1.42, y1: 2.82 }] }),
    BP('bedside', 'panel', 0, 0, Object.assign({ name: 'Bed Side', layer: 'inner', z: 23, finish: 'wood', pts: vbox(-3.42, 0.9, -0.16, 1.42),
      deco: [{ t: 'line', a: [-2.3, 0.9], b: [-2.3, 1.42], c: 'rgba(0,0,0,0.35)' }, { t: 'line', a: [-1.25, 0.9], b: [-1.25, 1.42], c: 'rgba(0,0,0,0.35)' }, { t: 'text', x: -1.8, y: 1.16, str: 'U.S. ARMY', s: 0.14 }] }, S)),
    BP('tailgate', 'panel', 0, 0, Object.assign({ name: 'Tailgate', finish: 'wood', pts: vbox(-3.52, 0.66, -3.4, 1.42) }, S)),
    BP('mudguard', 'panel', 0, 0, Object.assign({ name: 'Rear Mudguard', layer: 'inner', z: 23, pts: vpoly(-3.25, 1.02, -1.0, 1.02, -0.95, 0.9, -3.3, 0.9) }, S)),
    BP('hood', 'panel', 0, 0, Object.assign({ name: 'Bonnet', pts: vpoly(1.3, 1.0, 3.0, 1.0, 3.12, 1.12, 3.1, 1.6, 1.3, 1.62), deco: [{ t: 'vents', x: 1.6, y: 1.12, n: 7, gap: 0.12, w: 0.05, h: 0.36 }, { t: 'seam', a: [1.31, 1.58], b: [3.08, 1.56] }] }, S)),
    BP('wing', 'panel', 0, 0, Object.assign({ name: 'Front Wing', pts: vpoly(1.3, 0.78, 2.9, 0.78, 3.15, 0.95, 3.12, 1.05, 1.3, 1.05), arches: [{ x: 2.05, y: 0.5, r: 0.6 }] }, S)),
    BP('grille', 'panel', 3.14, 1.3, { name: 'Grille Guard', pts: vbox(-0.04, -0.3, 0.06, 0.32), finish: 'frame', paint: '#2d3124', mat: 'metal' }),
    BP('door', 'panel', 0, 0, Object.assign({ name: 'Door', pts: vbox(0.02, 0.8, 1.3, 1.6), deco: [{ t: 'star', x: 0.66, y: 1.2, s: 0.2 }, { t: 'handle', x: 0.2, y: 1.48 }, { t: 'seam', a: [1.29, 0.82], b: [1.29, 1.58] }, { t: 'seam', a: [0.03, 0.82], b: [0.03, 1.58] }] }, S)),
    BP('cabback', 'panel', 0, 0, Object.assign({ name: 'Cab Back', pts: vbox(-0.14, 0.8, 0.02, 2.3) }, S)),
    BP('pillar', 'panel', 0, 0, Object.assign({ name: 'Windscreen Frame', pts: vpoly(1.22, 1.6, 1.34, 1.6, 1.34, 2.28, 1.22, 2.28) }, S)),
    BP('roof', 'panel', 0, 0, Object.assign({ name: 'Cab Roof', finish: 'canvas', pts: vpoly(-0.16, 2.22, 1.36, 2.22, 1.32, 2.34, -0.12, 2.34) }, S, { paint: '#5d6142' })),
    BP('win', 'window', 0, 0, { name: 'Side Window', pts: vbox(0.1, 1.64, 1.18, 2.16), tint: '140,160,150' }),
    BP('bumperF', 'panel', 3.2, 0.85, { name: 'Front Bumper', pts: vbox(-0.06, -0.1, 0.08, 0.1), finish: 'frame', paint: '#2d3124', mat: 'metal' }),
    BP('head', 'light', 3.1, 1.24, { name: 'Headlight', kind: 'head', w: 0.06, h: 0.08 }),
    BP('tail', 'light', -3.46, 0.78, { name: 'Tail Light', kind: 'tail', w: 0.04, h: 0.07 }),
  ];
}
defVehicle('armytruck', { name: 'Army Truck', short: 'Truck', core: 'frame', desc: 'Six-wheel cargo truck with a canvas back, a diesel, a driver and four soldiers on the benches. Gets stuck less than the cars.',
  parts: armyTruck() });

function rollingChassis() {
  return [
    BP('frame', 'panel', 0, 0.42, { name: 'Chassis', pts: vbox(-1.6, -0.07, 1.6, 0.07), finish: 'frame', paint: '#2a2c2f', layer: 'base', mat: 'metal', mass: 260, hp: 600 }),
    BP('floor', 'panel', -0.2, 0.53, { name: 'Floor Plate', pts: vbox(-1.2, -0.04, 1.2, 0.04), finish: 'tread', paint: '#5d6166', layer: 'base', mat: 'metal' }),
    BP('engine', 'engine', 1.15, 0.78, { name: 'Engine', w: 0.62, h: 0.42, force: 6500, top: 16, hp: 120, hum: 52, exhaust: [-2.8, -0.38], mass: 160 }),
    BP('seat', 'seat', -0.2, 0.66, { name: 'Seat', style: 'car', role: 'driver', color: '#3c3f46' }, 'core', { crew: true }),
    BP('wheelF', 'wheel', 1.15, 0.33, { name: 'Front Wheel', r: 0.33, style: 'car', hz: 4.5 }, 'a:frame'),
    BP('wheelR', 'wheel', -1.15, 0.33, { name: 'Rear Wheel', r: 0.33, style: 'car', hz: 4.5 }, 'a:frame'),
  ];
}
defVehicle('chassis', { name: 'Rolling Chassis', short: 'Buggy', core: 'frame', desc: 'A bare frame, engine, seat, driver and two wheels. Start here: weld Vehicle Parts onto it to build your own car.',
  parts: rollingChassis() });

/* =========================================================== tanks */
const TANK = {
  sherman: {
    name: 'M4 Sherman', short: 'Sherman', desc: 'US medium tank. Sloped but thin armour and a quick 75 mm gun. Prone to ammo fires.',
    col: { base: '#5c6138', dark: '#3d4124', inner: '#23251a', track: '#262729' }, insignia: 'star', camo: null,
    core: [-2.55, 2.55, 0.52, 0.66], coreMass: 1700, floor: 0.66,
    plates: [
      ['Nose', vpoly(2.55, 0.52, 2.95, 0.72, 2.95, 1.04, 2.55, 0.66), 51],
      ['Glacis', vpoly(2.95, 1.02, 3.07, 1.09, 2.12, 2.12, 2.0, 2.03), 63, [{ t: 'hatch', x: 2.55, y: 1.55, w: 0.3 }]],
      ['Roof Front', vbox(0.95, 2.02, 2.05, 2.12), 19],
      ['Roof Rear', vbox(-2.62, 2.02, -1.0, 2.12), 19, [{ t: 'vents', x: -2.4, y: 2.04, n: 6, gap: 0.22, w: 0.12, h: 0.05 }]],
      ['Rear Plate', vpoly(-2.55, 0.52, -2.47, 0.6, -2.62, 2.12, -2.76, 2.06), 38],
    ],
    ring: [-1.0, 0.95, 2.02, 2.16],
    turret: [
      ['Turret Front', vpoly(0.95, 2.16, 1.3, 2.32, 1.22, 2.86, 0.88, 2.98), 89],
      ['Turret Roof', vbox(-0.95, 2.95, 0.9, 3.07), 25],
      ['Turret Rear', vpoly(-1.0, 2.16, -0.85, 2.16, -0.95, 2.97, -1.28, 2.7), 63],
      ['Cupola', vpoly(-0.6, 3.06, -0.12, 3.06, -0.18, 3.3, -0.55, 3.3), 50],
    ],
    turretSide: vpoly(-1.0, 2.16, 0.95, 2.16, 1.25, 2.4, 1.18, 2.86, 0.86, 2.98, -0.95, 2.98, -1.28, 2.7),
    side: vpoly(-2.5, 0.66, 2.55, 0.66, 2.97, 1.06, -2.53, 1.06),
    interior: vpoly(2.55, 0.66, 2.95, 1.04, 2.0, 2.03, -2.55, 2.03, -2.5, 0.66),
    gun: ['vp_gun75', [1.12, 2.58]],
    wheels: { r: 0.3, y: 0.3, xs: [-2.0, -1.38, -0.76, 0.58, 1.2, 1.82] },
    sprocket: [2.62, 0.74, 0.3], idler: [-2.62, 0.55, 0.25],
    crew: [[1.7, 'driver'], [0.55, 'gunner'], [-0.45, 'gunner']], engineX: -1.75,
    engine: { force: 30000, top: 2.9 }, ammo: [-0.92, 4],
  },
  tiger: {
    name: 'Tiger I', short: 'Tiger', desc: 'German heavy tank. Thick, flat armour and the deadly long 88. Slow and heavy.',
    col: { base: '#8c7f52', dark: '#5f5636', inner: '#2a261a', track: '#232325' }, insignia: 'cross', camo: null,
    core: [-2.76, 2.76, 0.58, 0.72], coreMass: 2900, floor: 0.72,
    plates: [
      ['Nose', vpoly(2.76, 0.58, 3.16, 0.94, 3.04, 0.99, 2.76, 0.72), 100],
      ['Driver Plate', vbox(3.03, 0.95, 3.19, 1.95), 100, [{ t: 'rect', x: 3.05, y: 1.6, w: 0.12, h: 0.14, c: '#16171a' }]],
      ['Roof Front', vbox(1.2, 1.92, 3.19, 2.02), 26, [{ t: 'hatch', x: 2.4, y: 2.02, w: 0.4 }]],
      ['Roof Rear', vbox(-2.92, 1.92, -1.25, 2.02), 26, [{ t: 'vents', x: -2.7, y: 1.94, n: 6, gap: 0.22, w: 0.12, h: 0.05 }]],
      ['Rear Plate', vbox(-2.92, 0.6, -2.76, 1.95), 80],
    ],
    ring: [-1.25, 1.2, 1.95, 2.07],
    turret: [
      ['Mantlet Face', vbox(1.2, 2.07, 1.44, 2.86), 120],
      ['Turret Roof', vbox(-1.42, 2.82, 1.44, 2.92), 25],
      ['Turret Rear', vbox(-1.46, 2.07, -1.25, 2.86), 80],
      ['Cupola', vpoly(-0.92, 2.92, -0.38, 2.92, -0.42, 3.13, -0.88, 3.13), 80],
    ],
    turretSide: vbox(-1.46, 2.07, 1.44, 2.92),
    side: vpoly(-2.76, 0.72, 2.76, 0.72, 3.03, 0.96, 3.03, 1.2, -2.76, 1.2),
    interior: vpoly(2.76, 0.72, 3.03, 0.96, 3.03, 1.92, -2.76, 1.92, -2.76, 0.72),
    gun: ['vp_gun88', [1.44, 2.46]],
    wheels: { r: 0.4, y: 0.4, xs: [-2.31, -1.65, -0.99, -0.33, 0.33, 0.99, 1.65, 2.31] },
    sprocket: [2.88, 0.8, 0.36], idler: [-2.86, 0.74, 0.33],
    crew: [[1.95, 'driver'], [0.65, 'gunner'], [-0.4, 'gunner']], engineX: -1.85,
    engine: { force: 52000, top: 2.3 }, ammo: [-0.95, 6],
  },
  leopard: {
    name: 'Leopard 2', short: 'Leopard', desc: 'Modern main battle tank. Composite armour shrugs off the old guns, and its 120 mm smoothbore goes through anything. Fast.',
    col: { base: '#4b5a3c', dark: '#323d28', inner: '#1f251b', track: '#1f2022' }, insignia: 'cross', camo: ['rgba(92,70,48,0.85)', 'rgba(24,26,22,0.8)'],
    core: [-3.12, 3.12, 0.5, 0.63], coreMass: 3200, floor: 0.63, skirt: true,
    plates: [
      ['Lower Glacis', vpoly(3.12, 0.5, 3.56, 0.82, 3.46, 0.9, 3.12, 0.63), 320],
      ['Upper Glacis', vpoly(3.46, 0.86, 3.62, 0.95, 2.16, 1.83, 2.0, 1.72), 600],
      ['Roof Front', vbox(1.05, 1.72, 2.06, 1.82), 40],
      ['Roof Rear', vbox(-3.28, 1.72, -1.4, 1.82), 40, [{ t: 'vents', x: -3.1, y: 1.74, n: 7, gap: 0.24, w: 0.14, h: 0.05 }]],
      ['Rear Plate', vbox(-3.3, 0.55, -3.12, 1.82), 60],
    ],
    ring: [-1.4, 1.05, 1.78, 1.9],
    turret: [
      ['Turret Front', vpoly(1.05, 1.9, 1.98, 1.98, 1.86, 2.55, 1.0, 2.62), 700],
      ['Turret Roof', vbox(-1.92, 2.55, 1.0, 2.65), 60],
      ['Bustle', vpoly(-1.98, 1.9, -1.4, 1.9, -1.4, 2.56, -2.08, 2.5), 80],
      ["Commander's Sight", vpoly(-0.72, 2.64, -0.22, 2.64, -0.27, 2.9, -0.67, 2.9), 40],
      ["Gunner's Sight", vbox(0.5, 2.64, 0.95, 2.8), 40],
    ],
    turretSide: vpoly(-1.98, 1.9, 1.05, 1.9, 1.98, 1.98, 1.86, 2.55, 1.0, 2.65, -1.92, 2.65, -2.08, 2.5),
    side: vpoly(-3.12, 0.63, 3.12, 0.63, 3.46, 0.88, 3.28, 0.98, -3.12, 0.98),
    interior: vpoly(3.12, 0.63, 3.46, 0.88, 2.0, 1.72, -3.12, 1.72, -3.12, 0.63),
    gun: ['vp_gun120', [1.6, 2.26]],
    wheels: { r: 0.36, y: 0.36, xs: [-2.55, -1.7, -0.85, 0, 0.85, 1.7, 2.55] },
    sprocket: [-3.12, 0.64, 0.32], idler: [3.08, 0.6, 0.3],
    crew: [[1.75, 'driver', 0.55], [0.55, 'gunner'], [-0.5, 'gunner']], engineX: -2.25,
    engine: { force: 62000, top: 4.4 }, ammo: [-1.7, 5, 2.15],
  },
};

function tankBlueprint(T) {
  const C = T.col, L = [];
  const cam = T.camo;
  const plate = (k, name, pts, armor, deco, turret, i) => BP(k, 'panel', 0, 0, { name, pts, armor, finish: 'matte', paint: shade(C.base, Math.sin(i * 12.9898 + armor) * 0.05), mat: 'metal', camo: cam, seed: i + 1, deco, turret }, turret ? 'w:ring' : 'core');
  const fl = T.floor;
  L.push(BP('hull', 'panel', 0, 0, { name: 'Hull Floor', pts: vbox(T.core[0], T.core[2], T.core[1], T.core[3]), armor: 20, finish: 'matte', paint: C.dark, mat: 'metal', mass: T.coreMass, hp: 2200, bolts: false, layer: 'base' }));
  // the inside of the far hull wall, seen past the crew: ribs, radio, levers
  const c0 = T.crew[0][0], c1 = T.crew[1][0];
  L.push(BP('interior', 'panel', 0, 0, { name: 'Hull Interior', layer: 'inner', finish: 'hull', paint: C.inner, pts: T.interior, icon: true,
    deco: [{ t: 'rect', x: c1 - 0.45, y: fl + 0.72, w: 0.42, h: 0.28, r: 0.03, c: '#33372a', s: 'rgba(0,0,0,0.5)' },
      { t: 'circle', x: c1 - 0.34, y: fl + 0.86, r: 0.03, c: '#7fd38a' }, { t: 'circle', x: c1 - 0.24, y: fl + 0.86, r: 0.03, c: '#c9b26a' }, { t: 'circle', x: c1 - 0.14, y: fl + 0.86, r: 0.03, c: '#c9b26a' },
      { t: 'line', a: [c0 + 0.45, fl + 0.05], b: [c0 + 0.25, fl + 0.6], c: '#4a4d50', w: 0.035 }, { t: 'line', a: [c0 + 0.55, fl + 0.05], b: [c0 + 0.4, fl + 0.55], c: '#4a4d50', w: 0.035 },
      { t: 'rect', x: T.engineX + 0.62, y: fl, w: 0.06, h: 1.2, c: 'rgba(0,0,0,0.35)' }] }));
  // the lower hull side, behind the track: the crew sit down inside it
  const [sx0, sy0, sx1, sy1] = polyBounds(T.side);
  L.push(BP('side', 'panel', 0, 0, { name: 'Lower Hull', layer: 'inner', z: 20.5, finish: 'matte', paint: shade(C.base, -0.16), pts: T.side, camo: cam, seed: 31, icon: true,
    deco: [{ t: 'rivets', a: [sx0 + 0.08, sy1 - 0.06], b: [sx1 - 0.3, sy1 - 0.06], step: 0.2 }, { t: 'line', a: [sx0, sy1 - 0.12], b: [sx1 - 0.2, sy1 - 0.12], c: 'rgba(0,0,0,0.2)' },
      { t: 'rect', x: sx0 + 0.3, y: sy0 + 0.06, w: 0.9, h: 0.12, r: 0.02, c: 'rgba(0,0,0,0.22)' }, { t: 'line', a: [sx1 - 1.6, sy0 + 0.14], b: [sx1 - 0.7, sy0 + 0.14], c: '#6a5a40', w: 0.04 }, { t: 'rect', x: sx1 - 0.72, y: sy0 + 0.08, w: 0.14, h: 0.12, r: 0.02, c: '#3a3c40' }] }));
  T.plates.forEach(([name, pts, armor, deco], i) => L.push(plate('p' + i, name, pts, armor, deco, false, i)));
  L.push(BP('ring', 'panel', 0, 0, { name: 'Turret Ring', pts: vbox(T.ring[0], T.ring[2], T.ring[1], T.ring[3]), armor: 40, finish: 'matte', paint: C.dark, mat: 'metal', bolts: false, turret: true, layer: 'base', mass: 900 }));
  // turret side wall: a background plate carrying the insignia
  const [tx0, , tx1] = polyBounds(T.turretSide), tcx = (tx0 + tx1) / 2 - 0.15, tcy = (T.ring[3] + polyBounds(T.turretSide)[3]) / 2;
  L.push(BP('turretSide', 'panel', 0, 0, { name: 'Turret Side', layer: 'inner', z: 15, finish: 'matte', paint: shade(C.base, -0.12), pts: T.turretSide, camo: cam, armor: 0, turret: true, icon: true,
    deco: [T.insignia === 'star' ? { t: 'star', x: tcx, y: tcy, s: 0.23 } : { t: 'cross', x: tcx, y: tcy, s: 0.2 }] }, 'w:ring'));
  T.turret.forEach(([name, pts, armor, deco], i) => L.push(plate('t' + i, name, pts, armor, deco, true, i + 10)));
  const G0 = ITEM[T.gun[0]].p;
  L.push(BP('gun', 'cannon', T.gun[1][0], T.gun[1][1], Object.assign({}, G0, { name: G0.cal + ' mm Gun', paint: C.base, turret: true }), 'm:ring'));
  // running gear: road wheels, drive sprocket, idler, all inside one track
  const rim = shade(C.base, -0.2);
  T.wheels.xs.forEach((x, i) => L.push(BP('w' + i, 'wheel', x, T.wheels.y, { name: 'Road Wheel', r: T.wheels.r, style: 'road', track: true, rim, trackCol: C.track, hz: 5, damp: 0.75, mass: 160 + T.wheels.r * 200 }, 'a:hull')));
  L.push(BP('spr', 'wheel', T.sprocket[0], T.sprocket[1], { name: 'Drive Sprocket', r: T.sprocket[2], style: 'sprocket', track: true, rim, trackCol: C.track, hz: 9, damp: 1 }, 'a:hull'));
  L.push(BP('idl', 'wheel', T.idler[0], T.idler[1], { name: 'Idler', r: T.idler[2], style: 'idler', track: true, rim, trackCol: C.track, hz: 9, damp: 1 }, 'a:hull'));
  if (T.skirt) L.push(BP('skirt', 'panel', 0, 0, { name: 'Side Skirt', pts: vpoly(T.core[0] - 0.2, 0.42, T.core[1] + 0.15, 0.42, T.core[1] + 0.27, 0.62, T.core[0] - 0.25, 0.62), armor: 30, finish: 'matte', paint: shade(C.base, -0.05), camo: cam, mat: 'metal', bolts: false, seed: 21,
    deco: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ t: 'line', a: [lerp(T.core[0] - 0.2, T.core[1] + 0.15, i / 6), 0.43], b: [lerp(T.core[0] - 0.2, T.core[1] + 0.15, i / 6), 0.61], c: 'rgba(0,0,0,0.3)' })) }));
  // engine in the back, crew in front, ammunition in the sponson
  L.push(BP('engine', 'engine', T.engineX, fl + 0.38, { name: 'Diesel Power Pack', w: 1.1, h: 0.7, style: 'diesel', paint: '#3a3f33', accent: '#4a5040', force: T.engine.force, top: T.engine.top, hp: 320, hum: 30, diesel: true, exhaust: [-0.55, 1.1], mass: 900 }));
  L.push(BP('ammo', 'ammo', T.ammo[0], (T.ammo[2] || fl + 0.3), { name: 'Ammo Rack', w: T.ammo[1] * 0.1 + 0.06, h: 0.4, n: T.ammo[1], cal: G0.cal, layer: 'shell' }, T.ammo[2] ? 'w:ring' : 'core'));
  if (T.ammo[2]) L[L.length - 1].p.turret = true;
  T.crew.forEach(([x, role, rec], i) => L.push(BP('c' + i, 'seat', x, fl + 0.2, { name: role === 'driver' ? "Driver's Seat" : i === 1 ? "Gunner's Seat" : "Commander's Seat", style: 'crew', role, color: C.dark, recline: rec != null ? rec : -0.05, legs: [1.45, -1.0], hy: 0.04 }, 'core', { crew: true })));
  return L;
}
for (const key of Object.keys(TANK)) {
  const T = TANK[key];
  defVehicle(key, { name: T.name, short: T.short, core: 'hull', desc: T.desc + ' Built from armour plates, road wheels, a diesel, a cannon on a mount and three crew seats. Right-click any part to drive.', parts: tankBlueprint(T) });
}
