'use strict';
/* ============================================================
   Sentry turrets
   - Sentry Gun: squat single-barrel tripod gun, slow deliberate fire
   - Heavy Sentry: twin rotary guns at SMG rate plus a 4-tube rocket pod
   Both sweep with a red tracking laser, turn slowly and need a short
   lock-on before firing, so fast movers are hard for them to hit.
   ============================================================ */

/* small rocket for the heavy sentry's pod */
defItem({
  id: 'minirocket', name: 'Mini Rocket', hidden: true, mat: 'metal', mass: 0.8, bullet: true, cat: 'explosives', noSheen: true,
  fix: [{ box: [0.13, 0.03, 0, 0] }, { poly: [[0.13, 0.03], [0.21, 0], [0.13, -0.03]] }],
  init(it) {
    it.st.t = 0;
    it.body.setGravityScale(0.25);
    it.body.getUserData().onTouch = () => {
      if (G.time - it.born < 0.05 || it.st.boom) return;
      it.st.boom = true;
      defer(() => { if (it.dead) return; const p = it.body.getPosition(); it.remove(); Combat.explode(p.x, p.y, { r: 2.4, power: 55, dmg: 75, shrapnel: 6 }); });
    };
  },
  update(it, dt) {
    it.st.t += dt;
    const b = it.body, f = b.getWorldVector(v2(1, 0));
    if (it.st.t < 0.9) b.applyForceToCenter(v2(f.x * 160, f.y * 160), true);
    const v = b.getLinearVelocity();
    if (v.length() > 3) b.setAngularVelocity(angNorm(Math.atan2(v.y, v.x) - b.getAngle()) * 14);
    const tail = b.getWorldPoint(v2(-0.15, 0));
    if (it.st.t < 0.9) { addP({ type: 'fire', x: tail.x, y: tail.y, vx: -f.x * 2, vy: -f.y * 2, life: rand(0.06, 0.12), size: rand(0.05, 0.08) }); addLight(tail.x, tail.y, 0.7, '255,170,80', 0.3); }
    if (Math.random() < 0.7) smoke(tail.x, tail.y, 1, 0.08, 'rgba(165,165,170,', 1.5, -f.x * 0.4, -f.y * 0.4);
    if (it.st.t > 5 && !it.st.boom) { it.st.boom = true; const p = b.getPosition(); it.remove(); Combat.explode(p.x, p.y, { r: 2.4, power: 55, dmg: 75 }); }
  },
  draw(ctx) {
    fillRR(ctx, -0.13, -0.03, 0.26, 0.06, 0.015, '#6b7078', C.rim);
    fillPoly(ctx, [0.13, 0.03, 0.215, 0, 0.13, -0.03], '#c23b3b');
    fillPoly(ctx, [-0.13, 0.03, -0.17, 0.06, -0.09, 0.03], '#3a3e44'); fillPoly(ctx, [-0.13, -0.03, -0.17, -0.06, -0.09, -0.03], '#3a3e44');
  },
});

const SENTRY_KINDS = {
  light: {
    name: 'Sentry Gun', pivotY: 0.5, baseMass: 70, headMass: 25,
    rate: 0.25, dmg: 15, pen: 26, spread: 0.012, knock: 4, sound: 'pistol', vol: 0.7,
    turn: 1.5, lock: 0.4, range: 22, spin: false,
    muzzles: [[0.37, 0.0]], eye: [0.08, 0.05],
  },
  heavy: {
    name: 'Heavy Sentry', pivotY: 0.71, baseMass: 160, headMass: 70,
    rate: 0.065, dmg: 13, pen: 28, spread: 0.03, knock: 3.5, sound: 'smg', vol: 0.6,
    turn: 1.0, lock: 0.6, range: 26, spin: true,
    muzzles: [[0.64, 0.115], [0.64, -0.115]], eye: [0.17, 0.0],
    pod: { at: [0.16, 0.38], n: 4, gap: 0.2, cooldown: 3.2, reload: 4.5 },
  },
};

