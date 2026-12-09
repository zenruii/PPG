'use strict';
/* ============================================================
   Dummy behaviours
   - idle:    stands around (the old behaviour)
   - wander:  strolls to random spots, pauses, turns at walls and drops
   - flee:    runs from explosions, gunfire, fire and armed fighters
   - follow:  walks after the cursor
   - fight:   picks up the nearest weapon and goes for the nearest dummy;
              guns are aimed and fired, melee weapons swung, fists thrown
   Walking itself lives in Dummy.balance (walkV); this file decides
   where to go and works the arms.
   ============================================================ */
const BEHAVIOURS = [
  ['idle', 'Idle'], ['wander', 'Wander'], ['flee', 'Flee danger'], ['follow', 'Follow cursor'], ['fight', 'Fight'],
];
const BEH_NAME = Object.fromEntries(BEHAVIOURS);

/* ---- danger the flee behaviour runs from ---- */
G.threats = [];
function addThreat(x, y, r, life = 5) {
  G.threats.push({ x, y, r, t: G.time, life });
  if (G.threats.length > 60) G.threats.shift();
}
{
  const ex = Combat.explode;
  Combat.explode = function (x, y, o = {}) { addThreat(x, y, (o.r || 3) + 6, 7); return ex.apply(this, arguments); };
  const ig = Combat.ignite;
  Combat.ignite = function (b) { if (b && !b._dead) { const p = b.getPosition(); addThreat(p.x, p.y, 4, 4); } return ig.apply(this, arguments); };
  const fg = fireGun;
  fireGun = function (it) { if (it && it.body && !it.body._dead) { const p = it.body.getPosition(); addThreat(p.x, p.y, 14, 3); } return fg.apply(this, arguments); };
}

/* ---- weapons a dummy can pick up ---- */
function weaponKind(e) {
  if (!e || e.dead || e.kind !== 'item' || !e.def || !e.body || e.body._dead) return null;
  const d = e.def;
  if (d.static || d.spawn || d.comp || d.part || d.inject || d.med || isAnchored(e)) return null;
  if (e.body.getMass() > 20) return null;
  if (d.gun) return 'gun';
  if (d.cat === 'melee') return 'melee';
  return null;
}
function weaponLen(e) { const bb = e.def.bb || fixBounds(e.def.fix || []); return bb[2] - gripX(e); }
/* where the hand closes on it: guns are modelled with the grip at the origin, melee weapons near the back end */
function gripX(e) {
  if (e.def.gun) return 0;
  const bb = e.def.bb || fixBounds(e.def.fix || []);
  return bb[0] + Math.min(0.09, (bb[2] - bb[0]) * 0.14);
}

