'use strict';
/* ============================================================
   Universal components
   Vehicles (and buildings, see houses.js) are put together from a
   small set of generic parts. Every part type takes parameters, so a
   sedan door, a pickup bed side and a tank glacis are all the same
   "panel" with a different outline, paint and thickness. A vehicle is
   just a particular arrangement of parts; nothing about a part
   depends on which vehicle it is in.

   Parts join with three universal connectors:
     weld   rigid, snaps under load (build.js)
     axle   sprung wheel joint with a motor (wheels)
     mount  hinge with limits (cannons)
   Whatever is joined to an engine is a machine: wheels on its axles
   drive, its seats hold a crew, its cannons fire, its lights come on.
   ============================================================ */

CAT.SHELL = 0x0020;                     // body panels: crew inside a vehicle pass through them
MAT.sheet = { density: 60, friction: 0.45, restitution: 0.1, resist: 16, soft: false, sound: 'metal', spark: 'spark' };
WELD_F.sheet = 26000;

let COMP_P = null;                      // parameters for the part being built next
const COMP = {};
function defComp(type, S) { S.type = type; COMP[type] = S; return S; }

/* a catalog (or hidden) item whose shape and look come from a part type plus parameters */
function partDef(id, type, p, o = {}) {
  const S = COMP[type];
  const P = Object.assign({}, S.defaults || {}, p);
  const d = Object.assign({ id, comp: type, p: P, cat: S.cat || 'vparts', snap: true, bullet: false, noSheen: true, ld: 0.05, ad: 0.2 }, o);
  d.part = !!S.building;
  d.mat = P.mat || (S.matOf ? S.matOf(P) : S.mat);
  d.fix = S.fix(P);
  d.z = S.z ? S.z(P) : 20;
  d.build = buildComp;
  d.draw = (ctx, it) => S.draw(ctx, it.p || d.p, it);
  if (S.init) d.init = (it) => S.init(it, it.p);
  if (S.update) d.update = (it, dt) => S.update(it, dt, it.p);
  if (S.activate) d.activate = (it) => S.activate(it, it.p);
  if (S.lightFx) d.lightFx = (it) => S.lightFx(it, it.p);
  if (S.onRemove) d.onRemove = (it) => S.onRemove(it, it.p);
  if (S.icon) d.icon = (ctx, it) => S.icon(ctx, d.p, it);
  return defItem(d);
}
function buildComp(it, x, y, a, sy) {
  const d = it.def, S = COMP[d.comp];
  const p = it.p = Object.assign({}, d.p, COMP_P || {});
  COMP_P = null;
  if (p.name) it.name = p.name;
  it.z = S.z ? S.z(p) : d.z;
  const layer = S.layer ? S.layer(p) : 'base';
  const inner = layer === 'inner', shell = layer === 'shell';
  const mask = S.mask ? S.mask(p) : undefined;
  const fx = S.fix(p).map((f) => ({ shape: fixShape(f, sy), mat: f.mat, ud: f.ud, density: f.density, friction: f.friction, restitution: f.restitution,
    sensor: inner || !!f.sensor, cat: inner ? CAT.DEBRIS : shell ? CAT.SHELL : CAT.ITEM, mask: inner ? 0 : (f.mask != null ? f.mask : mask) }));
  const ud = { comp: d.comp, bpart: !!S.building };
  if (p.armor) ud.armor = p.armor;
  if (S.ud) Object.assign(ud, S.ud(p, it));
  const b = makeBody(it, { x, y, angle: a, mat: p.mat || (S.matOf ? S.matOf(p) : S.mat) || 'metal', sy, ld: 0.05, ad: 0.2, group: p._g || 0, ud }, fx);
  const m = S.mass ? S.mass(p) : null;
  if (m) setMass(b, m);
  delete p._g;
  return b;
}
function spawnPart(id, p, x, y, flip = false, ang = 0) {
  COMP_P = p || null;
  const it = new Item(ITEM[id], x, y, flip, ang);
  COMP_P = null;
  return it;
}
const isComp = (e) => !!(e && !e.dead && e.def && e.def.comp);
function polyBounds(pts) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}
/* make a polygon counter-clockwise and convex-safe for planck (it rejects clockwise winding) */
function ccw(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a < 0 ? pts.slice().reverse() : pts;
}