class Sentry extends Entity {
  constructor(kind, x, y, flip) {
    super('turret');
    const K = this.K = SENTRY_KINDS[kind];
    this.kindKey = kind;
    this.name = K.name; this.z = 28; this.sy = flip ? -1 : 1; this.active = true;
    this.cool = 0; this.scan = rand(0, 6); this.lockT = 0; this.target = null; this.retarget = 0;
    this.spin = 0; this.rot = 0; this.gunSide = 0;
    this.pod = K.pod ? { loaded: K.pod.n, cool: 1.5, reloadT: 0, firing: 0, next: 0 } : null;
    y = Math.max(y, 0);
    const heavy = kind === 'heavy';
    const legs = heavy ? [[-0.52, 0], [0.5, 0], [0.13, 0.5], [-0.13, 0.5]] : [[-0.35, 0], [0.37, 0], [0.09, 0.34], [-0.09, 0.34]];
    this.base = makeBody(this, { x, y, mat: 'metal', cat: CAT.ITEM, ad: 0.5, ud: { fill: '#3d424a' } },
      [{ shape: Sh.poly(legs), density: 200, friction: 1.1 }, { shape: heavy ? Sh.box(0.055, 0.1, 0, 0.6) : Sh.box(0.035, 0.08, 0, 0.42), density: 80 }]);
    setMass(this.base, K.baseMass);
    const a0 = flip ? Math.PI : 0, sy = this.sy;
    const hf = heavy
      ? [{ shape: Sh.box(0.25, 0.17, 0, 0, 0, sy) }, { shape: Sh.box(0.24, 0.05, 0.38, 0.115, 0, sy) }, { shape: Sh.box(0.24, 0.05, 0.38, -0.115, 0, sy) }, { shape: Sh.box(0.17, 0.1, -0.03, 0.38, 0, sy) }]
      : [{ shape: Sh.box(0.14, 0.1, -0.08, 0.02, 0, sy) }, { shape: Sh.box(0.1, 0.085, 0.1, 0, 0, sy) }, { shape: Sh.box(0.08, 0.045, 0.27, 0, 0, sy) }];
    this.head = makeBody(this, { x, y: y + K.pivotY, angle: a0, mat: 'metal', cat: CAT.ITEM, sy, ad: 3 }, hf.map((h) => ({ ...h, density: 60 })));
    setMass(this.head, K.headMass);
    this.joint = G.world.createJoint(new PL.RevoluteJoint({ enableLimit: true, lowerAngle: -1.0, upperAngle: 1.0, enableMotor: true, maxMotorTorque: heavy ? 900 : 300, motorSpeed: 0 }, this.base, this.head, v2(x, y + K.pivotY)));
    this.joints.push(this.joint);
    this.a0 = a0;
  }
  get activatable() { return true; }
  activate() { this.active = !this.active; this.lockT = 0; Sound.play('turret', 0.8); }
  hp(lx, ly) { return this.head.getWorldPoint(v2(lx, ly * this.sy)); }

  findTarget() {
    const hb = this.head, m = this.hp(this.K.eye[0], this.K.eye[1]);
    const baseA = this.base.getAngle() + this.a0;
    let best = null, bd = this.K.range;
    for (const d of G.dummies) {
      if (!d.alive) continue;
      for (const pn of ['chest', 'abdomen', 'head']) {
        const p = d.parts[pn];
        if (p.body._dead) continue;
        const tp = p.body.getPosition();
        const dist = Math.hypot(tp.x - m.x, tp.y - m.y);
        if (dist > bd) continue;
        const ang = Math.atan2(tp.y - m.y, tp.x - m.x);
        if (Math.abs(angNorm(ang - baseA)) > 0.95) continue;
        const h = rayFirst(m, tp, (fx) => fx.getBody() !== hb && fx.getBody() !== this.base);
        if (h && entOf(h.body) === d) { best = { d, part: pn }; bd = dist; break; }
      }
    }
    return best;
  }

