'use strict';
/* ============================================================
   Medical kit
   Hold an item against a dummy (or throw it at one) to use it on the
   part it touches:
   - Bandage       slows bleeding from the wounds on that part to a trickle
   - Tourniquet    on an arm or leg: stops all bleeding below it, hurts
   - Splint        on a broken arm or leg: it can bear weight again
   - Blood Bag     tops blood back up over a few seconds
   - Defibrillator on the chest: restarts a dead dummy if the body can
                   still live, otherwise just a nasty shock (reusable)
   - First Aid Kit bandages and splints everything at once (3 uses)
   ============================================================ */
CATS.splice(CATS.findIndex((c) => c.id === 'misc') + 1, 0, { id: 'medical', name: 'Medical' });
for (const id of ['syr_life', 'syr_adr', 'syr_sed']) if (ITEM[id]) ITEM[id].cat = 'medical';

const limbRoot = (p) => { let q = p; while (q.parent && q.parent.kind === q.kind) q = q.parent; return q; };
const limbParts = (root) => { const out = []; const walk = (p) => { out.push(p); for (const c of p.children) if (c.kind === root.kind) walk(c); }; walk(root); return out; };
const localY = (p, pt) => pt ? clamp(p.body.getLocalPoint(v2(pt.x, pt.y)).y, -(p.d.hh || p.d.r) * 0.7, (p.d.hh || p.d.r) * 0.7) : 0;

Object.assign(Dummy.prototype, {
  /* returns a message when something was done, or null when the item would be wasted */
  treat(kind, p, pt, it) {
    const P = this.partList;
    p.med = p.med || [];
    switch (kind) {
      case 'bandage': {
        const ws = p.wounds.filter((w) => !w.internal && w.bleed > 0.01);
        if (!ws.length) return null;
        for (const w of ws) { w.bleed *= 0.08; w.plug = true; w.gush = 0; }
        if (p.med.filter((m) => m.t === 'band').length < 3) p.med.push({ t: 'band', y: ws.length === 1 ? clamp(ws[0].ly, -(p.d.hh || p.d.r) * 0.7, (p.d.hh || p.d.r) * 0.7) : localY(p, pt) });
        this.log('Bandaged · ' + p.label);
        return 'Bandaged the ' + p.label;
      }
      case 'tourniquet': {
        if (p.kind !== 'arm' && p.kind !== 'leg') return null;
        const root = limbRoot(p);
        if (root.tq) return null;
        root.tq = true;
        root.med = root.med || [];
        root.med.push({ t: 'tq', y: (root.d.hh || 0) * 0.55 });
        for (const q of limbParts(root)) for (const w of q.wounds) { w.bleed = 0; w.gush = 0; }
        if (this.alive) this.pain += 18;
        this.log('Tourniquet · ' + root.label);
        return 'Tourniquet on the ' + root.label;
      }
      case 'splint': {
        if ((p.kind !== 'arm' && p.kind !== 'leg') || !p.broken) {
          const b = P.find((q) => (q.kind === 'arm' || q.kind === 'leg') && q.broken && !q.detached && q.kind === p.kind);
          if (!b) return null;
          p = b; p.med = p.med || [];
        }
        p.broken = false; p.splint = true;
        p.med.push({ t: 'splint' });
        const fix = (j) => { if (j && !j._dead && j._base) j.setLimits(j._base[0], j._base[1]); };
        fix(p.joint); for (const c of p.children) fix(c.joint);
        if (this.alive) this.pain = Math.max(0, this.pain - 20);
        this.log('Splinted · ' + p.label);
        return 'Splinted the ' + p.label;
      }
      case 'blood': {
        if (!this.alive && this.deadT > 60) return null;
        if (this.blood + (this.transfuse || 0) > 97) return null;
        this.transfuse = (this.transfuse || 0) + 45;
        this.log('Blood transfusion');
        return 'Transfusing blood';
      }
      case 'defib': {
        if (it && it.cool > 0) return null;
        if (p.kind !== 'torso') return null;
        if (it) it.cool = 2.2;
        const c = this.parts.chest.body;
        Sound.play('zap', 0.9);
        sparks(pt ? pt.x : c.getPosition().x, pt ? pt.y : c.getPosition().y, 0, 1, 14);
        for (const q of [this.parts.chest, this.parts.abdomen]) if (!q.body._dead) q.body.applyLinearImpulse(v2(0, 22), q.body.getWorldCenter(), true);
        if (this.alive) { this.tase(0.5); this.pain += 25; this.log('Defibrillator shock'); return 'Shocked a living dummy'; }
        const why = this.reviveBlock();
        if (why) { this.log('Defibrillator · ' + why); return 'No rhythm: ' + why; }
        this.alive = true; this.deadT = 0; this.cause = null; this.cons = 0.15; this.koTimer = 6;
        this.brain = Math.max(this.brain, 40); this.heartHit = false;
        this.state = 'fallen'; this.fallenT = 0;
        this.log('Revived by defibrillator');
        Sound.play('heal', 0.6);
        return 'Heart restarted';
      }
      case 'kit': {
        let n = 0;
        for (const q of P) {
          const ws = q.wounds.filter((w) => !w.internal && w.bleed > 0.01);
          if (ws.length) { q.med = q.med || []; for (const w of ws) { w.bleed *= 0.08; w.plug = true; w.gush = 0; } if (!q.med.some((m) => m.t === 'band')) q.med.push({ t: 'band', y: clamp(ws[0].ly, -(q.d.hh || q.d.r) * 0.7, (q.d.hh || q.d.r) * 0.7) }); n++; }
          if (q.broken && (q.kind === 'arm' || q.kind === 'leg') && !q.detached) { this.treat('splint', q, null); n++; }
        }
        if (!n) return null;
        if (this.alive) this.pain *= 0.6;
        this.log('First aid');
        return `First aid: ${n} treatment${n > 1 ? 's' : ''}`;
      }
    }
    return null;
  },
  /* why a dead dummy can't be brought back, or null if it can */
  reviveBlock() {
    if (this.parts.head.detached || this.parts.abdomen.detached) return 'body too badly damaged';
    if (this.deadT > 120) return 'too long ago';
    if (this.brain <= 0 || this.neckBroken) return 'fatal head or neck injury';
    if (this.parts.chest.hp <= -25 || this.parts.abdomen.hp <= -60) return 'fatal trauma';
    if (this.blood < 25) return 'not enough blood (use a blood bag)';
    if (this.partList.reduce((a, p) => a + p.char, 0) / this.partList.length > 0.8) return 'burned';
    if (this.bleedRate > 4) return 'still bleeding out';
    return null;
  },
});