/* ---------- collision groups: parts of one machine never collide with each other ---------- */
function groupOf(b) { const f = b && !b._dead && b.getFixtureList(); return f ? f.getFilterGroupIndex() : 0; }
function setGroup(b, g) {
  for (let f = b.getFixtureList(); f; f = f.getNext()) {
    if (f.getFilterGroupIndex() === g) continue;
    f.setFilterData({ groupIndex: g, categoryBits: f.getFilterCategoryBits(), maskBits: f.getFilterMaskBits() });
  }
}
function shareGroup(a, b) {
  if (!isComp(a) || !isComp(b)) return;
  const ga = groupOf(a.body), gb = groupOf(b.body);
  const g = ga < 0 ? ga : gb < 0 ? gb : -(G.groupCounter++);
  for (const it of [a, b]) {
    const gi = groupOf(it.body);
    if (gi === g) continue;
    const list = gi < 0 ? [...scanMachine(it).items] : [it];
    for (const e of list) for (const bd of e.bodies) if (!bd._dead) setGroup(bd, g);
  }
}

/* ---------- connectors ---------- */
function weldParts(a, b, at, breakF) {
  if (!a || !b || a.dead || b.dead) return null;
  const p = at || touchPoint(a.body, b.body) || touchPoint(b.body, a.body) || a.body.getWorldCenter();
  const w = weldBodies(a.body, b.body, p, breakF);
  shareGroup(a, b);
  return w;
}
function axleJoin(wheel, carrier, hz, damp) {
  const c = wheel.body.getPosition();
  const axis = carrier.body.getWorldVector(v2(0, 1));
  const j = G.world.createJoint(new PL.WheelJoint({ enableMotor: true, maxMotorTorque: 0, motorSpeed: 0, frequencyHz: hz || wheel.p.hz || 4.5, dampingRatio: damp || wheel.p.damp || 0.7 }, carrier.body, wheel.body, v2(c.x, c.y), axis));
  wheel.axle = j; wheel.joints.push(j);
  shareGroup(wheel, carrier);
  return j;
}
function mountJoin(gun, carrier) {
  const c = gun.body.getPosition(), f = gun.sy, e = gun.p.elev || [-0.1, 0.3];
  const lo = f > 0 ? e[0] : -e[1], hi = f > 0 ? e[1] : -e[0];
  const j = G.world.createJoint(new PL.RevoluteJoint({ enableLimit: true, lowerAngle: lo, upperAngle: hi, enableMotor: true, maxMotorTorque: gun.p.aimTorque || 9000, motorSpeed: 0 }, carrier.body, gun.body, v2(c.x, c.y)));
  gun.mount = j; gun.joints.push(j);
  shareGroup(gun, carrier);
  return j;
}
/* parts placed by hand join whatever they land on: wheels get an axle, guns a mount, the rest weld */
function autoJoin(it) {
  if (!isComp(it)) return 0;
  const S = COMP[it.def.comp], b = it.body;
  if (S.joint === 'none') return 0;
  const near = [];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) { const ab = fx.getAABB(0); x0 = Math.min(x0, ab.lowerBound.x); y0 = Math.min(y0, ab.lowerBound.y); x1 = Math.max(x1, ab.upperBound.x); y1 = Math.max(y1, ab.upperBound.y); }
  const seen = new Set(), loose = [];
  G.world.queryAABB(new PL.AABB(v2(x0 - 0.08, y0 - 0.08), v2(x1 + 0.08, y1 + 0.08)), (fx) => {
    const o = fx.getBody(), e = entOf(o);
    if (o === b || seen.has(o) || !isComp(e) || e === it || COMP[e.def.comp].building || COMP[e.def.comp].layer?.(e.p) === 'inner') return true;
    seen.add(o);
    if (e.def.comp !== 'wheel') near.push(e);
    else if (!e.axle || e.axle._dead) loose.push(e);
    return true;
  });
  // a frame or panel set down on loose wheels picks them up on sprung axles
  let n0 = 0;
  if (S.joint !== 'axle' && S.joint !== 'mount' && S.joint !== 'attach') for (const w of loose) { axleJoin(w, it); n0++; }
  if (!near.length) return n0;
  const c = b.getWorldCenter();
  const dist2 = (e) => { const q = e.body.getWorldCenter(); return (q.x - c.x) ** 2 + (q.y - c.y) ** 2; };
  near.sort((a, b2) => dist2(a) - dist2(b2));
  if (S.joint === 'axle') { axleJoin(it, near[0]); return 1; }
  if (S.joint === 'mount') { mountJoin(it, near.find((e) => e.body.getFixtureList().testPoint(c)) || near[0]); return 1; }
  if (S.joint === 'attach') { weldParts(it, near[0], c, 1e7); return 1; }
  let n = 0;
  for (const e of near) {
    if (n >= 4) break;
    const p = touchPoint(b, e.body) || touchPoint(e.body, b);
    if (p) { weldParts(it, e, p); n++; }
  }
  return n + n0;
}