  update(dt) {
    const K = this.K;
    if (this.cool > 0) this.cool -= dt;
    if (this.head._dead || this.base._dead || this.joint._dead) return;
    if (!this.active) { this.joint.setMotorSpeed(0); this.target = null; this.lockT = 0; this.spin = Math.max(0, this.spin - dt); return; }
    // re-evaluate targets a few times a second; keep the current one while it stays visible
    this.retarget -= dt;
    if (this.retarget <= 0) {
      this.retarget = 0.25;
      const t = this.findTarget();
      if (t && (!this.target || this.target.d !== t.d)) { this.lockT = 0; Sound.play('turret', 0.7); defer(() => Sound.play('turret', 0.6), 0.12); }
      this.target = t;
    }
    if (this.target && (!this.target.d.alive || this.target.d.dead)) this.target = null;
    const hb = this.head;
    let want, err;
    const baseA = this.base.getAngle() + this.a0;
    this.tSpeed = 0;
    if (this.target) {
      const tb = this.target.d.parts[this.target.part].body;
      this.tSpeed = tb.getLinearVelocity().length();
      const tp = tb.getPosition();
      const m = this.hp(0, 0);
      want = Math.atan2(tp.y - m.y, tp.x - m.x);
    } else {
      this.scan += dt;
      want = baseA + Math.sin(this.scan * 0.7) * 0.6;
    }
    err = angNorm(want - hb.getAngle());
    // slow traverse: the motor speed is capped, so fast movers outrun the barrel
    this.joint.setMotorSpeed(clamp(err * 6, -K.turn, K.turn));
    // the tracking computer struggles with fast movers: lock builds slower, and drains if they are very quick
    const sp = this.tSpeed;
    if (this.target && Math.abs(err) < 0.07) this.lockT = sp > 7 ? Math.max(0, this.lockT - dt * 0.5) : this.lockT + dt / (1 + 0.5 * sp * sp / 4);
    else this.lockT = Math.max(0, this.lockT - dt * 2.5);
    const locked = this.target && this.lockT >= K.lock;
    if (K.spin) {
      this.spin = clamp(this.spin + (this.target ? dt / 0.5 : -dt / 1.2), 0, 1);
      this.rot += this.spin * dt * 40;
      if (this.spin > 0.05) { if (!this.hum) this.hum = Sound.hum(55, 0.03); if (this.hum) this.hum.set(55 + this.spin * 120, 0.035 * this.spin); }
      else if (this.hum) { this.hum.stop(); this.hum = null; }
    }
    if (locked && this.cool <= 0 && (!K.spin || this.spin >= 1)) this.fireGun();
    if (this.pod) this.updatePod(dt, locked, err);
  }

  fireGun() {
    const K = this.K, hb = this.head;
    const mz = K.muzzles[this.gunSide % K.muzzles.length];
    this.gunSide++;
    const m = this.hp(mz[0], mz[1]);
    const f = hb.getWorldVector(v2(1, 0));
    const a = Math.atan2(f.y, f.x) + rand(-1, 1) * (K.spread + Math.min(0.08, (this.tSpeed || 0) * 0.008));
    Combat.fireBullet({ x: m.x, y: m.y, dx: Math.cos(a), dy: Math.sin(a), dmg: K.dmg, pen: K.pen, src: hb, ignoreEnt: this, knock: K.knock, caliber: 0.9 });
    hb.applyAngularImpulse(0.03 * this.sy * (K.spin ? 1 : 2), true);
    addP({ type: 'flash', x: m.x + f.x * 0.05, y: m.y + f.y * 0.05, life: 0.04, size: K.spin ? 0.2 : 0.24 });
    G.lights.push({ x: m.x, y: m.y, r: 1.5, col: '255,200,120', a: 0.5, life: 0.05, max: 0.05 });
    const e = this.hp(-0.05, 0.08);
    addP({ type: 'shell', x: e.x, y: e.y, vx: rand(-1, 1) - f.x, vy: rand(1.5, 2.5), life: 4, size: 0.014, rot: 0, w: 25, color: C.brass });
    Sound.gun(K.snd || (K.snd = Sound.prof(K.spin ? { E: 1700, v: 900, len: 0.64, auto: true } : { E: 900, v: 420, len: 0.37 })), K.vol, m.x, 'sentry' + (this._sid || (this._sid = Math.random())));
    this.cool = K.rate;
    this.flashT = G.time;
  }

