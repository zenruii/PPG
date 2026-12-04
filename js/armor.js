'use strict';
/* ============================================================
   Body armour for dummies.
   Ratings are the impact energy (joules) a piece stops, with armour-piercing rounds counting
   ap² times their energy, following the NIJ protection levels:
     IIIA soft armour and helmets  ~1600 J: every handgun round up to .44 Magnum, buckshot pellets,
                                    shrapnel; not 5.7 mm AP, .50 AE or any rifle round
     level III plate               ~3700 J: rifle rounds up to 7.62x51 and 7.62x54R
     level IV plate                ~6000 J: adds 7.92 Mauser; .338 Lapua and .50 BMG still go through
   A stopped round leaves a strike mark, a bruise and some pain (blunt trauma behind the armour)
   but no wound. Each piece has an integrity pool; once it is shot out it no longer protects.
   Hard pieces (plates, helmets, guards) turn blades and arrows; soft armour turns most of a slash.
   ============================================================ */

const ARMOR_KIND = {
  soft:   { label: 'soft armour', hard: false, blunt: 0.2, blast: 0.85 },
  plate:  { label: 'armour plate', hard: true, blunt: 0.1, blast: 0.6 },
  helmet: { label: 'helmet', hard: true, blunt: 0.25, blast: 0.7 },
  visor:  { label: 'visored helmet', hard: true, blunt: 0.18, blast: 0.6 },
  guard:  { label: 'limb guard', hard: true, blunt: 0.15, blast: 0.75 },
};
const ARMOR_KITS = {
  // infantry plate carrier (level III plates front and back, IIIA cummerbund) and a IIIA combat helmet
  plate: { head: ['helmet', 1600, 260], chest: ['plate', 3700, 700], abdomen: ['soft', 1600, 320] },
  // heavy assault suit: level IV torso, rifle-rated limb plates, visored helmet, soft upper arms
  heavy: {
    head: ['visor', 3700, 520], chest: ['plate', 6000, 1500], abdomen: ['plate', 6000, 1100],
    uarmF: ['soft', 1600, 240], uarmB: ['soft', 1600, 240], larmF: ['guard', 3700, 260], larmB: ['guard', 3700, 260],
    thighF: ['plate', 3700, 420], thighB: ['plate', 3700, 420], shinF: ['plate', 3700, 380], shinB: ['plate', 3700, 380],
  },
};
const armorHard = (p) => !!(p && p.armor && p.armor.hp > 0 && ARMOR_KIND[p.armor.kind].hard);

Dummy.prototype.setArmor = function (kit) {
  this.armorKit = kit;
  for (const p of this.partList) p.armor = null;
  const K = ARMOR_KITS[kit] || {};
  for (const n in K) { const [kind, r, hp] = K[n]; if (this.parts[n]) this.parts[n].armor = { kind, r, hp, max: hp, marks: [] }; }
};

/* a helmet leaves the face open: hits low on the front of the head miss it */
function armorCovers(ent, p, a, lp) {
  if (a.kind !== 'helmet') return true;
  return lp.y > 0.05 || lp.x * ent.f < -0.02;
}
function armorMark(p, a, lp, r) {
  a.marks.push({ x: lp.x, y: lp.y, r });
  if (a.marks.length > 14) a.marks.shift();
}

/* called by Combat.fireBullet for a hit on a part that wears armour:
   { stop: true } if the round is stopped, { mul } (damage multiplier) if it gets through, null if it missed the armour */