/* ---------- machines ---------- */
function scanMachine(it0) {
  const M = { t: G.time, items: new Set(), bodies: new Set(), engines: [], wheels: [], seats: [], cannons: [], lights: [], ammo: [], fuel: [], running: false, burnT: 0 };
  const stack = [it0.body], seen = new Set();
  while (stack.length) {
    const b = stack.pop();
    if (!b || b._dead || seen.has(b)) continue;
    seen.add(b);
    const e = entOf(b);
    if (!isComp(e)) continue;
    M.bodies.add(b);
    if (!M.items.has(e)) M.items.add(e);
    for (let je = b.getJointList(); je; je = je.next) {
      const j = je.joint, t = j.getType();
      if (j._dead || t === 'mouse-joint' || t === 'rope-joint' || t === 'prismatic-joint') continue;
      const o = je.other;
      if (!seen.has(o) && o.isDynamic()) stack.push(o);
    }
  }
  const old = it0._m;
  const names = {};
  for (const e of M.items) {
    const c = e.def.comp;
    if (c === 'engine') M.engines.push(e);
    else if (c === 'wheel' && e.axle && !e.axle._dead) M.wheels.push(e);
    else if (c === 'seat') M.seats.push(e);
    else if (c === 'cannon') M.cannons.push(e);
    else if (c === 'light') M.lights.push(e);
    else if (c === 'ammo') M.ammo.push(e);
    else if (c === 'fuel') M.fuel.push(e);
    if (e.p.vname) names[e.p.vname] = (names[e.p.vname] || 0) + 1;
    if (e._m && e._m.burnT > M.burnT) M.burnT = e._m.burnT;
  }
  if (old) { M.running = old.running; M.thr = old.thr; }
  M.name = Object.keys(names).sort((a, b) => names[b] - names[a])[0] || 'Machine';
  M.engines.sort((a, b) => a.id - b.id);
  for (const e of M.items) e._m = M;
  return M;
}
function machineOf(it) {
  const m = it._m;
  if (m && G.time - m.t < 0.4 && G.time >= m.t && m.items.has(it)) return m;
  return scanMachine(it);
}
const seatOK = (s) => { const d = s.occ; return !!(d && !d.dead && d.alive && d.cons > 0.5 && d.seat && !d.seat._dead); };
function machineDriver(M) {
  if (!M.seats.length) return true;
  const ds = M.seats.filter((s) => s.p.role === 'driver');
  return (ds.length ? ds : M.seats).some(seatOK);
}
function machineGunner(M) {
  if (!M.seats.length) return true;
  const gs = M.seats.filter((s) => s.p.role !== 'driver');
  return (gs.length ? gs : M.seats).some(seatOK);
}
function machineStatus(M) {
  const live = M.engines.filter((e) => !e.st.dead);
  if (M.seats.length && M.seats.every((s) => !s.occ || s.occ.dead || !s.occ.alive)) return M.seats.some((s) => s.occ) ? 'Crew dead' : 'No crew';
  if (M.engines.length && !live.length) return 'Engine destroyed';
  if (!M.engines.length) return M.cannons.length ? 'No engine' : 'No engine fitted';
  if (!machineDriver(M)) return 'No driver';
  if (!M.wheels.length) return 'No wheels';
  const c = M.cannons[0];
  if (c && c.cool > 0) return `Reloading ${c.cool.toFixed(1)} s`;
  if (c && !machineGunner(M)) return 'Gun crew down';
  return G.vehicle && M.items.has(G.vehicle) ? 'Driving' : 'Ready';
}