  updatePod(dt, locked, err) {
    const P = this.pod, K = this.K.pod;
    if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0) { P.loaded = K.n; Sound.play('pump', 0.6); } return; }
    if (P.cool > 0) P.cool -= dt;
    if (P.firing > 0) {
      P.next -= dt;
      if (P.next <= 0) { this.fireRocket(); P.firing--; P.loaded--; P.next = K.gap; if (P.firing <= 0 || P.loaded <= 0) { P.firing = 0; P.cool = K.cooldown; if (P.loaded <= 0) P.reloadT = K.reload; } }
      return;
    }
    if (locked && P.cool <= 0 && P.loaded > 0 && Math.abs(err) < 0.1) { P.firing = Math.min(P.loaded, K.n); P.next = 0; }
  }

  fireRocket() {
    const K = this.K.pod, hb = this.head;
    const slot = K.n - this.pod.loaded;
    const p = this.hp(K.at[0], K.at[1] + (slot % 2 ? -0.03 : 0.03));
    const f = hb.getWorldVector(v2(1, 0));
    const a = Math.atan2(f.y, f.x) + rand(-0.03, 0.03);
    const r = new Item(ITEM.minirocket, p.x + f.x * 0.1, p.y + f.y * 0.1, false, a);
    r.body.setLinearVelocity(v2(Math.cos(a) * 20, Math.sin(a) * 20));
    G.noCollide.set(pairKey(r.body, hb), G.time + 0.4);
    G.noCollide.set(pairKey(r.body, this.base), G.time + 0.4);
    const back = this.hp(-0.15, K.at[1]);
    smoke(back.x, back.y, 5, 0.15, 'rgba(170,170,175,', 1.6, -f.x * 3, -f.y * 3);
    Sound.play('rocket', 0.6, 0.01);
  }

  onRemove() { if (this.hum) { this.hum.stop(); this.hum = null; } }

  draw(ctx) {
    const b = this.base, h = this.head;
    if (b._dead || h._dead) { for (const bb of this.bodies) if (!bb._dead) drawBodyGeneric(ctx, bb); return; }
    const heavy = this.kindKey === 'heavy';
    withBody(ctx, b, 1, () => drawSentryBase(ctx, heavy));
    withBody(ctx, h, this.sy, () => drawSentryHead(ctx, heavy, { rot: this.rot, pod: this.pod, flash: G.time - (this.flashT || -9) < 0.04, locked: this.target && this.lockT >= this.K.lock, active: this.active, spin: this.spin }));
    if (!this.active) return;
    // red tracking beam
    const e = this.hp(this.K.eye[0], this.K.eye[1]);
    const f = h.getWorldVector(v2(1, 0));
    const far = v2(e.x + f.x * 30, e.y + f.y * 30);
    const hit = rayFirst(e, far, (fx) => fx.getBody() !== h && fx.getBody() !== b);
    const end = hit ? hit.p : far;
    const locked = this.target && this.lockT >= this.K.lock;
    const tracking = !!this.target;
    ctx.strokeStyle = locked ? 'rgba(255,40,30,0.75)' : tracking ? 'rgba(255,50,40,0.45)' : 'rgba(255,50,40,0.22)';
    ctx.lineWidth = locked ? 0.014 : 0.009;
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(end.x, end.y); ctx.stroke();
    if (hit) { addLight(end.x, end.y, locked ? 0.25 : 0.16, '255,40,30', locked ? 0.9 : 0.6); fillCircle(ctx, end.x, end.y, 0.015, 'rgba(255,90,80,0.9)'); }
    addLight(e.x, e.y, 0.3, '255,40,30', tracking ? 0.8 : 0.45);
  }
}