{
  // tourniquets stop the limb bleeding; transfusions run in
  const phys = Dummy.prototype.physiology;
  Dummy.prototype.physiology = function (dt) {
    for (const p of this.partList) {
      if (!p.tq) continue;
      for (const q of limbParts(p)) for (const w of q.wounds) { w.bleed = 0; w.gush = 0; }
    }
    if (this.transfuse > 0) { const a = Math.min(this.transfuse, dt * 9); this.transfuse -= a; this.blood = Math.min(100, this.blood + a); }
    phys.call(this, dt);
  };
  const heal = Dummy.prototype.heal;
  Dummy.prototype.heal = function () { heal.call(this); this.transfuse = 0; for (const p of this.partList) { p.med = []; p.tq = false; p.splint = false; } };
  // dressings, straps and splints are drawn on top of the part
  const dp = Dummy.prototype.drawPart;
  Dummy.prototype.drawPart = function (ctx, p) {
    dp.call(this, ctx, p);
    if (!p.med || !p.med.length || p.body._dead) return;
    const b = p.body, q = b.getPosition(), d = p.d, hw = d.hw || d.r, hh = d.hh || d.r;
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(b.getAngle());
    for (const m of p.med) {
      if (m.t === 'band') {
        fillRR(ctx, -hw - 0.006, m.y - 0.032, hw * 2 + 0.012, 0.064, 0.008, '#eceae4', 'rgba(0,0,0,0.25)', 0.005);
        line(ctx, -hw, m.y - 0.012, hw, m.y - 0.008, 'rgba(0,0,0,0.12)', 0.004);
        line(ctx, -hw, m.y + 0.012, hw, m.y + 0.016, 'rgba(0,0,0,0.12)', 0.004);
        fillCircle(ctx, 0, m.y, 0.012, 'rgba(160,20,28,0.55)');
      } else if (m.t === 'tq') {
        fillRR(ctx, -hw - 0.008, m.y - 0.018, hw * 2 + 0.016, 0.036, 0.006, '#1d1f22', 'rgba(255,255,255,0.15)', 0.004);
        fillRR(ctx, -0.018, m.y - 0.024, 0.036, 0.048, 0.006, '#d8402f');
      } else if (m.t === 'splint') {
        for (const sx of [-1, 1]) fillRR(ctx, sx * (hw + 0.004) - 0.012, -hh * 0.85, 0.024, hh * 1.7, 0.005, '#b58a55', 'rgba(0,0,0,0.35)', 0.004);
        for (const y of [-hh * 0.55, hh * 0.55]) fillRR(ctx, -hw - 0.018, y - 0.014, hw * 2 + 0.036, 0.028, 0.004, '#eceae4', 'rgba(0,0,0,0.2)', 0.004);
      }
    }
    ctx.restore();
  };
}