Object.assign(Dummy.prototype, {
  get mode() { return this._mode || 'idle'; },
  set mode(m) { this._mode = m; this.bh = null; this.walkV = 0; if (m !== 'fight' && this.held && !this.keepHeld) this.drop(); },

  /* mirror the whole ragdoll in place so it faces the other way */
  turn() {
    const P = this.partList, cx = this.parts.abdomen.body.getPosition().x;
    if (P.some((p) => p.detached || p.body._dead)) return false;
    // only free bodies can be mirrored: anything welded, pinned, roped or impaled stays put
    const held = this.held;
    for (const p of P) for (let je = p.body.getJointList(); je; je = je.next) {
      const o = je.other.getUserData();
      if (o && o.ent === this) continue;
      if (held && je.joint === held.j) continue;
      return false;
    }
    const heldIt = held ? held.it : null;
    if (held) this.drop(true);
    const old = this.joints.slice();
    this.joints = [];
    for (const p of P) {
      const b = p.body, q = b.getPosition(), v = b.getLinearVelocity();
      b.setTransform(v2(2 * cx - q.x, q.y), -b.getAngle());
      b.setLinearVelocity(v2(-v.x, v.y)); b.setAngularVelocity(-b.getAngularVelocity());
      // everything painted on the part flips with it
      for (const w of p.wounds) { w.lx = -w.lx; w.nx = -w.nx; w.ang = -w.ang; w._pts = null; w._rim = null; if (w.trails) for (const t of w.trails) t.ang = Math.PI - t.ang; }
      for (const k of ['bruises', 'burns', 'soot']) if (p[k]) for (const m of p[k]) { m.lx = -m.lx; if (m.ang != null) m.ang = -m.ang; }
      if (p.fracture) p.fracture.side = -p.fracture.side;
      if (p.armor && p.armor.marks) for (const m of p.armor.marks) m.x = -m.x;
      for (const s of b.getUserData().stains) s.x = -s.x;
      if (p.med) for (const m of p.med) if (m.x != null) m.x = -m.x;
      p.path = null;
    }
    for (const p of P) {
      const j = p.joint;
      if (!j) continue;
      const la = j.getLocalAnchorA(), lb = j.getLocalAnchorB();
      const lo = j.getLowerLimit(), hi = j.getUpperLimit(), base = j._base;
      const nj = G.world.createJoint(new PL.RevoluteJoint({ enableLimit: true, lowerAngle: -hi, upperAngle: -lo, enableMotor: true, maxMotorTorque: 5, motorSpeed: 0,
        localAnchorA: v2(-la.x, la.y), localAnchorB: v2(-lb.x, lb.y), referenceAngle: -j.getReferenceAngle() }, p.parent.body, p.body));
      nj._base = base ? [-base[1], -base[0]] : [-hi, -lo];
      p.joint = nj;
      this.joints.push(nj);
    }
    for (const j of old) killJoint(j);
    this.f = -this.f;
    this.step = null;
    this.turnCool = 0.6;
    if (heldIt && !heldIt.dead) this.grab(heldIt);
    return true;
  },

  hand() { const la = this.parts.larmF; return la.detached || la.body._dead ? null : la.body.getWorldPoint(v2(0, -la.d.hh + 0.03)); },

  grab(it) {
    if (this.held) this.drop();
    const la = this.parts.larmF;
    if (la.detached || la.body._dead || !weaponKind(it) || it.heldBy) return false;
    if (Input.drag && Input.drag.ent === it) Input.endDrag();
    const want = this.f > 0 ? 1 : -1;
    if (it.sy !== want) it = flipItem(it);
    const hand = this.hand(), a = la.body.getAngle() - Math.PI / 2, g = gripX(it);
    it.body.setTransform(v2(hand.x - Math.cos(a) * g, hand.y - Math.sin(a) * g), a);
    it.body.setLinearVelocity(la.body.getLinearVelocity()); it.body.setAngularVelocity(0); it.body.setAwake(true);
    const groups = [];
    for (let fx = it.body.getFixtureList(); fx; fx = fx.getNext()) { groups.push([fx, fx.getFilterGroupIndex()]); fx.setFilterGroupIndex(this.group); }
    const j = G.world.createJoint(new PL.WeldJoint({ frequencyHz: 0, dampingRatio: 0 }, la.body, it.body, hand));
    this.held = { it, j, groups, kind: weaponKind(it) };
    it.heldBy = this;
    Sound.play('click', 0.4);
    return true;
  },
  drop(quiet) {
    const h = this.held;
    if (!h) return;
    this.held = null;
    killJoint(h.j);
    if (!h.it.dead) { for (const [fx, g] of h.groups) fx.setFilterGroupIndex(g); h.it.heldBy = null; if (h.it.def.release) h.it.releaseActivate(); }
    if (!quiet) this.bh && (this.bh.regrab = 1.5);
  },

  /* point the front arm (and whatever it holds) at a world point */
  aimArm(T, k, gain = 14) {
    const P = this.parts, ch = P.chest.body;
    const sh = P.uarmF.body.getWorldPoint(v2(0, P.uarmF.d.hh));
    const th = Math.atan2(T.x - sh.x, -(T.y - sh.y));
    this.drive(P.uarmF, angNorm(th - ch.getAngle()), 320 * k, gain);
    this.drive(P.larmF, 0, 200 * k, gain);
    if (this.held && this.held.kind === 'gun') {
      this.drive(P.uarmB, angNorm(th - 0.2 * this.f - ch.getAngle()), 140 * k, 10);
      this.drive(P.larmB, this.f * 0.55, 70 * k, 10);
    }
    return th;
  },
  swingArm(T, k, ph) {
    // raise the arm behind the head, then bring it down hard at the target
    const P = this.parts, ch = P.chest.body, f = this.f;
    const sh = P.uarmF.body.getWorldPoint(v2(0, P.uarmF.d.hh));
    const th = Math.atan2(T.x - sh.x, -(T.y - sh.y));
    const up = ph < 0.55;
    const tgt = up ? f * 2.7 : th - f * 0.25;
    this.drive(P.uarmF, angNorm(tgt - ch.getAngle()), (up ? 220 : 950) * k, up ? 8 : 16);
    this.drive(P.larmF, up ? f * 0.9 : 0, (up ? 90 : 420) * k, 14);
  },
  guard(k) {
    const P = this.parts, f = this.f, ch = P.chest.body;
    this.drive(P.uarmF, angNorm(f * 0.75), 120 * k, 10); this.drive(P.larmF, f * 2.0, 80 * k, 10);
    this.drive(P.uarmB, angNorm(f * 0.95), 120 * k, 10); this.drive(P.larmB, f * 2.2, 80 * k, 10);
  },
  coverHead(k) {
    const P = this.parts, f = this.f, ch = P.chest.body;
    for (const sd of ['F', 'B']) { this.drive(P['uarm' + sd], angNorm(f * 2.5), 140 * k, 10); this.drive(P['larm' + sd], f * 2.0, 90 * k, 10); }
  },

  /* walk toward x; returns 'here', 'going', 'turning' or 'blocked' */
  goTo(tx, speed, tol = 0.45) {
    const B = this.bh, ab = this.parts.abdomen.body, x = ab.getPosition().x;
    const dx = tx - x;
    if (Math.abs(dx) < tol) { this.walkV = 0; return 'here'; }
    const dir = Math.sign(dx);
    if (dir !== this.f) {
      this.walkV = 0;
      if (!(this.turnCool > 0) && !this.step && Math.abs(ab.getLinearVelocity().x) < 0.7) this.turn();
      return 'turning';
    }
    const gy = groundY(x), hw = BOX.w / 2;
    if (x + dir * 1.0 > hw - 0.5 || x + dir * 1.0 < -hw + 0.5) { this.walkV = 0; return 'blocked'; }
    if (groundY(x + dir * 0.9) < gy - 1.1 || groundY(x + dir * 0.6) > gy + 0.5) { this.walkV = 0; return 'blocked'; }
    // something in the way: no progress for a while
    if (B.px == null || Math.abs(x - B.px) > 0.3) { B.px = x; B.pt = G.time; }
    else if (G.time - B.pt > 1.8) { B.px = null; this.walkV = 0; return 'blocked'; }
    this.walkV = dir * speed;
    return 'going';
  },

  /* nothing solid between the muzzle and the target (other dummies count as fair game) */
  lineOfFire(m, T) {
    const q = T.parts.chest.body.getPosition();
    let ok = true;
    G.world.rayCast(m, q, (fx, pt, n, fr) => {
      if (fx.isSensor()) return -1;
      const ud = fx.getBody().getUserData();
      if (ud && (ud.ent === this || (this.held && ud.ent === this.held.it))) return -1;
      if (ud && ud.part) { ok = true; return fr; }
      if (fx.getBody().isStatic() || fx.getBody().getMass() > 30) { ok = false; return fr; }
      return -1;
    });
    return ok;
  },
  nearestThreat() {
    const c = this.parts.chest.body.getPosition();
    let best = null, bd = 1e9;
    for (const t of G.threats) {
      if (G.time - t.t > t.life) continue;
      const d = Math.hypot(t.x - c.x, t.y - c.y);
      if (d < t.r && d < bd) { bd = d; best = t; }
    }
    for (const o of G.dummies) {
      if (o === this || !o.alive || !o.held || o.mode !== 'fight' || o.cons < 0.5) continue;
      const q = o.parts.chest.body.getPosition(), d = Math.hypot(q.x - c.x, q.y - c.y);
      if (d < 12 && d < bd) { bd = d; best = { x: q.x, y: q.y }; }
    }
    return best;
  },
  pickTarget() {
    const c = this.parts.chest.body.getPosition();
    let best = null, bd = 1e9;
    for (const o of G.dummies) {
      if (o === this || o.dead || !o.alive || o.parts.chest.body._dead) continue;
      const q = o.parts.chest.body.getPosition();
      const d = Math.hypot(q.x - c.x, q.y - c.y) + (o.cons < 0.35 ? 12 : 0) + (o.state !== 'stand' ? 3 : 0);
      if (d < bd && d < 40) { bd = d; best = o; }
    }
    return best;
  },
  nearestWeapon() {
    const c = this.parts.abdomen.body.getPosition();
    let best = null, bd = 16;
    for (const e of G.entities) {
      if (e.kind !== 'item' || e.heldBy || !weaponKind(e) || (this.bh && this.bh.skip && this.bh.skip.has(e))) continue;
      const q = e.body.getPosition();
      if (q.y > c.y + 1.2 || q.y < groundY(q.x) - 0.2) continue;   // has to be in reach from the floor
      const d = Math.abs(q.x - c.x) + Math.abs(q.y - c.y) * 0.5 + (weaponKind(e) === 'gun' ? 0 : 2);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  },

  behave(dt) {
    this.walkV = 0;
    if (this.turnCool > 0) this.turnCool -= dt;
    const h = this.held;
    if (h) {
      const lost = h.it.dead || h.j._dead || this.parts.larmF.detached;
      if (lost) { this.held = null; if (!h.it.dead) { for (const [fx, g] of h.groups) fx.setFilterGroupIndex(g); h.it.heldBy = null; } }
      else if (!this.alive || this.cons < 0.35 || this.tased > 0 || this.parts.larmF.broken || this.parts.uarmF.broken) this.drop();
    }
    const mode = this.mode;
    if (mode === 'idle' && !this.held) return;
    if (!this.alive || this.cons < 0.6 || this.seat || this.frozen > 0 || this.tased > 0 || this.state !== 'stand' || this.isGrabbed()) return;
    const B = this.bh || (this.bh = { wait: rand(0.3, 1.5), t: 0 });
    B.t += dt;
    if (B.regrab > 0) B.regrab -= dt;
    const k = this.strength(), ab = this.parts.abdomen.body.getPosition(), c = this.parts.chest.body.getPosition();

    if (mode === 'wander') {
      if (B.tx == null) {
        if ((B.wait -= dt) > 0) return;
        const dir = Math.random() < 0.5 ? -1 : 1;
        B.tx = clamp(ab.x + dir * rand(3, 11), -BOX.w / 2 + 1.5, BOX.w / 2 - 1.5);
      }
      const r = this.goTo(B.tx, 1.0);
      if (r === 'here') { B.tx = null; B.wait = rand(1.2, 4.5); }
      else if (r === 'blocked') { B.tx = clamp(ab.x - Math.sign(B.tx - ab.x) * rand(3, 8), -BOX.w / 2 + 1.5, BOX.w / 2 - 1.5); }
    } else if (mode === 'follow') {
      if (!Input.over) return;
      const tx = Input.wx;
      if (Math.abs(tx - ab.x) > 1.2) this.goTo(tx, Math.abs(tx - ab.x) > 6 ? 1.6 : 1.0);
    } else if (mode === 'flee') {
      const t = this.nearestThreat();
      if (!t) { B.cower = 0; return; }
      const away = Math.sign(ab.x - t.x) || -this.f;
      const r = this.goTo(clamp(ab.x + away * 8, -BOX.w / 2 + 1, BOX.w / 2 - 1), 1.7);
      if (r === 'blocked' || r === 'here') { this.walkV = 0; this.coverHead(k); }
    } else if (mode === 'fight') {
      const T = B.target && B.target.alive && !B.target.dead && B.target.cons > 0.2 ? B.target : (B.target = this.pickTarget());
      if (!this.held && !(B.regrab > 0)) {
        // arm yourself first if there is something lying close by
        const w = this.nearestWeapon();
        if (w) {
          const q = w.body.getPosition(), hd = this.hand();
          if (hd && Math.hypot(q.x - hd.x, q.y - hd.y) < 0.9) { this.grab(w); return; }
          if (Math.abs(q.x - ab.x) < 0.5) { this.grab(w); return; }
          const r = this.goTo(q.x, 1.3);
          if (r !== 'blocked') return;
          (B.skip || (B.skip = new Set())).add(w);   // can't get to that one: forget it
          B.regrab = 1;
        }
      }
      if (!T) return;
      const tc = T.parts.chest.body.getPosition(), dx = tc.x - ab.x;
      if (Math.sign(dx) !== this.f && Math.abs(dx) > 0.3) { this.goTo(tc.x, 1); return; }
      const hk = this.held && this.held.kind;
      if (hk === 'gun') {
        const it = this.held.it;
        if (Math.abs(dx) > 16) this.goTo(tc.x - Math.sign(dx) * 10, 1.4);
        const aimP = v2(tc.x, tc.y - 0.05 + Math.abs(dx) * 0.004);
        this.aimArm(aimP, k);
        const fw = it.fwd(), m = it.body.getPosition();
        const want = Math.atan2(aimP.y - m.y, aimP.x - m.x), err = Math.abs(angNorm(Math.atan2(fw.y, fw.x) - want));
        const auto = !!it.def.hold;
        if (err < 0.12 && this.lineOfFire(m, T)) {
          if (auto) {
            if (B.burstEnd > G.time) { if (!B.firing) { it.activate(); B.firing = true; } else it.holdActivate(dt); }
            else if (B.firing) { it.releaseActivate(); B.firing = false; B.next = G.time + rand(0.4, 1.1); }
            else if (G.time > (B.next || 0)) B.burstEnd = G.time + rand(0.25, 0.7);
          } else if (G.time > (B.next || 0)) { it.activate(); B.next = G.time + rand(0.35, 0.85); }
        } else if (B.firing) { it.releaseActivate(); B.firing = false; }
      } else {
        const it = hk ? this.held.it : null;
        const reach = hk ? 0.45 + weaponLen(it) * 0.7 : 0.95;
        const head = T.parts.head.body.getPosition();
        if (Math.abs(dx) > reach) {
          this.goTo(tc.x - Math.sign(dx) * (reach - 0.3), hk ? 1.5 : 1.3, 0.12);
          if (hk) this.swingArm(v2(tc.x, tc.y + 0.2), k * 0.7, 0.2); else this.guard(k);
          B.sw = 0;
        } else {
          B.sw = (B.sw || 0) + dt / (hk ? 0.8 : 0.6);
          if (B.sw >= 1) { B.sw -= 1; B.hit = false; }
          if (hk) this.swingArm(v2(tc.x, tc.y + 0.2), k, B.sw);
          else if (B.sw < 0.55) this.guard(k);
          else {
            // a jab at the head; landing it is checked directly so fists actually hurt
            this.aimArm(v2(head.x, head.y - 0.05), k * 1.8, 18);
            const fist = this.hand();
            if (fist && !B.hit) {
              for (const q of [T.parts.head, T.parts.chest, T.parts.abdomen]) {
                if (q.detached || q.body._dead) continue;
                const c2 = q.body.getPosition();
                if (Math.hypot(c2.x - fist.x, c2.y - fist.y) > (q.n === 'head' ? 0.2 : 0.24)) continue;
                B.hit = true;
                T.impact(q, rand(6.5, 10.5) * clamp(k, 0.4, 1.2), 6, 0, this.parts.larmF.body, fist);
                q.body.applyLinearImpulse(v2(this.f * 12, 3), c2, true);
                if (T.state === 'stand') T.stagger = Math.max(T.stagger || 0, 0.3);
                Sound.play('punch', 0.8, 0.03, fist.x);
                break;
              }
            }
          }
        }
      }
    }
  },
});

{
  const up = Dummy.prototype.update;
  Dummy.prototype.update = function (dt) { up.call(this, dt); this.behave(dt); };
  const rm = Dummy.prototype.onRemove;
  Dummy.prototype.onRemove = function () { if (this.held) this.drop(true); rm.call(this); };
}
/* set every dummy's behaviour at once */
function setAllBehaviour(m) { for (const d of G.dummies) d.mode = m; }