/* the engine with the lowest id runs the machine: throttle, brakes, gun laying, sound, exhaust */
function driveMachine(M, eng, dt) {
  const me = G.vehicle && !G.vehicle.dead && M.items.has(G.vehicle);
  const live = M.engines.filter((e) => !e.st.dead);
  const driver = machineDriver(M);
  const can = live.length > 0 && driver;
  let thr = 0, aim = 0;
  if (me) {
    if (Input.keys.has('KeyD')) thr += 1;
    if (Input.keys.has('KeyA')) thr -= 1;
    if (Input.keys.has('KeyW')) aim += 1;
    if (Input.keys.has('KeyS')) aim -= 1;
  }
  if (!can) thr = 0;
  M.running = me && can; M.thr = thr;
  const force = live.reduce((s, e) => s + e.p.force * clamp(e.st.hp / e.p.hp + 0.4, 0.4, 1), 0);
  const top = live.reduce((s, e) => Math.max(s, e.p.top), 0);
  const drv = M.wheels.filter((w) => w.p.drive !== false);
  const n = Math.max(1, drv.length);
  const crewed = M.seats.length > 0;
  for (const w of M.wheels) {
    const j = w.axle;
    if (!j || j._dead) continue;
    // an abandoned crewed machine rolls free; a driverless robot holds its brakes
    if (w.p.drive === false || (crewed && !driver) || !live.length) { j.enableMotor(!!w.p.brake && !crewed); j.setMotorSpeed(0); j.setMaxMotorTorque(w.p.brake || 0); continue; }
    const r = w.p.flat ? w.p.r * 0.86 : w.p.r;
    j.enableMotor(true);
    j.setMotorSpeed(-thr * top / r * (w.p.flat ? 0.6 : 1));
    j.setMaxMotorTorque(force * r / n * (thr ? 1 : 0.55));
  }
  const gunner = machineGunner(M);
  for (const c of M.cannons) if (c.mount && !c.mount._dead) c.mount.setMotorSpeed(gunner ? aim * 0.45 * c.sy : 0);
  // sound and smoke
  if (M.running) {
    if (!eng.hum) eng.hum = Sound.hum(eng.p.hum || 40, 0.05);
    if (eng.hum) eng.hum.set((eng.p.hum || 40) + Math.abs(thr) * (eng.p.hum || 40) * 0.8, 0.04 + Math.abs(thr) * 0.05);
  } else if (eng.hum) { eng.hum.stop(); eng.hum = null; }
  if (M.running || (live.length && crewed && driver && Math.random() < 0.012)) {
    for (const e of live) {
      if (Math.random() > (M.running ? 0.25 + Math.abs(thr) * 0.4 : 1)) continue;
      const ex = e.p.exhaust ? e.wp(e.p.exhaust[0], e.p.exhaust[1]) : e.body.getWorldCenter();
      smoke(ex.x, ex.y, 1, 0.06 + Math.abs(thr) * 0.06 * (e.p.diesel ? 2 : 1), e.p.diesel ? 'rgba(45,45,48,' : 'rgba(150,150,156,', 1.4, -e.sy * 0.5, 0.5);
    }
  }
}