/* the arm hangs in front of the chest, so a touch near a part that needs it counts for that part */
function medPart(d, kind, p, pt) {
  if (!pt) return p;
  const near = (ok) => {
    if (ok(p)) return p;
    let best = p, bd = 0.5;
    for (const q of d.partList) {
      if (q.detached || q.body._dead || !ok(q)) continue;
      const c = q.body.getPosition(), dd = Math.hypot(c.x - pt.x, c.y - pt.y);
      if (dd < bd) { bd = dd; best = q; }
    }
    return best;
  };
  const bleeding = (q) => q.wounds.some((w) => !w.internal && w.bleed > 0.01);
  if (kind === 'defib') return near((q) => q.kind === 'torso');
  if (kind === 'bandage') return near(bleeding);
  if (kind === 'tourniquet') return near((q) => (q.kind === 'arm' || q.kind === 'leg') && limbParts(limbRoot(q)).some(bleeding));
  if (kind === 'splint') return near((q) => (q.kind === 'arm' || q.kind === 'leg') && q.broken);
  return p;
}

/* touching a dummy with a medical item uses it there */
function medTouch(it, b, ob, pt, rv) {
  if (it.dead || it.spent) return;
  const oud = ob.getUserData();
  if (!oud || !oud.part || !oud.ent || oud.ent.kind !== 'dummy') return;
  const held = Input.isHeld(b);
  if (!held && (!rv || Math.hypot(rv.x, rv.y) < 2)) return;
  if (G.time - (it.medT || -9) < 0.5) return;
  it.medT = G.time;
  const msg = oud.ent.treat(it.def.med, medPart(oud.ent, it.def.med, oud.part, pt), pt, it);
  if (!msg) { if (held && it.def.med !== 'defib') UI.toast(`${it.def.name}: nothing to treat there`); return; }
  UI.toast(msg);
  if (it.def.med !== 'defib') Sound.play('heal', 0.35);
  if (it.def.uses) { it.uses = (it.uses == null ? it.def.uses : it.uses) - 1; if (it.uses > 0) return; }
  if (it.def.med === 'defib') return;
  it.spent = true;
  defer(() => { if (!it.dead) it.remove(); });
}
function medItem(d) {
  d.cat = 'medical';
  const init = d.init;
  d.init = (it) => { it.body.getUserData().onTouch = (b, ob, pt, ofx, n, rv) => medTouch(it, b, ob, pt, rv); if (init) init(it); };
  return defItem(d);
}

