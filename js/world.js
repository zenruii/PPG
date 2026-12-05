'use strict';
/* ============================================================
   The box everything lives in
   - Floor, walls and ceiling are one static body (G.ground), so
     nothing can leave and nothing exists outside it.
   - Maps set the box size, gravity and an optional terrain line
     (a heightfield of plain hills and cliffs), and spawn a scene.
   - World settings: gravity strength and direction, wind.
   - Follow camera (V) and undo (Ctrl+Z).
   ============================================================ */
const BOX = { w: 120, h: 40, terrain: null };
G.g = { x: 0, y: -9.8 };
G.wind = 0;
G.map = 'crossroads';
try { const m = localStorage.getItem('voidbox.map'); if (m) G.map = m; } catch (e) {}

/* height of the ground surface at x (0 on a flat floor) */
function groundY(x) {
  const T = BOX.terrain;
  if (!T) return 0;
  if (x <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) {
    if (x > T[i][0]) continue;
    const [x0, y0] = T[i - 1], [x1, y1] = T[i];
    return x1 - x0 < 1e-6 ? Math.max(y0, y1) : y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return T[T.length - 1][1];
}
/* highest ground between x0 and x1: where something wide should be set down */
function groundMax(x0, x1) {
  let m = Math.max(groundY(x0), groundY(x1));
  if (BOX.terrain) for (const [x, y] of BOX.terrain) if (x >= x0 && x <= x1) m = Math.max(m, y);
  return m;
}
const camZmin = () => Math.max(4, Math.min(R.W / (BOX.w + 8), R.H / (BOX.h + 6)));

/* rebuild the floor, walls, ceiling and terrain for a map */
function buildBox(map) {
  BOX.w = map.w || 120; BOX.h = map.h || 40;
  BOX.terrain = map.terrain ? map.terrain(BOX.w / 2) : null;
  const b = G.ground;
  for (let fx = b.getFixtureList(); fx;) { const n = fx.getNext(); b.destroyFixture(fx); fx = n; }
  const hw = BOX.w / 2, H = BOX.h, T = 4, oy = 2;          // the ground body sits at y = -2
  const add = (shape) => b.createFixture(shape, { friction: 0.9, restitution: MAT.stone.restitution, userData: { mat: 'stone' } });
  add(Sh.box(hw + T, 2, 0, 0));                                   // floor, top at y = 0
  add(Sh.box(T / 2, H / 2 + T, -hw - T / 2, H / 2 + oy));         // left wall
  add(Sh.box(T / 2, H / 2 + T, hw + T / 2, H / 2 + oy));          // right wall
  add(Sh.box(hw + T, T / 2, 0, H + T / 2 + oy));                  // ceiling
  const Tr = BOX.terrain;
  if (Tr) for (let i = 0; i < Tr.length - 1; i++) {
    const [x0, y0] = Tr[i], [x1, y1] = Tr[i + 1];
    if (x1 - x0 < 0.01 || (y0 < 0.005 && y1 < 0.005)) continue;
    const pts = [[x0, 0], [x1, 0]];
    if (y1 > 0.005) pts.push([x1, y1]);
    if (y0 > 0.005) pts.push([x0, y0]);
    add(Sh.poly(pts.map(([x, y]) => [x, y + oy])));
  }
  b.getUserData().stains.length = 0;
}

/* ---------- maps ---------- */
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function heightfield(hw, step, fn) { const out = []; for (let x = -hw; x <= hw + 1e-6; x += step) out.push([x, Math.max(0, fn(x))]); return out; }
const on = (x) => groundY(x);
const MAPS = {
  crossroads: {
    name: 'Crossroads', desc: 'Flat ground: a weapon rack, armoured dummies, a cottage, a tank and a car.', w: 120, h: 40, g: 9.8,
    cam: { x: 0.4, y: 3.2 },
    scene() {
      // left edge: a crewed Sherman and a watchtower with a lookout under a hanging lamp
      spawnItem('sherman', -22, 0, false);
      const T = spawnItem('tower', -15.5, 0, false);
      const roof = T && T.parts.filter((e) => e.def.comp === 'bslab').pop();
      if (roof) T.hang(0.75, 7.4, roof, 0.55);
      new Dummy(-15.9, 5.25, 1);
      // cover and crates
      spawnItem('crate', -11.6, 0.4); spawnItem('crate_s', -10.8, 0.25);
      for (const [x, y] of [[-9.95, 0.12], [-9.2, 0.12], [-8.45, 0.12], [-9.6, 0.36], [-8.85, 0.36], [-9.2, 0.6]]) spawnItem('sandbag', x, y);
      // weapon rack
      spawnItem('platform', -5.8, 1.05);
      spawnItem('glock', -6.9, 1.2); spawnItem('ak47', -5.85, 1.22); spawnItem('mossberg', -4.75, 1.22);
      spawnItem('katana', -6.6, 0.1); spawnItem('grenade', -5.2, 0.1); spawnItem('bat', -4.2, 0.1);
      // the spawn: a lit sign on two posts over three dummies in rising armour
      for (const x of [-2.5, 2.5]) spawnPart('hx_bbeam', { len: 3.3, h: 0.16, style: 'steel', vert: true, paint: '#d8d8d4' }, x, 1.67);
      spawnPart('hx_bsign', { w: 5.4, h: 0.75, text: ['VOIDBOX'], bg: '#1f2229', fg: '#f2c230' }, 0, 3.72);
      for (const e of G.entities) if (e.def && (e.def.comp === 'bsign' || e.def.comp === 'bbeam') && Math.abs(e.body.getPosition().x) < 3) {
        autoWeld(e.body, 3);
        // the posts stand to one side in depth: dummies walk past them
        if (e.def.comp === 'bbeam') for (let fx = e.body.getFixtureList(); fx; fx = fx.getNext()) fx.setFilterMaskBits(fx.getFilterMaskBits() & ~CAT.FLESH);
      }
      new Dummy(-1.3, 0, -1);
      spawnItem('dummy_light', 0, 0, false);
      spawnItem('dummy_heavy', 1.3, 0, false);
      spawnItem('glass', 3.6, 0.61);
      // the cottage, fully in frame, with someone home
      buildHouse(8.5, 0, false);
      new Dummy(7.4, 0.3, -1);
      // right edge: a sedan lined up on a ramp with a barrel past it
      spawnItem('sedan', 16.2, 0, false);
      spawnItem('ramp', 20.6, 0);
      spawnItem('barrel', 23.6, 0.45);
    },
  },
  hills: {
    name: 'Hills', desc: 'Rolling hills to drive over, with a steep one to jump.', w: 160, h: 44, g: 9.8,
    cam: { x: 0, y: 4 },
    terrain: (hw) => heightfield(hw, 0.8, (x) => {
      const base = 1.6 + 1.7 * Math.sin(0.085 * x + 1.1) + 0.8 * Math.sin(0.23 * x + 0.4);
      const flat = 1.6 + 1.7 * Math.sin(1.1) + 0.8 * Math.sin(0.4);
      const jump = 4.2 * Math.exp(-(((x - 34) / 4.2) ** 2));
      return lerp(flat, base, smooth(5, 9, Math.abs(x))) + jump;
    }),
    scene() {
      buildVehicle('chassis', -6, false, groundMax(-8, -4) + 0.05);
      buildVehicle('pickup', 10, false, groundMax(7.5, 12.5) + 0.05);
      for (const [x, f] of [[-2.2, -1], [0, -1], [2.2, 1], [-16, 1], [22, -1]]) new Dummy(x, on(x) + 0.02, f);
      spawnItem('dummy_light', 4, on(4) + 0.02, false);
      for (const x of [-12, -11.2, 27]) spawnItem('crate', x, on(x) + 0.4);
      spawnItem('barrel', 30, on(30) + 0.45);
      spawnItem('platform', -3, on(-3) + 1.1);
      spawnItem('ak47', -3.6, on(-3) + 1.25); spawnItem('glock', -2.4, on(-3) + 1.25);
    },
  },
  cliffs: {
    name: 'Cliffs', desc: 'A high plateau, a ledge halfway down, and a long drop.', w: 120, h: 44, g: 9.8,
    cam: { x: -3, y: 6 },
    terrain: (hw) => [[-hw, 10], [-7, 10], [-6.95, 4.5], [-4.5, 4.5], [-4.45, 0], [16, 0], [22, 1.8], [28, 0], [hw, 0]],
    scene() {
      buildVehicle('sedan', -22, false, 10.02);
      for (const [x, f] of [[-9.5, 1], [-11.5, 1], [-13.5, -1]]) new Dummy(x, 10.02, f);
      new Dummy(-5.6, 4.52, 1);
      for (const x of [1, 3.2]) new Dummy(x, 0.02, -1);
      spawnItem('spikes', -2.2, 0); spawnItem('spikes', -0.9, 0);
      spawnItem('crate', 6, 0.4); spawnItem('crate', 6.1, 1.2); spawnItem('barrel', 7.2, 0.45);
      spawnItem('glass', 9, 0.61);
      spawnItem('platform', -16, 11.1);
      spawnItem('mossberg', -16.6, 11.25); spawnItem('grenade', -15.4, 11.2);
    },
  },
  moon: {
    name: 'Moon', desc: 'One sixth gravity and a few craters. Everything floats a little.', w: 140, h: 48, g: 1.62,
    cam: { x: 0, y: 4 },
    terrain: (hw) => heightfield(hw, 0.6, (x) => {
      let y = 0.8;
      for (const [cx, r] of [[-26, 5], [-9, 2.6], [17, 4], [40, 6]]) {
        const d = Math.abs(x - cx) / r;
        if (d < 1) y -= 0.7 * (1 - d * d);
        else if (d < 1.5) y += 0.35 * Math.sin((d - 1) / 0.5 * Math.PI);
      }
      return y;
    }),
    scene() {
      buildVehicle('chassis', -3, false, groundMax(-5, -1) + 0.05);
      for (const [x, f] of [[2, -1], [4, -1], [-12, 1], [10, -1]]) new Dummy(x, on(x) + 0.02, f);
      spawnItem('dummy_heavy', 6, on(6) + 0.02, false);
      for (const x of [13, 14.1]) spawnItem('crate', x, on(x) + 0.4);
      spawnItem('ball', 0, on(0) + 0.3);
      spawnItem('barrel', -18, on(-18) + 0.45);
    },
  },
  empty: { name: 'Empty Box', desc: 'Flat floor and nothing else. Build from scratch.', w: 120, h: 40, g: 9.8, cam: { x: 0, y: 3.2 }, scene() {} },
};

const World = {
  get map() { return MAPS[G.map] || MAPS.crossroads; },
  /* rebuild the box for the current map, then lay out its scene */
  load(id) {
    if (id && MAPS[id]) { G.map = id; try { localStorage.setItem('voidbox.map', id); } catch (e) {} }
    const M = this.map;
    buildBox(M);
    this.setGravity(M.g, this.dir || 'down');
    M.scene();
    if (typeof MachFx !== 'undefined') MachFx.ensure && MachFx.ensure();
  },
  frameCam(instant) {
    const M = this.map, small = window.innerWidth < 760;
    Cam.tz = small ? 40 : Math.max(30, Math.min(80, R.W / 25.5));
    Cam.tx = M.cam.x + (small ? -0.9 : 0); Cam.ty = M.cam.y;
    if (instant) { Cam.z = Cam.tz; Cam.x = Cam.tx; Cam.y = Cam.ty; }
  },
  dir: 'down',
  gmag: 9.8,
  setGravity(mag, dir) {
    this.gmag = mag; this.dir = dir || this.dir;
    const d = { down: [0, -1], up: [0, 1], left: [-1, 0], right: [1, 0] }[this.dir] || [0, -1];
    G.g = { x: d[0] * mag, y: d[1] * mag };
    G.world.setGravity(v2(G.g.x, G.g.y));
    for (let b = G.world.getBodyList(); b; b = b.getNext()) if (b.isDynamic()) b.setAwake(true);
    if (typeof WorldPanel !== 'undefined') WorldPanel.sync();
  },
  setWind(w) { G.wind = w; if (typeof WorldPanel !== 'undefined') WorldPanel.sync(); },
  /* each step: wind pushes on anything with surface to catch it */
  step(dt) {
    if (Math.abs(G.wind) < 0.05) return;
    for (let b = G.world.getBodyList(); b; b = b.getNext()) {
      if (!b.isDynamic()) continue;
      const ud = b.getUserData();
      if (ud && ud.anchored) continue;
      let y0 = 1e9, y1 = -1e9;
      for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) { if (fx.isSensor()) continue; const ab = fx.getAABB(0); y0 = Math.min(y0, ab.lowerBound.y); y1 = Math.max(y1, ab.upperBound.y); }
      if (y1 < y0) continue;
      const rel = G.wind - b.getLinearVelocity().x;
      b.applyForceToCenter(v2(0.3 * rel * Math.abs(rel) * Math.min(2.5, y1 - y0), 0), true);
    }
  },
};