/* drive / fire / status hooks that the UI calls on the machine's engine */
function enterMachine(it) {
  const M = machineOf(it);
  const eng = M.engines[0];
  if (!eng) { UI.toast('No engine fitted'); return; }
  G.vehicle = G.vehicle === eng ? null : eng;
  if (G.vehicle) UI.toast(`Driving ${M.name}: A / D to drive, W / S to aim, Space to fire`);
}
function fireMachine(M) {
  let any = false;
  for (const c of M.cannons) any = fireCannon(c) || any;
  if (!any && !M.cannons.length) Sound.play('click', 0.5);
}

/* ---------- crew ---------- */
function setCrewLayer(d, on) {
  for (const p of d.partList) {
    const fx = p.body.getFixtureList();
    fx.setFilterData({ groupIndex: d.group, categoryBits: on ? CAT.CREW : CAT.FLESH, maskBits: on ? 0xffff & ~CAT.CREW & ~CAT.SHELL : 0xffff });
  }
}
const SEAT_POSE = { abdomen: 0.1, head: 0.05, thighF: 1.45, thighB: 1.4, shinF: -1.1, shinB: -1.1, footF: -0.4, footB: -0.4, uarmF: 0.95, uarmB: 0.9, larmF: 0.9, larmB: 0.9 };
function seatDummy(seat, d) {
  if (!seat || seat.dead || !d || d.dead) return false;
  if (seat.occ && !seat.occ.dead && seat.occ.seat && !seat.occ.seat._dead) return false;
  if (d.seat) unseatDummy(d);
  const p = seat.p, f = d.f;
  d.recline = p.recline != null ? p.recline : -0.05;
  d.sitLegs = p.legs || null;
  const pose = Object.assign({}, SEAT_POSE, p.legs ? { thighF: p.legs[0], thighB: p.legs[0] - 0.05, shinF: p.legs[1], shinB: p.legs[1] } : {});
  d.pose(seat.body.getPosition().x, 90, pose, seat.body.getAngle() - (seat.sy < 0 ? Math.PI : 0) + d.recline * f);
  const hip = seat.wp(p.hx || 0, p.hy || 0.2);
  const ab = d.parts.abdomen.body, cur = ab.getWorldPoint(v2(0, -0.12));
  d.translate(hip.x - cur.x, hip.y + 0.06 - cur.y);
  setCrewLayer(d, true);
  d.seat = G.world.createJoint(new PL.WeldJoint({ frequencyHz: 3.5, dampingRatio: 0.6 }, seat.body, ab, ab.getWorldCenter()));
  d.vehicle = seat; seat.short = seat.p.vname || 'vehicle';
  d.state = 'seated';
  d._crewOut = 0;
  seat.occ = d;
  for (const q of d.partList) { q.body.setLinearVelocity(seat.body.getLinearVelocity()); q.body.setAwake(true); }
  return true;
}
function unseatDummy(d) {
  if (d.seat) killJoint(d.seat);
  d.seat = null;
  if (d.vehicle && d.vehicle.occ === d) d.vehicle.occ = null;
  d.vehicle = null;
  d._crewOut = G.time;           // stays able to pass through panels until clear of the vehicle
  MachFx.ensure();
}
/* drop a dummy on an empty seat and it sits down */
function trySeatNear(d) {
  if (!d || d.dead || d.seat) return false;
  const c = d.parts.abdomen.body.getWorldCenter();
  let best = null, bd = 0.75;
  for (const e of G.entities) {
    if (e.dead || !e.def || e.def.comp !== 'seat' || (e.occ && !e.occ.dead && e.occ.seat)) continue;
    const s = e.wp(e.p.hx || 0, e.p.hy || 0.2), dd = Math.hypot(s.x - c.x, s.y - c.y);
    if (dd < bd) { bd = dd; best = e; }
  }
  return best ? seatDummy(best, d) : false;
}