medItem({
  id: 'bandage', name: 'Bandage', desc: 'Press onto a bleeding part to slow the bleeding to a trickle.', med: 'bandage', mat: 'plastic', mass: 0.15,
  fix: [{ box: [0.07, 0.045] }],
  draw(ctx) {
    fillRR(ctx, -0.07, -0.045, 0.14, 0.09, 0.03, '#efede7', 'rgba(0,0,0,0.3)', 0.006);
    for (const x of [-0.035, 0, 0.035]) line(ctx, x, -0.04, x, 0.04, 'rgba(0,0,0,0.1)', 0.004);
    fillRR(ctx, 0.05, -0.02, 0.05, 0.04, 0.006, '#efede7', 'rgba(0,0,0,0.25)', 0.004);
  },
});
medItem({
  id: 'tourniquet', name: 'Tourniquet', desc: 'Strap round an arm or leg: everything below it stops bleeding. It hurts.', med: 'tourniquet', mat: 'plastic', mass: 0.2,
  fix: [{ box: [0.12, 0.022] }],
  draw(ctx) {
    fillRR(ctx, -0.12, -0.016, 0.24, 0.032, 0.008, '#1d1f22', 'rgba(255,255,255,0.15)', 0.004);
    fillRR(ctx, -0.03, -0.026, 0.06, 0.052, 0.008, '#d8402f', 'rgba(0,0,0,0.3)', 0.004);
    line(ctx, -0.07, 0.024, 0.06, 0.024, '#d8402f', 0.008);
  },
});
medItem({
  id: 'splint', name: 'Splint', desc: 'Touch a broken arm or leg to splint it so the dummy can stand on it again.', med: 'splint', mat: 'wood', mass: 0.4,
  fix: [{ box: [0.2, 0.035] }],
  draw(ctx) {
    fillRR(ctx, -0.2, 0.005, 0.4, 0.028, 0.006, '#b58a55', 'rgba(0,0,0,0.35)', 0.004);
    fillRR(ctx, -0.2, -0.033, 0.4, 0.028, 0.006, '#a87d4a', 'rgba(0,0,0,0.35)', 0.004);
    for (const x of [-0.12, 0.12]) fillRR(ctx, x - 0.016, -0.04, 0.032, 0.08, 0.004, '#eceae4', 'rgba(0,0,0,0.25)', 0.004);
  },
});
medItem({
  id: 'bloodbag', name: 'Blood Bag', desc: 'Puts 45% blood back over five seconds. Needed before a bled-out dummy can be shocked back.', med: 'blood', mat: 'plastic', mass: 0.5,
  fix: [{ box: [0.075, 0.1] }],
  draw(ctx) {
    fillRR(ctx, -0.075, -0.1, 0.15, 0.2, 0.03, '#8e1119', 'rgba(255,255,255,0.35)', 0.006);
    fillRR(ctx, -0.05, -0.02, 0.1, 0.07, 0.008, '#f2f0ea');
    line(ctx, -0.03, 0.025, 0.03, 0.025, '#8e1119', 0.006); line(ctx, 0, 0.005, 0, 0.045, '#8e1119', 0.006);
    line(ctx, 0, -0.1, 0, -0.14, 'rgba(230,230,230,0.8)', 0.008);
  },
});
medItem({
  id: 'defib', name: 'Defibrillator', desc: 'Press the paddle to a chest. Restarts a dead dummy if its body can still live; a nasty shock otherwise. Recharges in 2 s.', med: 'defib', mat: 'plastic', mass: 2.2,
  fix: [{ box: [0.15, 0.1] }],
  draw(ctx, it) {
    fillRR(ctx, -0.15, -0.1, 0.3, 0.2, 0.025, '#e9b10f', 'rgba(0,0,0,0.35)', 0.006);
    fillRR(ctx, -0.12, -0.07, 0.15, 0.14, 0.012, '#24272c');
    const ready = !(it.cool > 0);
    fillCircle(ctx, -0.045, 0, 0.04, ready ? '#3ddc84' : '#6b3030');
    line(ctx, -0.06, 0, -0.03, 0, '#24272c', 0.008); line(ctx, -0.045, -0.015, -0.045, 0.015, '#24272c', 0.008);
    fillRR(ctx, 0.05, -0.06, 0.08, 0.12, 0.015, '#d9d9d9', 'rgba(0,0,0,0.35)', 0.005);
    if (ready && Math.sin(G.time * 6) > 0) fillCircle(ctx, 0.12, 0.08, 0.01, '#3ddc84');
  },
});
medItem({
  id: 'firstaid', name: 'First Aid Kit', desc: 'Bandages every bleeding wound and splints every broken limb in one go. Three uses.', med: 'kit', uses: 3, mat: 'plastic', mass: 1.2,
  fix: [{ box: [0.16, 0.11] }],
  draw(ctx, it) {
    fillRR(ctx, -0.16, -0.11, 0.32, 0.22, 0.03, '#f0eee8', 'rgba(0,0,0,0.35)', 0.006);
    fillRR(ctx, -0.07, -0.125, 0.14, 0.03, 0.01, '#5b5f66');
    ctx.fillStyle = '#c9262f'; ctx.fillRect(-0.02, -0.065, 0.04, 0.13); ctx.fillRect(-0.065, -0.02, 0.13, 0.04);
    const u = it.uses == null ? 3 : it.uses;
    for (let i = 0; i < 3; i++) fillCircle(ctx, -0.12 + i * 0.03, -0.08, 0.008, i < u ? '#3ddc84' : 'rgba(0,0,0,0.25)');
  },
});