function armorBullet(ent, p, h, dir, o, dmg) {
  const a = p.armor;
  if (!a || a.hp <= 0) return null;
  const lp = p.body.getLocalPoint(h.p);
  if (!armorCovers(ent, p, a, lp)) return null;
  const base = o.threat || (o.dmg / 1.1) ** 2;
  const threat = base * (dmg / o.dmg) ** 2;            // a round that already went through something has less left
  const K = ARMOR_KIND[a.kind];
  if (threat <= a.r) {
    a.hp -= dmg;
    armorMark(p, a, lp, 0.008 + 0.003 * Math.sqrt(o.caliber || 1));
    ent.armorStop(p, h.p, h.n, dmg, a, K);
    return { stop: true };
  }
  a.hp -= dmg * 0.4;
  armorMark(p, a, lp, 0.006);
  if (K.hard) sparks(h.p.x, h.p.y, h.n.x, h.n.y, 4);
  if (a.hp <= 0) ent.log(cap(K.label) + ' shot through · ' + p.label);
  return { mul: clamp(1.4 - a.r / threat, 0.5, 1) };       // only just defeated: the round loses about half its punch
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

Dummy.prototype.armorStop = function (p, pt, n, dmg, a, K) {
  this.hurt(p, dmg * K.blunt, 'blunt');
  if (dmg > 14) this.addBruise(p, pt, clamp(dmg / 90, 0.1, 0.6));
  if (p.n === 'head' && dmg > 45) { this.koTimer = Math.max(this.koTimer, dmg / 30); this.log('Concussion'); }
  if (K.hard) { sparks(pt.x, pt.y, n.x, n.y, 7); Sound.play('metal', 0.5, 0.05); }
  else { smoke(pt.x, pt.y, 2, 0.03, 'rgba(120,108,84,', 0.4, n.x * 0.3, n.y * 0.3); Sound.play('flesh', 0.35); }
  this.log('Round stopped by ' + K.label + ' · ' + p.label);
  if (a.hp <= 0) this.log(cap(K.label) + ' broken · ' + p.label);
};

/* a blade or arrow tip that meets a plate or helmet glances off with a clank */
function armorGlance(ent, p, pt, nrm, force) {
  const a = p.armor;
  a.hp -= force * 0.5;
  armorMark(p, a, p.body.getLocalPoint(pt), 0.005);
  sparks(pt.x, pt.y, -nrm.x, -nrm.y, 6);
  Sound.play('metal', 0.6, 0.05);
  ent.hurt(p, force * 0.08, 'blunt');
  if (a.hp <= 0) ent.log(cap(ARMOR_KIND[a.kind].label) + ' broken · ' + p.label);
}

/* armour softens blasts and blows */
(function () {
  const hurt = Dummy.prototype.hurt;
  Dummy.prototype.hurt = function (p, amt, type) {
    if (p && p.armor && p.armor.hp > 0 && type === 'blast') { amt *= ARMOR_KIND[p.armor.kind].blast; p.armor.hp -= amt * 0.5; }
    return hurt.call(this, p, amt, type);
  };
  const impact = Dummy.prototype.impact;
  Dummy.prototype.impact = function (p, eff, dv, J, other, pt) {
    if (armorHard(p)) eff *= 0.8;
    return impact.call(this, p, eff, dv, J, other, pt);
  };
})();

/* ---------------- drawing (part-local coordinates, f = facing) ---------------- */
const AC = { coy: '#7d6c4e', coyD: '#5e5039', web: '#4f4331', blk: '#2d3135', blkL: '#454b52', steel: '#8b9198', glass: '#16222c' };

function armorPath(ctx, pts) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
function armorFill(ctx, fill, stroke = 'rgba(0,0,0,0.55)', lw = 0.007) { ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
function armorShade(ctx, y0, y1, base, k = 0.2) { return vol(ctx, y0, y1, base, k); }

const ARMOR_DRAW = {
  helmet(ctx, f) {
    // high-cut combat helmet: dome over the crown, brim above the eyes, ears covered at the back
    ctx.beginPath();
    ctx.moveTo(-f * 0.118, -0.05);
    ctx.quadraticCurveTo(-f * 0.135, 0.13, -f * 0.01, 0.15);
    ctx.quadraticCurveTo(f * 0.11, 0.15, f * 0.124, 0.062);
    ctx.lineTo(f * 0.126, 0.052);
    ctx.quadraticCurveTo(f * 0.02, 0.046, -f * 0.05, -0.012);
    ctx.lineTo(-f * 0.08, -0.054);
    ctx.closePath();
    armorFill(ctx, armorShade(ctx, -0.05, 0.15, AC.coy, 0.22));
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.006;          // side accessory rail
    ctx.beginPath(); ctx.moveTo(-f * 0.07, 0.05); ctx.quadraticCurveTo(0, 0.075, f * 0.07, 0.07); ctx.stroke();
    fillRR(ctx, f > 0 ? 0.055 : -0.09, 0.118, 0.035, 0.02, 0.005, AC.coyD, 'rgba(0,0,0,0.5)', 0.004);   // NVG shroud
    line(ctx, -f * 0.045, -0.012, f * 0.045, -0.118, 'rgba(25,22,18,0.85)', 0.007);                      // chin strap
  },
  visor(ctx, f) {
    // full shell with a ballistic face visor
    fillRR(ctx, -0.128, -0.135, 0.256, 0.29, 0.06, armorShade(ctx, -0.135, 0.155, AC.blk, 0.25), 'rgba(0,0,0,0.6)', 0.007);
    armorPath(ctx, [[f * 0.06, 0.085], [f * 0.136, 0.075], [f * 0.14, -0.07], [f * 0.06, -0.085]]);
    const g = ctx.createLinearGradient(0, 0.085, 0, -0.085);
    g.addColorStop(0, '#3c5566'); g.addColorStop(0.35, AC.glass); g.addColorStop(1, '#0b1015');
    armorFill(ctx, g, '#0d0f11', 0.008);
    line(ctx, f * 0.1, 0.06, f * 0.124, 0.0, 'rgba(255,255,255,0.35)', 0.006);
    for (const y of [0.1, -0.1]) { fillCircle(ctx, f * 0.05, y, 0.009, AC.steel, 'rgba(0,0,0,0.5)', 0.003); }
  },
  plate(ctx, f, p) {
    const d = p.d;
    if (p.n === 'chest') {
      if (p.armor.max > 1000) return ARMOR_DRAW.heavyChest(ctx, f);
      // plate carrier: front and back plate bags joined by shoulder straps, MOLLE rows, a magazine pouch in front
      fillRR(ctx, -0.07, 0.11, 0.14, 0.07, 0.02, AC.coyD, 'rgba(0,0,0,0.5)', 0.006);
      armorPath(ctx, [[-f * 0.205, -0.17], [f * 0.215, -0.17], [f * 0.225, 0.08], [f * 0.19, 0.135], [f * 0.08, 0.135], [f * 0.05, 0.1],
        [-f * 0.06, 0.1], [-f * 0.09, 0.135], [-f * 0.19, 0.135], [-f * 0.215, 0.08]]);
      armorFill(ctx, armorShade(ctx, -0.17, 0.135, AC.coy, 0.2));
      ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(-f * 0.12, -0.165, f * 0.21, 0.24);   // the side, between the plates
      for (let y = -0.14; y < 0.07; y += 0.032) {
        line(ctx, f * 0.13, y, f * 0.21, y, AC.web, 0.009);
        line(ctx, -f * 0.13, y, -f * 0.2, y, AC.web, 0.009);
      }
      fillRR(ctx, f > 0 ? 0.205 : -0.255, -0.155, 0.05, 0.11, 0.01, armorShade(ctx, -0.155, -0.045, AC.coy, 0.25), 'rgba(0,0,0,0.55)', 0.006);
      fillRR(ctx, f > 0 ? 0.202 : -0.258, -0.06, 0.056, 0.03, 0.008, AC.coyD, 'rgba(0,0,0,0.5)', 0.005);
      return;
    }
    if (p.n === 'abdomen') {
      // heavy suit: overlapping belly plates
      fillRR(ctx, -d.hw - 0.02, -d.hh - 0.01, 2 * d.hw + 0.045, 2 * d.hh + 0.02, 0.03, armorShade(ctx, -d.hh, d.hh, AC.blk, 0.2), 'rgba(0,0,0,0.6)', 0.007);
      for (const y of [-0.06, 0.03]) line(ctx, -d.hw - 0.015, y, d.hw + 0.02, y + 0.012 * f, 'rgba(0,0,0,0.5)', 0.006);
      line(ctx, f * (d.hw + 0.015), -0.11, f * (d.hw + 0.015), 0.12, 'rgba(255,255,255,0.08)', 0.006);
      return;
    }
    // limb plates (heavy suit): a shell over the front with a centre ridge, knee cop on the shin
    const fr = f * d.hw;
    fillRR(ctx, -d.hw - 0.012, -d.hh + 0.01, 2 * d.hw + 0.026, 2 * d.hh - 0.02, 0.03, armorShade(ctx, -d.hh, d.hh, AC.blk, 0.22), 'rgba(0,0,0,0.6)', 0.007);
    line(ctx, fr * 0.6, -d.hh + 0.04, fr * 0.6, d.hh - 0.04, 'rgba(255,255,255,0.1)', 0.007);
    for (const y of [d.hh - 0.05, -d.hh + 0.05]) fillCircle(ctx, -fr * 0.5, y, 0.008, AC.steel, 'rgba(0,0,0,0.5)', 0.003);
    if (p.n.startsWith('shin')) {
      ctx.beginPath(); ctx.ellipse(f * 0.02, d.hh - 0.005, 0.07, 0.055, 0, 0, TAU);
      armorFill(ctx, armorShade(ctx, d.hh - 0.06, d.hh + 0.05, AC.blkL, 0.3));
    }
  },
  heavyChest(ctx, f) {
    // segmented chest shell with a high collar
    armorPath(ctx, [[-f * 0.215, -0.18], [f * 0.225, -0.18], [f * 0.235, 0.12], [f * 0.16, 0.175], [-f * 0.17, 0.175], [-f * 0.225, 0.12]]);
    armorFill(ctx, armorShade(ctx, -0.18, 0.175, AC.blk, 0.22), 'rgba(0,0,0,0.65)');
    fillRR(ctx, -0.09, 0.15, 0.18, 0.06, 0.025, armorShade(ctx, 0.15, 0.21, AC.blkL, 0.3), 'rgba(0,0,0,0.6)', 0.006);
    for (const y of [-0.08, 0.02]) line(ctx, -0.21, y, 0.22, y + 0.015 * f, 'rgba(0,0,0,0.45)', 0.007);
    line(ctx, f * 0.21, -0.15, f * 0.22, 0.1, 'rgba(255,255,255,0.1)', 0.008);
    for (const y of [-0.13, 0.08]) fillCircle(ctx, -f * 0.17, y, 0.009, AC.steel, 'rgba(0,0,0,0.5)', 0.003);
  },
  soft(ctx, f, p) {
    const d = p.d;
    if (p.n === 'abdomen') {
      // cummerbund and lower front panel of the carrier, with a utility pouch
      fillRR(ctx, -d.hw - 0.018, -0.075, 2 * d.hw + 0.036, d.hh + 0.085, 0.02, armorShade(ctx, -0.075, d.hh, AC.coy, 0.18), 'rgba(0,0,0,0.55)', 0.007);
      for (const y of [-0.04, -0.005, 0.03, 0.065]) line(ctx, -d.hw - 0.01, y, d.hw + 0.01, y, AC.web, 0.008);
      fillRR(ctx, f > 0 ? d.hw + 0.005 : -d.hw - 0.05, -0.05, 0.045, 0.08, 0.01, armorShade(ctx, -0.05, 0.03, AC.coy, 0.25), 'rgba(0,0,0,0.55)', 0.006);
      fillRR(ctx, -d.hw - 0.012, -0.11, 2 * d.hw + 0.024, 0.035, 0.008, '#2a2620', 'rgba(0,0,0,0.6)', 0.005);   // belt
      return;
    }
    // padded sleeve with a shoulder cap (heavy suit upper arms)
    fillRR(ctx, -d.hw - 0.01, -d.hh + 0.03, 2 * d.hw + 0.02, 2 * d.hh - 0.03, 0.025, armorShade(ctx, -d.hh, d.hh, '#3a3f44', 0.18), 'rgba(0,0,0,0.55)', 0.006);
    ctx.beginPath(); ctx.ellipse(0, d.hh - 0.02, d.hw + 0.03, 0.06, 0, 0, TAU);
    armorFill(ctx, armorShade(ctx, d.hh - 0.08, d.hh + 0.04, AC.blk, 0.3));
  },
  guard(ctx, f, p) {
    const d = p.d;
    fillRR(ctx, -d.hw - 0.01, -d.hh + 0.08, 2 * d.hw + 0.02, 2 * d.hh - 0.1, 0.022, armorShade(ctx, -d.hh, d.hh, AC.blk, 0.22), 'rgba(0,0,0,0.6)', 0.006);
    line(ctx, f * d.hw * 0.7, -d.hh + 0.1, f * d.hw * 0.7, d.hh - 0.04, 'rgba(255,255,255,0.1)', 0.006);
  },
};

Dummy.prototype.drawArmor = function (ctx, p) {
  const a = p.armor;
  if (!a) return;
  const b = p.body, pos = b.getPosition(), f = this.f;
  ctx.save();
  ctx.translate(pos.x, pos.y); ctx.rotate(b.getAngle());
  if (a.hp <= 0) ctx.globalAlpha = 0.85;
  ARMOR_DRAW[a.kind](ctx, f, p);
  ctx.globalAlpha = 1;
  // strike marks: lead splashes on hard armour, torn fabric on soft
  const hard = ARMOR_KIND[a.kind].hard;
  for (const m of a.marks) {
    if (hard) { fillCircle(ctx, m.x, m.y, m.r, 'rgba(190,195,200,0.85)', 'rgba(0,0,0,0.5)', 0.003); fillCircle(ctx, m.x, m.y, m.r * 0.4, 'rgba(60,62,66,0.9)'); }
    else { fillCircle(ctx, m.x, m.y, m.r * 0.9, 'rgba(25,20,14,0.9)', 'rgba(205,190,150,0.5)', 0.003); }
  }
  // shot-out armour cracks
  if (a.hp <= 0 && hard) {
    ctx.strokeStyle = 'rgba(10,10,10,0.8)'; ctx.lineWidth = 0.005;
    for (const m of a.marks.slice(-3)) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) { const an = i * 2.1 + m.x * 40; ctx.moveTo(m.x, m.y); ctx.lineTo(m.x + Math.cos(an) * 0.04, m.y + Math.sin(an) * 0.04); }
      ctx.stroke();
    }
  }
  ctx.restore();
};
(function () {
  const drawPart = Dummy.prototype.drawPart;
  Dummy.prototype.drawPart = function (ctx, p) {
    drawPart.call(this, ctx, p);
    if (p.armor && !p.body._dead) this.drawArmor(ctx, p);
  };
})();