/* ---------- cannon shells: slope-aware penetration, behind-armour blast, ricochets ---------- */
function cannonShell(own, m, dir, g) {
  let pen = g.pen;
  const far = v2(m.x + dir.x * 220, m.y + dir.y * 220);
  const hits = rayAll(m, far, (fx) => !own.has(fx.getBody()));
  let end = far, through = null, stopped = false, bounced = false;
  const seen = new Set();
  for (const h of hits) {
    const b = h.body, ud = b.getUserData();
    if (seen.has(b)) continue;
    seen.add(b);
    if (b.isDynamic()) b.applyLinearImpulse(v2(dir.x * 60, dir.y * 60), h.p, true);
    if (ud.armor != null && ud.comp) {
      const cos = Math.abs(dir.x * h.n.x + dir.y * h.n.y);
      const eff = ud.armor / Math.max(0.2, cos);
      if (ud.armor > 8) { sparks(h.p.x, h.p.y, h.n.x, h.n.y, 22, '#ffd27a', 9); Sound.play('metal', 1); }
      if (ud.comp === 'cannon') {
        const gun = entOf(b);
        if (pen >= eff && gun && gun.mount && !gun.mount._dead && Math.random() < 0.6) { killJoint(gun.mount); gun.st.out = true; }
        Combat.addHole(b, h.p, 3);
        end = h.p; stopped = true;
        break;
      }
      if (pen >= eff) {
        if (ud.onShell) ud.onShell(b, pen * 1.2);
        Combat.addHole(b, h.p, Math.min(5, 1 + ud.armor / 15));
        pen -= eff * 0.7 + 15;
        if (!through || (through.thin && ud.armor > 8)) through = { p: h.p, it: entOf(b), thin: ud.armor <= 8 };   // bursts just behind the first real plate it goes through
        if (pen <= 0) { end = h.p; stopped = true; break; }
        continue;
      }
      if (ud.onShell) ud.onShell(b, pen * 1.6);
      Combat.addHole(b, h.p, 2.5);
      end = h.p; stopped = true;
      if (ud.armor > 8) through = null;      // through a skirt or thin plate, then stopped by the main armour: still outside
      if (cos < 0.55 && Math.random() < 0.75) {
        const dn = dir.x * h.n.x + dir.y * h.n.y;
        const rx = dir.x - 2 * dn * h.n.x, ry = dir.y - 2 * dn * h.n.y;
        G.tracers.push({ x1: h.p.x, y1: h.p.y, x2: h.p.x + rx * 25, y2: h.p.y + ry * 25 + rand(-2, 2), life: 0.12, max: 0.12, col: '255,220,160', w: 0.05 });
        bounced = true;
      }
      break;
    }
    if (ud.part) { ud.ent.bulletHit(ud.part, h.p, h.n, dir, 260 * clamp(pen / 60, 0.3, 1), { caliber: 3, dismember: true, label: 'Hit by a tank shell' }); pen -= 40; if (pen <= 0) { end = h.p; break; } continue; }
    if (ud.isGround || b.isStatic()) { end = h.p; stopped = true; if (ud.onBlast) ud.onBlast(b, 0.9); break; }
    if (ud.onShot) ud.onShot(b, h.p, 300, {});
    pen -= (MAT[ud.mat] || MAT.stone).resist * 1.5;
    if (pen <= 0) { end = h.p; stopped = true; break; }
  }
  G.tracers.push({ x1: m.x, y1: m.y, x2: end.x, y2: end.y, life: 0.12, max: 0.12, col: '255,215,150', w: 0.07 });
  if (through && (!stopped || through.p !== end)) {
    const bp = v2(through.p.x + dir.x * 0.45, through.p.y + dir.y * 0.45);
    Combat.explode(bp.x, bp.y, { r: g.he.r * 0.75, power: g.he.power * 0.8, dmg: g.he.dmg * 0.9, shrapnel: 16 });
    // only a shell that ends up inside the hull or turret sets the machine burning
    const M = through.it && through.it._m;
    if (M && insideMachine(bp, M)) M.burnT = Math.max(M.burnT, rand(6, 12));
  } else if (stopped && !bounced) {
    Combat.explode(end.x - dir.x * 0.1, end.y - dir.y * 0.1, { r: g.he.r * 0.8, power: g.he.power, dmg: g.he.dmg * 0.6 });
  }
}
function insideMachine(p, M) {
  let hit = false;
  G.world.queryAABB(new PL.AABB(v2(p.x - 0.02, p.y - 0.02), v2(p.x + 0.02, p.y + 0.02)), (fx) => {
    if (fx.isSensor() && M.bodies.has(fx.getBody()) && fx.testPoint(p)) { hit = true; return false; }
    return true;
  });
  return hit;
}
function fireCannon(c) {
  const g = c.p;
  if (c.dead || c.cool > 0) return false;
  const M = machineOf(c);
  if (!machineGunner(M)) { Sound.play('click', 0.6); return false; }
  const dir = c.body.getWorldVector(v2(1, 0));
  const m = c.wp(g.len, 0);
  cannonShell(M.bodies, m, dir, g);
  c.body.applyLinearImpulse(v2(-dir.x * g.recoil, -dir.y * g.recoil), m, true);
  const host = c.mount && !c.mount._dead ? c.mount.getBodyA() : null;
  if (host) host.applyLinearImpulse(v2(-dir.x * g.recoil * 1.5, -dir.y * g.recoil * 1.5), host.getWorldCenter(), true);
  addP({ type: 'flash', x: m.x + dir.x * 0.3, y: m.y + dir.y * 0.3, life: 0.1, size: 0.4 + g.cal / 100 });
  G.lights.push({ x: m.x, y: m.y, r: 7, col: '255,200,120', a: 0.9, life: 0.15, max: 0.15 });
  for (let i = 0; i < 26; i++) { const a = Math.atan2(dir.y, dir.x) + rand(-0.9, 0.9); const sp = rand(1, 7); smoke(m.x, m.y, 1, rand(0.15, 0.4), 'rgba(170,165,155,', rand(1.5, 3.2), Math.cos(a) * sp, Math.sin(a) * sp); }
  if (g.brake) for (const s of [1, -1]) smoke(m.x, m.y, 6, 0.25, 'rgba(170,165,155,', 2, -dir.y * s * 4, dir.x * s * 4);
  const gp = rayFirst(v2(m.x, m.y), v2(m.x, m.y - 4));
  if (gp && gp.body.getUserData().isGround) smoke(gp.p.x, 0.1, 10, 0.3, 'rgba(120,110,95,', 2.5, dir.x * 2, 0.6);
  G.shake = Math.max(G.shake, 0.3 + g.cal / 250);
  Sound.play('explosion', 0.9, 0.01);
  Sound.play('sniper', 1, 0.01);
  c.cool = g.reload;
  c.st.recoilT = G.time;
  defer(() => { if (!c.dead) Sound.play('pump', 0.8); }, g.reload * 0.9);
  return true;
}