/* ---------- world panel: maps, gravity, wind ---------- */
const WorldPanel = {
  el: null,
  init() {
    const el = this.el = document.getElementById('world');
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.innerHTML = `<header><b>World</b><button type="button" data-a="close" aria-label="Close">${svg('close')}</button></header>
      <section><h3>Map</h3><div class="maps">${Object.entries(MAPS).map(([id, M]) => `<button type="button" class="map" data-map="${id}"><b>${M.name}</b><small>${M.desc}</small></button>`).join('')}</div>
      <p class="note">Loading a map clears the scene.</p></section>
      <section><h3>Gravity <output id="w-gv"></output></h3>
        <input type="range" id="w-g" min="0" max="2" step="0.01" aria-label="Gravity strength">
        <div class="seg"><button type="button" data-g="0">Zero-g</button><button type="button" data-g="1.62">Moon</button><button type="button" data-g="9.8">Earth</button><button type="button" data-g="19.6">2 g</button></div>
        <div class="seg" aria-label="Gravity direction"><button type="button" data-d="down">Down</button><button type="button" data-d="up">Up</button><button type="button" data-d="left">Left</button><button type="button" data-d="right">Right</button></div></section>
      <section><h3>Wind <output id="w-wv"></output></h3>
        <input type="range" id="w-w" min="-25" max="25" step="0.5" aria-label="Wind speed">
        <div class="seg"><button type="button" data-w="-12">Left gale</button><button type="button" data-w="0">Calm</button><button type="button" data-w="12">Right gale</button></div></section>
      <footer><button type="button" data-a="defaults">Map defaults</button></footer>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      Sound.init();
      if (b.dataset.a === 'close') return this.toggle(false);
      if (b.dataset.a === 'defaults') { World.setGravity(World.map.g, 'down'); World.setWind(0); return; }
      if (b.dataset.map) {
        if (b.classList.contains('arm')) { b.classList.remove('arm'); Undo.clear(); World.dir = 'down'; G.wind = 0; G.map = b.dataset.map; Game.reset(); this.sync(); return; }
        for (const x of el.querySelectorAll('.map.arm')) x.classList.remove('arm');
        b.classList.add('arm'); setTimeout(() => b.classList.remove('arm'), 2500);
        return;
      }
      if (b.dataset.g != null) World.setGravity(+b.dataset.g, World.dir);
      if (b.dataset.d) World.setGravity(World.gmag, b.dataset.d);
      if (b.dataset.w != null) World.setWind(+b.dataset.w);
    });
    el.querySelector('#w-g').addEventListener('input', (e) => World.setGravity(+e.target.value * 9.8, World.dir));
    el.querySelector('#w-w').addEventListener('input', (e) => World.setWind(+e.target.value));
    this.sync();
  },
  toggle(v) { this.el.hidden = v === undefined ? !this.el.hidden : !v; if (!this.el.hidden) this.sync(); UI.syncSim && UI.syncSim(); },
  sync() {
    const el = this.el; if (!el) return;
    const g = World.gmag;
    el.querySelector('#w-g').value = (g / 9.8).toFixed(2);
    el.querySelector('#w-gv').textContent = g < 0.01 ? 'zero-g' : `${(g / 9.8).toFixed(2)} g · ${g.toFixed(1)} m/s²`;
    el.querySelector('#w-w').value = G.wind;
    el.querySelector('#w-wv').textContent = Math.abs(G.wind) < 0.05 ? 'calm' : `${Math.abs(G.wind).toFixed(1)} m/s ${G.wind < 0 ? 'to the left' : 'to the right'}`;
    for (const b of el.querySelectorAll('[data-map]')) b.classList.toggle('on', b.dataset.map === G.map);
    for (const b of el.querySelectorAll('[data-d]')) b.classList.toggle('on', b.dataset.d === World.dir);
    for (const b of el.querySelectorAll('[data-g]')) b.classList.toggle('on', Math.abs(+b.dataset.g - g) < 0.05);
    for (const b of el.querySelectorAll('[data-w]')) b.classList.toggle('on', Math.abs(+b.dataset.w - G.wind) < 0.05);
  },
};

/* ---------- follow camera ---------- */
function entCenter(e) {
  if (!e || e.dead) return null;
  if (e.kind === 'dummy') return e.parts.chest.body.getWorldCenter();
  const b = e.body || (e.bodies && e.bodies.find((q) => !q._dead));
  return b && !b._dead ? b.getWorldCenter() : null;
}
const Follow = {
  ent: null,
  set(e) { this.ent = e && !e.dead ? e : null; if (this.ent) UI.toast(`Following ${this.ent.name}`); },
  toggle(e) { if (this.ent && (!e || e === this.ent)) { this.ent = null; UI.toast('Camera free'); } else this.set(e); },
  frame(dt) {
    if (!this.ent) return;
    const c = entCenter(this.ent);
    if (!c) { this.ent = null; return; }
    const k = Math.min(1, dt * 5);
    Cam.tx += (c.x - Cam.tx) * k; Cam.ty += (c.y + 0.6 - Cam.ty) * k;
  },
};

/* ---------- undo ----------
   Every user edit is wrapped: whatever appeared is removed again, whatever
   disappeared is put back as new, and new welds, ropes and pins are cut. */
const Undo = {
  stack: [],
  clear() { this.stack.length = 0; },
  snapRec(e) {
    if (e.kind === 'dummy') {
      const ab = e.parts.abdomen.body.getPosition();
      return { dummy: true, x: ab.x, y: e.lowestY ? e.lowestY() : ab.y - 1, f: e.f, kit: e.armorKit || null };
    }
    if (e.kind !== 'item' || !e.def || !e.body || e.body._dead || e.def.debris) return null;
    const p = e.body.getPosition(), a = e.body.getAngle(), flip = e.sy < 0;
    const fx = e.body.getFixtureList();
    return { id: e.def.id, x: p.x, y: p.y, ang: a - (flip ? Math.PI : 0), flip, p: e.p ? JSON.parse(JSON.stringify(e.p)) : null, g: fx ? fx.getFilterGroupIndex() : 0, anchored: isAnchored(e) };
  },
  wrap(fn, label) {
    const before = new Map();
    for (const e of G.entities) if (e !== G.groundEnt && !e.dead) before.set(e, null);
    // positions are only needed for things that might disappear; record them lazily but before fn runs
    for (const e of before.keys()) before.set(e, this.snapRec(e));
    const w0 = new Set(G.welds || []), r0 = new Set(G.ropes), p0 = new Set(G.pins);
    const out = fn();
    const added = G.entities.filter((e) => e !== G.groundEnt && !e.dead && !before.has(e) && !e.def?.debris);
    const removed = [...before].filter(([e, r]) => e.dead && r).map(([, r]) => r);
    const joints = [...(G.welds || []).filter((w) => !w0.has(w)).map((w) => w.j), ...G.ropes.filter((r) => !r0.has(r)).map((r) => r.j), ...G.pins.filter((p) => !p0.has(p)).map((p) => p.j)];
    if (added.length || removed.length || joints.length) {
      this.stack.push({ added, removed, joints, label });
      if (this.stack.length > 40) this.stack.shift();
    }
    return out;
  },
  /* a drag that moved something: remember where its bodies were */
  beginMove(e) {
    if (!e || e.dead) return;
    this.move = { e, st: e.bodies.filter((b) => !b._dead).map((b) => [b, b.getPosition().clone ? b.getPosition().clone() : v2(b.getPosition().x, b.getPosition().y), b.getAngle()]) };
  },
  endMove() {
    const m = this.move; this.move = null;
    if (!m || m.e.dead) return;
    const moved = m.st.some(([b, p]) => !b._dead && Math.hypot(b.getPosition().x - p.x, b.getPosition().y - p.y) > 0.4);
    if (moved) { this.stack.push({ move: m }); if (this.stack.length > 40) this.stack.shift(); }
  },
  undo() {
    const a = this.stack.pop();
    if (!a) { UI.toast('Nothing to undo'); return; }
    if (a.move) {
      for (const [b, p, ang] of a.move.st) if (!b._dead) { b.setTransform(p, ang); b.setLinearVelocity(v2(0, 0)); b.setAngularVelocity(0); b.setAwake(true); }
      UI.toast('Undid move'); return;
    }
    for (const j of a.joints) if (!j._dead) killJoint(j);
    G.welds = (G.welds || []).filter((w) => !w.j._dead);
    G.ropes = G.ropes.filter((r) => !r.j._dead); G.pins = G.pins.filter((p) => !p.j._dead);
    for (const e of a.added) if (!e.dead) { if (G.vehicle === e) G.vehicle = null; if (Follow.ent === e) Follow.ent = null; e.remove(); }
    const back = [];
    for (const r of a.removed) {
      if (r.dummy) { const d = new Dummy(r.x, Math.max(groundY(r.x), r.y), r.f); if (r.kit && d.setArmor) d.setArmor(r.kit); continue; }
      const def = ITEM[r.id]; if (!def) continue;
      if (r.p) COMP_P = Object.assign({}, r.p, r.g < 0 ? { _g: r.g } : {});
      const it = new Item(def, r.x, r.y, r.flip, r.ang);
      COMP_P = null;
      if (r.anchored) setAnchored(it, true);
      back.push(it);
    }
    for (const it of back) {
      if (it.dead || !it.body) continue;
      if (it.def.part && typeof autoWeld === 'function') autoWeld(it.body);
      else if (typeof isComp === 'function' && isComp(it)) autoJoin(it);
    }
    if (back.some((it) => isComp(it)) && typeof MachFx !== 'undefined' && MachFx.ensure) MachFx.ensure();
    const n = a.added.length + a.removed.length + a.joints.length;
    UI.toast(`Undid ${a.label || 'edit'}${n > 1 ? ` (${n} changes)` : ''}`);
    Sound.play('click', 0.5);
  },
};