/* ---------------- catalogue entries ---------------- */
function drawArmoredIcon(ctx, f, kit) {
  drawDummyIcon(ctx, f);
  ctx.save(); ctx.scale(f, 1);
  if (kit === 'plate') {
    fillRR(ctx, -0.19, 1.2, 0.4, 0.31, 0.03, AC.coy, 'rgba(0,0,0,0.5)', 0.012);
    fillRR(ctx, 0.2, 1.22, 0.05, 0.1, 0.01, AC.coyD);
    fillRR(ctx, -0.17, 0.98, 0.34, 0.14, 0.02, AC.coy, 'rgba(0,0,0,0.5)', 0.01);
    ctx.beginPath(); ctx.moveTo(-0.12, 1.61); ctx.quadraticCurveTo(-0.13, 1.8, 0.0, 1.81); ctx.quadraticCurveTo(0.11, 1.8, 0.124, 1.72); ctx.lineTo(-0.05, 1.67); ctx.closePath();
    ctx.fillStyle = AC.coy; ctx.fill();
  } else {
    fillRR(ctx, -0.2, 0.92, 0.42, 0.62, 0.04, AC.blk, 'rgba(0,0,0,0.5)', 0.012);
    fillRR(ctx, -0.13, 1.53, 0.26, 0.29, 0.06, AC.blk);
    fillRR(ctx, 0.07, 1.6, 0.07, 0.14, 0.01, '#3c5566');
    for (const x of [-0.06, 0.03]) { fillRR(ctx, x, 0.08, 0.1, 0.38, 0.03, AC.blk); fillRR(ctx, x, 0.5, 0.11, 0.38, 0.03, AC.blk); }
  }
  ctx.restore();
}
for (const [id, kit, name, desc] of [
  ['dummy_armor', 'plate', 'Armored Dummy', 'Plate carrier and combat helmet. The plates stop rifle rounds up to 7.62 mm, the helmet and belly panel stop handgun rounds; arms, legs and face are open.'],
  ['dummy_heavy', 'heavy', 'Heavy Armor Dummy', 'Full assault suit: level IV torso, rifle-rated limb plates and a visored helmet. Only heavy rifles, AP rounds and explosives get through quickly.'],
]) {
  defItem({ id, name, desc, cat: 'people', bb: [-0.25, 0, 0.25, 1.8],
    spawn: (x, y, f) => { const d = new Dummy(x, Math.max(0.0, y), f ? -1 : 1); d.setArmor(kit); return d; },
    ghost(ctx, flip) { drawArmoredIcon(ctx, flip ? -1 : 1, kit); }, icon(ctx) { drawArmoredIcon(ctx, 1, kit); } });
}