/* ---------- damage helpers ---------- */
/* hit points for a part; when they run out it tears loose from whatever it is welded to */
function partHp(it, hp, o = {}) {
  const ud = it.body.getUserData();
  it.st.hp = it.st.maxHp = hp;
  const hurt = (dmg) => {
    it.st.hp -= dmg;
    if (it.st.hp <= 0 && !it.st.loose) { it.st.loose = true; (o.onZero || detachPart)(it); }
  };
  ud.onShot = (b, p, dmg) => hurt(dmg * (o.shot != null ? o.shot : 0.3));
  ud.onShell = (b, pen) => hurt(pen * (o.shell != null ? o.shell : 1.2));
  ud.onBlast = (b, k) => hurt(k * (o.blast != null ? o.blast : 300) * (o.armor ? 150 / (o.armor + 150) : 1));
  ud.onImpact = (b, dv) => { if (dv > 9) hurt((dv - 9) * (o.impact != null ? o.impact : 6)); };
}
function detachPart(it) {
  defer(() => {
    if (it.dead) return;
    unweld(it.body);
    for (const j of it.joints) killJoint(j);
    setGroup(it.body, 0);
    const c = it.body.getWorldCenter();
    it.body.applyAngularImpulse(rand(-1, 1) * it.body.getMass() * 0.3, true);
    sparks(c.x, c.y, 0, 1, 10, '#ffd27a', 5);
    smoke(c.x, c.y, 3, 0.15, 'rgba(90,90,90,', 1.5);
    Sound.play('metal', 0.8);
  });
}

