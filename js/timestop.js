/* ------------------------------------------------------------------ time stop (Y)
   The world freezes in place: everything sleeps, timers, fuses, fire, bleeding and particles hold,
   and rounds fired hang in the air. Whatever you are holding still moves, so you can pose things
   or throw them. When time starts again everything carries on with the velocity it had, and the
   hanging rounds all land at once. */
const TimeStop = {
  vel: new Map(), shots: [],
  toggle() {
    if (G.timeStop) this.resume(); else this.start();
    Sound.play('charge', 0.6);
    if (typeof UI !== 'undefined') UI.syncSim();
  },
  start() {
    G.timeStop = true; this.vel.clear(); this.shots.length = 0;
    this.freezeAll(this.heldBodies());
  },
  resume() {
    G.timeStop = false;
    for (const [b, v] of this.vel) {
      if (b._dead) continue;
      b.setAwake(true);
      b.setLinearVelocity(v2(v.x, v.y));
      b.setAngularVelocity(v.w);
    }
    this.vel.clear();
    const shots = this.shots.splice(0);
    for (const o of shots) Combat.fireBullet(o);
  },
  heldBodies() {
    const d = typeof Input !== 'undefined' && Input.drag;
    return d && !d.ent.dead ? new Set(d.ent.bodies) : new Set();
  },
  freezeAll(keep) {
    for (let b = G.world.getBodyList(); b; b = b.getNext()) {
      if (!b.isDynamic() || keep.has(b)) continue;
      if (!this.vel.has(b)) { const v = b.getLinearVelocity(); this.vel.set(b, { x: v.x, y: v.y, w: b.getAngularVelocity() }); }
      if (b.isAwake()) b.setAwake(false);
    }
  },
  step() {
    const dt = DT, keep = this.heldBodies();
    // whatever you hold moves in stopped time; it keeps the speed you leave it with
    for (const b of keep) this.vel.delete(b);
    Input.applyDrag(dt);
    const held = Input.drag && Input.drag.ent;
    if (held && !held.dead && held.kind !== 'dummy') held.update(dt);
    this.freezeAll(keep);
    fleshPrevVel.clear();
    for (const b of keep) { const v = b.getLinearVelocity(); fleshPrevVel.set(b, { x: v.x, y: v.y, w: b.getAngularVelocity() }); }
    G.impactRec.clear();
    G.world.step(dt, 8, 3);
    G.steps++;
    if (G.welds && G.welds.length) updateWelds();
    const evs = G.contactEvents; G.contactEvents = [];
    for (const ev of evs) Combat.handleContact(ev);
    for (const [b, r] of G.impactRec) {
      if (b._dead) continue;
      const pv = fleshPrevVel.get(b);
      if (!pv) continue;
      const v = b.getLinearVelocity();
      const dv = Math.hypot(v.x - pv.x - G.g.x * dt, v.y - pv.y - G.g.y * dt);
      Combat.onImpact(b, r.other, dv, r.J, r.contact);
    }
  },
  /* rounds fired in stopped time hang just past the muzzle */
  draw(ctx) {
    if (!G.timeStop) return;
    for (const o of this.shots) {
      const x = o.x + o.dx * 0.35, y = o.y + o.dy * 0.35, l = 0.05 + 0.02 * (o.caliber || 1);
      ctx.strokeStyle = `rgba(${o.tracer || '255,226,160'},0.95)`; ctx.lineWidth = Math.max(0.012, (o.tw || 0.018) * 1.2); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - o.dx * l, y - o.dy * l); ctx.lineTo(x, y); ctx.stroke();
    }
  },
  reset() { G.timeStop = false; this.vel.clear(); this.shots.length = 0; },
};
(function () {
  const fire = Combat.fireBullet;
  Combat.fireBullet = function (o) {
    if (G.timeStop) { TimeStop.shots.push(Object.assign({}, o)); return; }
    return fire.call(this, o);
  };
})();