/* ---------- sentry artwork (shared by the world and the catalog) ---------- */
const SC = { dark: '#2b2f35', mid: '#3d434b', leg: '#4a5049', legD: '#363b35', drum: '#5d6f80', drumD: '#4a5a69', drumL: '#7a8da0', hz: '#f2c230', cable: '#d9772a', pod: '#5a6b46' };
function knuckle(ctx, x, y, r = 0.03) { fillCircle(ctx, x, y, r, SC.dark, C.rim, 0.006); fillCircle(ctx, x, y, r * 0.45, '#8a9099'); }
function legSeg(ctx, x1, y1, x2, y2, w, col) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w / 2, ny = dx / L * w / 2;
  fillPoly(ctx, [x1 + nx, y1 + ny, x2 + nx * 0.8, y2 + ny * 0.8, x2 - nx * 0.8, y2 - ny * 0.8, x1 - nx, y1 - ny], col, C.rim, 0.006);
}
function padFoot(ctx, x, y, w = 0.07) {
  fillRR(ctx, x - w, y, w * 2, 0.03, 0.012, SC.dark, C.rim, 0.006);
  fillPoly(ctx, [x - w * 0.5, y + 0.03, x + w * 0.5, y + 0.03, x + w * 0.3, y + 0.07, x - w * 0.3, y + 0.07], SC.mid);
}
function drawSentryBase(ctx, heavy) {
  const s = heavy ? 1.45 : 1;
  ctx.save(); ctx.scale(s, s);
  // back leg with a mid knuckle and pad foot
  legSeg(ctx, -0.04, 0.28, -0.2, 0.15, 0.06, SC.legD); legSeg(ctx, -0.2, 0.15, -0.3, 0.035, 0.05, SC.legD);
  knuckle(ctx, -0.2, 0.15, 0.025); padFoot(ctx, -0.3, 0.0, 0.055);
  // centre leg (behind)
  legSeg(ctx, 0.0, 0.26, 0.02, 0.07, 0.05, '#2f342f'); padFoot(ctx, 0.02, 0.0, 0.045);
  // front leg
  legSeg(ctx, 0.05, 0.28, 0.2, 0.17, 0.065, SC.leg); legSeg(ctx, 0.2, 0.17, 0.31, 0.04, 0.052, SC.leg);
  knuckle(ctx, 0.2, 0.17, 0.027); padFoot(ctx, 0.31, 0.0, 0.06);
  if (heavy) {
    // stabiliser outrigger with its own foot
    legSeg(ctx, -0.06, 0.24, -0.34, 0.2, 0.04, SC.legD); legSeg(ctx, -0.34, 0.2, -0.36, 0.05, 0.035, SC.legD);
    knuckle(ctx, -0.34, 0.2, 0.02); padFoot(ctx, -0.36, 0.0, 0.05);
  }
  // hub with side brace plates
  fillPoly(ctx, [-0.1, 0.2, 0.1, 0.2, 0.08, 0.36, -0.08, 0.36], SC.leg, C.rim, 0.006);
  ctx.strokeStyle = SC.legD; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.arc(0.0, 0.32, 0.09, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  knuckle(ctx, -0.05, 0.27, 0.022); knuckle(ctx, 0.05, 0.27, 0.022);
  ctx.fillStyle = 'rgba(80,120,160,0.5)'; ctx.fillRect(-0.02, 0.22, 0.02, 0.08);
  // column and collar
  fillRR(ctx, -0.035, 0.34, 0.07, heavy ? 0.13 : 0.15, 0.012, SC.dark, C.rim, 0.006);
  ctx.beginPath(); ctx.ellipse(0, heavy ? 0.47 : 0.48, 0.085, 0.022, 0, 0, TAU); ctx.fillStyle = SC.mid; ctx.fill(); ctx.strokeStyle = C.rim; ctx.lineWidth = 0.006; ctx.stroke();
  ctx.restore();
}
function drawSentryHead(ctx, heavy, s) {
  const lens = !s.active ? '#3a3a3a' : s.locked ? '#ff2a1f' : '#ff6a3a';
  const drum = (x0, x1, y0, y1) => {
    fillRR(ctx, x0, y0, x1 - x0, y1 - y0, 0.04, SC.drum, C.rim, 0.008);
    fillRR(ctx, x0, y0, x1 - x0, (y1 - y0) * 0.25, 0.03, SC.drumD);
    line(ctx, x0 + 0.01, y0 + (y1 - y0) * 0.55, x1 - 0.01, y0 + (y1 - y0) * 0.55, 'rgba(0,0,0,0.3)', 0.008);
    line(ctx, x0 + 0.02, y1 - 0.025, x1 - 0.02, y1 - 0.025, 'rgba(255,255,255,0.18)', 0.008);
    // top cap with the vent hole
    ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, y1, (x1 - x0) * 0.42, 0.028, 0, 0, TAU); ctx.fillStyle = SC.drumL; ctx.fill(); ctx.strokeStyle = C.rim; ctx.lineWidth = 0.006; ctx.stroke();
    ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, y1 + 0.004, (x1 - x0) * 0.1, 0.01, 0, 0, TAU); ctx.fillStyle = '#15171a'; ctx.fill();
    for (let i = 0; i < 4; i++) fillPoly(ctx, [x0 + i * (x1 - x0) / 4, y0, x0 + (i + 0.5) * (x1 - x0) / 4, y0, x0 + (i + 0.8) * (x1 - x0) / 4, y0 + 0.03, x0 + (i + 0.3) * (x1 - x0) / 4, y0 + 0.03], i % 2 ? SC.dark : SC.hz);
  };
  if (!heavy) {
    // squat drum, front gun box, one short barrel
    drum(-0.22, 0.06, -0.08, 0.12);
    fillRR(ctx, 0.0, -0.085, 0.2, 0.17, 0.02, SC.dark, C.rim, 0.008);
    fillRR(ctx, 0.12, -0.065, 0.07, 0.13, 0.01, '#6a2a22');
    fillRR(ctx, 0.18, -0.045, 0.13, 0.09, 0.02, '#23272c', C.rim, 0.006);
    fillRR(ctx, 0.3, -0.055, 0.05, 0.11, 0.015, SC.mid, C.rim, 0.006);
    fillCircle(ctx, 0.35, 0.0, 0.03, '#0d0e10');
    fillCircle(ctx, 0.15, -0.045, 0.016, '#15171a'); fillCircle(ctx, 0.15, -0.045, 0.01, lens);
    fillCircle(ctx, 0.08, 0.05, 0.026, '#15171a', C.rim, 0.004); fillCircle(ctx, 0.08, 0.05, 0.015, lens);
    fillPoly(ctx, [-0.07, -0.03, -0.01, -0.03, 0.0, 0.03, -0.06, 0.03], SC.dark, C.rim, 0.004);
    fillCircle(ctx, -0.03, 0.0, 0.02, '#8a9099');
    fillRR(ctx, -0.02, -0.15, 0.06, 0.07, 0.015, SC.dark);
    if (s.flash) glow(ctx, 0.38, 0, 0.2, '255,200,120', 0.8);
  } else {
    // ammo-belt loops behind the guns
    for (const y of [0.115, -0.115]) {
      ctx.strokeStyle = '#3c4236'; ctx.lineWidth = 0.045;
      ctx.beginPath(); ctx.ellipse(0.0, y - 0.05, 0.2, 0.16, 0.25, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.045; ctx.setLineDash([0.008, 0.018]);
      ctx.beginPath(); ctx.ellipse(0.0, y - 0.05, 0.2, 0.16, 0.25, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    drum(-0.24, 0.12, -0.18, 0.12);
    // yoke and the two rotary guns
    fillRR(ctx, 0.08, -0.16, 0.06, 0.32, 0.015, SC.dark, C.rim, 0.006);
    const gun = (y) => {
      fillRR(ctx, 0.1, y - 0.05, 0.18, 0.1, 0.02, SC.dark, C.rim, 0.006);
      for (let k = 0; k < 3; k++) {
        const ph = s.rot + k * TAU / 3, yy = y + Math.sin(ph) * 0.028;
        fillRR(ctx, 0.27, yy - 0.01, 0.37, 0.02, 0.006, Math.cos(ph) > 0 ? '#7e858e' : '#4f555d');
      }
      fillRR(ctx, 0.4, y - 0.048, 0.03, 0.096, 0.008, '#1b1d20'); fillRR(ctx, 0.6, y - 0.048, 0.03, 0.096, 0.008, '#1b1d20');
      if (s.spin > 0.3) glow(ctx, 0.5, y, 0.12, '255,120,60', s.spin * 0.12);
    };
    gun(0.115); gun(-0.115);
    fillCircle(ctx, 0.17, 0.0, 0.04, '#15171a', C.rim); fillCircle(ctx, 0.17, 0.0, 0.024, lens);
    // mast and rocket box
    legSeg(ctx, -0.12, 0.12, -0.08, 0.3, 0.06, SC.dark);
    fillRR(ctx, -0.2, 0.28, 0.34, 0.2, 0.03, SC.pod, C.rim, 0.008);
    fillRR(ctx, 0.08, 0.28, 0.08, 0.2, 0.02, '#4a5a3a', C.rim, 0.006);
    const loaded = s.pod ? s.pod.loaded : 4;
    for (let i = 0; i < 4; i++) {
      const tx = 0.105 + (i % 2) * 0.03, ty = 0.33 + Math.floor(i / 2) * 0.09;
      fillCircle(ctx, tx, ty, 0.026, '#15171a', C.rim, 0.004);
      if (i < loaded) fillCircle(ctx, tx, ty, 0.014, '#c23b3b');
    }
    fillRR(ctx, -0.17, 0.42, 0.1, 0.04, 0.008, '#e9e4d2'); fillPoly(ctx, [-0.16, 0.425, -0.14, 0.455, -0.12, 0.425], SC.hz);
    // cables
    ctx.strokeStyle = SC.cable; ctx.lineWidth = 0.014;
    ctx.beginPath(); ctx.moveTo(-0.15, 0.3); ctx.bezierCurveTo(-0.38, 0.25, -0.3, 0.05, -0.2, 0.0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.0, 0.29); ctx.bezierCurveTo(0.05, 0.2, 0.22, 0.24, 0.24, 0.16); ctx.stroke();
    if (s.flash) { glow(ctx, 0.66, 0.115, 0.16, '255,200,120', 0.8); glow(ctx, 0.66, -0.115, 0.16, '255,200,120', 0.8); }
  }
}
const Turret = function (x, y, flip) { return new Sentry('light', x, y, flip); };

defItem({ id: 'turret', name: 'Sentry Gun', desc: 'Squat single-barrel sentry. Slow, deliberate shots after a short lock-on. Activate to toggle.', cat: 'misc',
  spawn: (x, y, f) => new Sentry('light', x, y, f), bb: [-0.4, 0, 0.45, 0.68],
  icon(ctx) { drawSentryBase(ctx, false); ctx.save(); ctx.translate(0, 0.5); drawSentryHead(ctx, false, { rot: 0, active: true, locked: true, spin: 0 }); ctx.restore(); },
  ghost(ctx, flip) { ctx.save(); if (flip) ctx.scale(-1, 1); this.icon(ctx); ctx.restore(); } });
defItem({ id: 'heavyturret', name: 'Heavy Sentry', desc: 'Twin rotary guns at SMG rate and a four-rocket pod that fires salvos, then reloads. Activate to toggle.', cat: 'misc',
  spawn: (x, y, f) => new Sentry('heavy', x, y, f), bb: [-0.55, 0, 0.72, 1.22],
  icon(ctx) { drawSentryBase(ctx, true); ctx.save(); ctx.translate(0, 0.71); drawSentryHead(ctx, true, { rot: 0.4, active: true, locked: true, spin: 0, pod: { loaded: 4 } }); ctx.restore(); },
  ghost(ctx, flip) { ctx.save(); if (flip) ctx.scale(-1, 1); this.icon(ctx); ctx.restore(); } });