/* ---------- global helper entity: tracks, wreck smoke, crew leaving ---------- */
const MachFx = {
  ent: null,
  ensure() {
    if (this.ent && !this.ent.dead && G.entities.includes(this.ent)) return this.ent;
    const e = this.ent = new Entity('machfx');
    e.z = 20.8; e.name = 'Machines';   // tracks run outside the hull and the crew
    e.update = (dt) => this.update(dt);
    e.draw = (ctx) => this.draw(ctx);
    return e;
  },
  machines() {
    const out = new Set();
    for (const e of G.entities) if (isComp(e) && (e.def.comp === 'wheel' || e.def.comp === 'engine')) out.add(machineOf(e));
    return out;
  },
  update(dt) {
    // dummies thrown out of a vehicle collide normally again once they are clear of its panels
    for (const d of G.dummies) {
      if (!d._crewOut || d.seat || d.dead) continue;
      if (G.time - d._crewOut > 4 || !this.overlapsShell(d)) { setCrewLayer(d, false); d._crewOut = 0; }
    }
    if (G.steps % 6) return;
    for (const M of this.machines()) {
      if (M.burnT > 0) {
        M.burnT -= dt * 6;
        const e = [...M.items][0];
        if (e && Math.random() < 0.9) { const c = e.body.getWorldCenter(); smoke(c.x + rand(-1, 1), c.y + 1, 1, 0.35, 'rgba(30,30,32,', 4, 0, 1.4); }
      }
    }
  },
  overlapsShell(d) {
    const c = d.parts.chest.body.getWorldCenter(), a = d.parts.abdomen.body.getWorldCenter();
    for (const p of [c, a]) {
      let hit = false;
      G.world.queryAABB(new PL.AABB(v2(p.x - 0.05, p.y - 0.05), v2(p.x + 0.05, p.y + 0.05)), (fx) => {
        if ((fx.getFilterCategoryBits() & CAT.SHELL) && fx.testPoint(p)) { hit = true; return false; }
        return true;
      });
      if (hit) return true;
    }
    return false;
  },
  /* a track runs round every track wheel of a machine (road wheels, sprocket and idler) */
  draw(ctx) {
    for (const M of this.machines()) {
      const tw = M.wheels.filter((w) => w.p.track && !w.dead);
      if (tw.length < 2) continue;
      const pts = [];
      for (const w of tw) { const p = w.body.getPosition(), r = (w.p.flat ? w.p.r * 0.86 : w.p.r) + 0.05; for (let i = 0; i < 16; i++) { const a = i * TAU / 16; pts.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }); } }
      const h = hull(pts);
      const col = tw[0].p.trackCol || '#262729';
      ctx.beginPath(); h.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = col; ctx.lineWidth = 0.11; ctx.stroke();
      const spin = -tw[0].body.getAngle() * tw[0].p.r;
      ctx.strokeStyle = '#3d3f42'; ctx.lineWidth = 0.11; ctx.setLineDash([0.05, 0.07]); ctx.lineDashOffset = spin; ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 0.012; ctx.stroke();
      ctx.lineJoin = 'miter';
    }
  },
};
/* convex hull of points (monotone chain) */
function hull(pts) {
  pts.sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop();
  return lo.concat(up);
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => clamp(Math.round(v * (1 + k)), 0, 255);
  return '#' + ((1 << 24) | (ch(n >> 16) << 16) | (ch((n >> 8) & 255) << 8) | ch(n & 255)).toString(16).slice(1);
}
const flatPts = (pts) => pts.flatMap((q) => q);
