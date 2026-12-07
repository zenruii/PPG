'use strict';
/* ============================================================
   Body armour for dummies.
   Ratings are the impact energy (joules) a piece stops, with armour-piercing rounds counting
   ap² times their energy, following the NIJ protection levels:
     IIIA soft armour and light helmets ~1600 J: every handgun round up to .44 Magnum, buckshot
                                         pellets, shrapnel; not 5.7 mm AP, .50 AE or any rifle round
     rifle-resistant helmet             ~2600 J: also 5.56 and 7.62x39
     level III plate                    ~3700 J: rifle rounds up to 7.62x51 and 7.62x54R
     level IV plate                     ~6000 J: adds 7.92 Mauser; .338 Lapua and .50 BMG still go through
   Armour does not wear out. A stopped round leaves a strike mark, a bruise and some pain (blunt
   trauma behind the armour) but no wound. Hard pieces turn blades and arrows; soft armour turns
   most of a slash. Armour catches blast fragments and takes the worst of the overpressure.

   Kits:
     light   plate carrier (level III chest plates) and a high-cut helmet
     medium  rifle-rated helmet with ear covers and a mandible guard, level IV carrier with a soft
             belly panel, soft thigh protectors, hard knee and shin guards, armoured boots
     heavy   modelled on the real Russian assault kit: a Maska-1SCh titanium helmet with its slotted
             steel face shield (dark olive, white stripes over the crown), a 6B13-style olive-khaki
             vest with a high collar and groin flap, plus full limb armour: pauldrons, elbow cops,
             vambraces, armoured gloves, thigh plates, knee cops, greaves and armoured boots
   ============================================================ */

const ARMOR_KIND = {
  soft:   { label: 'soft armour', hard: false, blunt: 0.2, blast: 0.6 },
  plate:  { label: 'armour plate', hard: true, blunt: 0.1, blast: 0.3 },
  helmet: { label: 'helmet', hard: true, blunt: 0.25, blast: 0.4 },
  maska:  { label: 'helmet and face shield', hard: true, blunt: 0.18, blast: 0.3 },
  guard:  { label: 'limb armour', hard: true, blunt: 0.15, blast: 0.35 },
  boot:   { label: 'armoured boot', hard: true, blunt: 0.2, blast: 0.4 },
};
// part: [kind, rating (J), drawing style]
const ARMOR_KITS = {
  light: {
    head: ['helmet', 1600, 'hcHelmet'], chest: ['plate', 3700, 'lightCarrier'],
  },
  medium: {
    head: ['helmet', 2600, 'fcHelmet'], chest: ['plate', 6000, 'medCarrier'], abdomen: ['soft', 1600, 'medBelly'],
    thighF: ['soft', 1600, 'medThigh'], thighB: ['soft', 1600, 'medThigh'],
    shinF: ['guard', 3700, 'medShin'], shinB: ['guard', 3700, 'medShin'],
    footF: ['boot', 1600, 'medBoot'], footB: ['boot', 1600, 'medBoot'],
  },
  heavy: {
    head: ['maska', 3700, 'maska'], chest: ['plate', 6000, 'vest'], abdomen: ['plate', 6000, 'vestLow'],
    uarmF: ['guard', 6000, 'hvUarm'], uarmB: ['guard', 6000, 'hvUarm'], larmF: ['guard', 6000, 'hvLarm'], larmB: ['guard', 6000, 'hvLarm'],
    thighF: ['guard', 6000, 'hvThigh'], thighB: ['guard', 6000, 'hvThigh'], shinF: ['guard', 6000, 'hvShin'], shinB: ['guard', 6000, 'hvShin'],
    footF: ['boot', 3700, 'hvBoot'], footB: ['boot', 3700, 'hvBoot'],
  },
};
// how long a nearby blast knocks the wearer out (no armour: 1.5 s)
const ARMOR_BLAST_KO = { light: 1.1, medium: 0.6, heavy: 0 };
const armorHard = (p) => !!(p && p.armor && ARMOR_KIND[p.armor.kind].hard);

Dummy.prototype.setArmor = function (kit) {
  this.armorKit = kit;
  this.blastKO = ARMOR_BLAST_KO[kit];
  for (const p of this.partList) p.armor = null;
  const K = ARMOR_KITS[kit] || {};
  for (const n in K) { const [kind, r, style] = K[n]; if (this.parts[n]) this.parts[n].armor = { kind, r, style, marks: [] }; }
};

/* open helmets leave the face uncovered (the medium helmet's mandible guard covers the jaw) */
function armorCovers(ent, p, a, lp) {
  if (a.kind !== 'helmet') return true;
  if (lp.y > 0.05 || lp.x * ent.f < -0.02) return true;
  return a.style === 'fcHelmet' && lp.y < -0.045;
}
function armorMark(a, lp, r) {
  a.marks.push({ x: lp.x, y: lp.y, r });
  if (a.marks.length > 14) a.marks.shift();
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/* called by Combat.fireBullet for a hit on a part that wears armour:
   { stop: true } if the round is stopped, { mul } (damage multiplier) if it gets through, null if it missed the armour */
function armorBullet(ent, p, h, dir, o, dmg) {
  const a = p.armor;
  if (!a) return null;
  const lp = p.body.getLocalPoint(h.p);
  if (!armorCovers(ent, p, a, lp)) return null;
  const base = o.threat || (o.dmg / 1.1) ** 2;
  const threat = base * (dmg / o.dmg) ** 2;            // a round that already went through something has less left
  const K = ARMOR_KIND[a.kind];
  if (threat <= a.r) {
    armorMark(a, lp, 0.008 + 0.003 * Math.sqrt(o.caliber || 1));
    ent.armorStop(p, h.p, h.n, dmg, K, threat);
    return { stop: true };
  }
  armorMark(a, lp, 0.006);
  if (K.hard) sparks(h.p.x, h.p.y, h.n.x, h.n.y, 4);
  return { mul: clamp(1.4 - a.r / threat, 0.5, 1) };       // only just defeated: the round loses about half its punch
}

Dummy.prototype.armorStop = function (p, pt, n, dmg, K, threat = 0) {
  this.hurt(p, dmg * K.blunt, 'armor');
  if (dmg > 14) this.addBruise(p, pt, clamp(dmg / 90, 0.1, 0.6));
  // only a full-power rifle round ringing the helmet stuns; handgun-class rounds just sting
  if (p.n === 'head' && threat > 3000) { this.koTimer = Math.max(this.koTimer, Math.min(2.5, threat / 2500)); this.log('Concussion'); }
  if (K.hard) { sparks(pt.x, pt.y, n.x, n.y, 7); Sound.play('hit_plate', 0.7, 0.04, pt.x); }
  else { smoke(pt.x, pt.y, 2, 0.03, 'rgba(120,108,84,', 0.4, n.x * 0.3, n.y * 0.3); Sound.play('hit_soft', 0.7, 0.03, pt.x); }
  this.log('Round stopped by ' + K.label + ' · ' + p.label);
};

/* a blade or arrow tip that meets hard armour glances off with a clank */
function armorGlance(ent, p, pt, nrm, force) {
  armorMark(p.armor, p.body.getLocalPoint(pt), 0.005);
  sparks(pt.x, pt.y, -nrm.x, -nrm.y, 6);
  Sound.play('metal', 0.6, 0.05);
  ent.hurt(p, force * 0.08, 'blunt');
}

/* blasts: the armour catches the fragments (no peppering wounds) and takes most of the overpressure,
   so bones, limbs and the head are far safer; blows to hard armour land softer */
(function () {
  const blastHit = Dummy.prototype.blastHit;
  Dummy.prototype.blastHit = function (p, dmg, k, o) {
    const a = p.armor;
    if (!a) return blastHit.call(this, p, dmg, k, o);
    const K = ARMOR_KIND[a.kind], m = K.blast;
    this.hurt(p, dmg * m, 'blast');
    if (k > 0.12) this.addSoot(p, null, Math.min(1, k * 1.3));
    this.addBruise(p, null, k * 0.9 * m);
    const c = p.body.getPosition();
    for (let i = 0, n = Math.round(k * 4); i < n; i++) { const an = rand(0, TAU); armorMark(a, p.body.getLocalPoint(v2(c.x + Math.cos(an) * 0.08, c.y + Math.sin(an) * 0.08)), 0.005); }
    if (p.n === 'head') this.koTimer = Math.max(this.koTimer, k * 12 * m);
    if (k > 0.5 && (p.kind === 'arm' || p.kind === 'leg') && Math.random() < k * 0.6 * m) this.breakBone(p, k * m);
    if (k > 0.85 && p.d.sever && dmg * m > p.d.sever * 1.2 && Math.random() < 0.3) this.sever(p);
    if (o.fire && Math.random() < k * 0.35) this.ignitePart(p, rand(3, 6));
    if (k > 0.2) this.log('Blast absorbed by ' + K.label + ' · ' + p.label);
  };
  const impact = Dummy.prototype.impact;
  Dummy.prototype.impact = function (p, eff, dv, J, other, pt) {
    if (armorHard(p)) eff *= 0.8;
    return impact.call(this, p, eff, dv, J, other, pt);
  };
})();

/* ---------------- drawing (part-local coordinates, f = facing) ---------------- */
const AC = {
  coy: '#7d6c4e', coyD: '#5e5039', web: '#4f4331',
  rg: '#555a44', rgD: '#3e4232', rgW: '#33372a', pad: '#26282a', brown: '#4a3b2c',
  ol: '#45483a', olD: '#33352b', olL: '#5b5f4c', khaki: '#7b7957', khakiD: '#5d5c41', stripe: '#e6e4dc',
  blk: '#222427', steel: '#8b9198',
};
function armorPath(ctx, pts) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
function armorFill(ctx, fill, stroke = 'rgba(0,0,0,0.55)', lw = 0.007) { ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }
const ash = (ctx, y0, y1, base, k = 0.2) => vol(ctx, y0, y1, base, k);
const rr = (ctx, x0, y0, x1, y1, r, fill, stroke = 'rgba(0,0,0,0.55)', lw = 0.007) => fillRR(ctx, Math.min(x0, x1), y0, Math.abs(x1 - x0), y1 - y0, r, fill, stroke, lw);
const bolt = (ctx, x, y, r = 0.008) => fillCircle(ctx, x, y, r, AC.steel, 'rgba(0,0,0,0.5)', 0.003);

const ARMOR_DRAW = {
  /* ---------- light: high-cut helmet, slick plate carrier ---------- */
  hcHelmet(ctx, f) {
    ctx.beginPath();
    ctx.moveTo(-f * 0.118, -0.05);
    ctx.quadraticCurveTo(-f * 0.135, 0.13, -f * 0.01, 0.15);
    ctx.quadraticCurveTo(f * 0.11, 0.15, f * 0.124, 0.062);
    ctx.lineTo(f * 0.126, 0.052);
    ctx.quadraticCurveTo(f * 0.02, 0.046, -f * 0.05, -0.012);
    ctx.lineTo(-f * 0.08, -0.054);
    ctx.closePath();
    armorFill(ctx, ash(ctx, -0.05, 0.15, AC.coy, 0.22));
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.006;
    ctx.beginPath(); ctx.moveTo(-f * 0.07, 0.05); ctx.quadraticCurveTo(0, 0.075, f * 0.07, 0.07); ctx.stroke();
    rr(ctx, f * 0.055, 0.118, f * 0.09, 0.138, 0.005, AC.coyD, 'rgba(0,0,0,0.5)', 0.004);   // NVG shroud
    line(ctx, -f * 0.045, -0.012, f * 0.045, -0.118, 'rgba(25,22,18,0.85)', 0.007);         // chin strap
  },
  lightCarrier(ctx, f) {
    // front and back plate bags on shoulder straps, open at the sides
    rr(ctx, -0.07, 0.11, 0.07, 0.18, 0.02, AC.coyD, 'rgba(0,0,0,0.5)', 0.006);
    for (const s of [1, -1]) {
      const x0 = s * f * 0.215, x1 = s * f * 0.1;
      rr(ctx, x0, -0.11, x1, 0.13, 0.025, ash(ctx, -0.11, 0.13, AC.coy, 0.22));
      for (let y = -0.08; y < 0.1; y += 0.032) line(ctx, x0 - s * f * 0.005, y, x1 + s * f * 0.01, y, AC.web, 0.008);
    }
    line(ctx, -f * 0.1, -0.08, f * 0.1, -0.08, AC.web, 0.014);                                // side strap
    rr(ctx, f * 0.21, -0.1, f * 0.25, 0.0, 0.01, ash(ctx, -0.1, 0.0, AC.coy, 0.25), 'rgba(0,0,0,0.55)', 0.006);   // mag pouch
  },

  /* ---------- medium: full-cut helmet, heavier carrier, leg and foot armour ---------- */
  fcHelmet(ctx, f) {
    ctx.beginPath();
    ctx.moveTo(-f * 0.122, -0.075);
    ctx.quadraticCurveTo(-f * 0.14, 0.135, -f * 0.01, 0.155);
    ctx.quadraticCurveTo(f * 0.115, 0.155, f * 0.128, 0.06);
    ctx.lineTo(f * 0.13, 0.05);
    ctx.quadraticCurveTo(f * 0.03, 0.046, -f * 0.02, 0.0);
    ctx.lineTo(-f * 0.03, -0.075);
    ctx.closePath();
    armorFill(ctx, ash(ctx, -0.075, 0.155, AC.rg, 0.22));
    // ear cover with the headset cup, and the mandible guard across the jaw
    ctx.beginPath(); ctx.ellipse(-f * 0.035, -0.005, 0.045, 0.055, 0, 0, TAU); armorFill(ctx, ash(ctx, -0.06, 0.05, AC.pad, 0.25));
    armorPath(ctx, [[-f * 0.02, -0.04], [f * 0.09, -0.06], [f * 0.125, -0.085], [f * 0.12, -0.115], [f * 0.06, -0.13], [-f * 0.03, -0.1]]);
    armorFill(ctx, ash(ctx, -0.13, -0.04, AC.rgD, 0.25));
    for (const x of [0.03, 0.06, 0.09]) line(ctx, f * x, -0.07, f * (x + 0.005), -0.115, 'rgba(0,0,0,0.4)', 0.004);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.006;
    ctx.beginPath(); ctx.moveTo(-f * 0.08, 0.06); ctx.quadraticCurveTo(0, 0.085, f * 0.08, 0.075); ctx.stroke();
    rr(ctx, f * 0.055, 0.122, f * 0.092, 0.142, 0.005, AC.rgD, 'rgba(0,0,0,0.5)', 0.004);
  },
  medCarrier(ctx, f) {
    rr(ctx, -0.08, 0.11, 0.08, 0.185, 0.02, AC.rgD, 'rgba(0,0,0,0.5)', 0.006);
    armorPath(ctx, [[-f * 0.21, -0.17], [f * 0.22, -0.17], [f * 0.23, 0.08], [f * 0.195, 0.14], [f * 0.08, 0.14], [f * 0.05, 0.1],
      [-f * 0.06, 0.1], [-f * 0.09, 0.14], [-f * 0.195, 0.14], [-f * 0.22, 0.08]]);
    armorFill(ctx, ash(ctx, -0.17, 0.14, AC.rg, 0.2));
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(-f * 0.12, -0.165, f * 0.21, 0.24);
    for (let y = -0.14; y < 0.08; y += 0.03) { line(ctx, f * 0.13, y, f * 0.215, y, AC.rgW, 0.009); line(ctx, -f * 0.13, y, -f * 0.205, y, AC.rgW, 0.009); }
    // triple mag pouch, a radio pouch on the back, shoulder pad
    rr(ctx, f * 0.215, -0.16, f * 0.27, -0.03, 0.012, ash(ctx, -0.16, -0.03, AC.rg, 0.25));
    rr(ctx, f * 0.212, -0.05, f * 0.274, -0.02, 0.008, AC.rgD, 'rgba(0,0,0,0.5)', 0.005);
    rr(ctx, -f * 0.21, -0.02, -f * 0.255, 0.1, 0.012, ash(ctx, -0.02, 0.1, AC.rgD, 0.25));
    line(ctx, -f * 0.235, 0.1, -f * 0.24, 0.2, '#1c1d1e', 0.006);                           // radio antenna
  },
  medBelly(ctx, f, p) {
    const d = p.d;
    rr(ctx, -d.hw - 0.018, -0.07, d.hw + 0.018, d.hh + 0.01, 0.02, ash(ctx, -0.07, d.hh, AC.rg, 0.18));
    for (const y of [-0.04, -0.005, 0.03, 0.065]) line(ctx, -d.hw - 0.01, y, d.hw + 0.01, y, AC.rgW, 0.008);
    rr(ctx, f * (d.hw + 0.005), -0.05, f * (d.hw + 0.05), 0.03, 0.01, ash(ctx, -0.05, 0.03, AC.rg, 0.25));
    rr(ctx, -d.hw - 0.012, -0.11, d.hw + 0.012, -0.075, 0.008, '#26241f', 'rgba(0,0,0,0.6)', 0.005);    // belt
  },
  medThigh(ctx, f, p) {
    // quilted soft protector strapped round the thigh
    const d = p.d;
    rr(ctx, -d.hw - 0.012, -d.hh + 0.04, d.hw + 0.014, d.hh - 0.01, 0.025, ash(ctx, -d.hh, d.hh, AC.rg, 0.18));
    for (let y = -d.hh + 0.08; y < d.hh - 0.03; y += 0.05) line(ctx, -d.hw - 0.008, y, d.hw + 0.01, y, 'rgba(0,0,0,0.25)', 0.005);
    for (const y of [d.hh - 0.06, -d.hh + 0.08]) line(ctx, -d.hw - 0.014, y, d.hw + 0.016, y, AC.rgW, 0.012);
  },
  medShin(ctx, f, p) {
    const d = p.d;
    rr(ctx, f * -0.01, -d.hh + 0.04, f * (d.hw + 0.018), d.hh - 0.06, 0.02, ash(ctx, -d.hh, d.hh, AC.rgD, 0.25));
    line(ctx, f * (d.hw + 0.006), -d.hh + 0.06, f * (d.hw + 0.006), d.hh - 0.08, 'rgba(255,255,255,0.1)', 0.006);
    ctx.beginPath(); ctx.ellipse(f * 0.03, d.hh - 0.02, 0.06, 0.05, 0, 0, TAU);                     // hard knee pad
    armorFill(ctx, ash(ctx, d.hh - 0.07, d.hh + 0.03, AC.pad, 0.3));
    line(ctx, -d.hw, d.hh - 0.045, d.hw, d.hh - 0.045, '#1a1b1c', 0.01);
  },
  medBoot(ctx, f, p) {
    const d = p.d;
    rr(ctx, -d.hw - 0.008, -d.hh - 0.006, d.hw + 0.006, d.hh + 0.012, 0.012, ash(ctx, -d.hh, d.hh, AC.brown, 0.2));
    rr(ctx, -d.hw - 0.01, -d.hh - 0.012, d.hw + 0.008, -d.hh + 0.008, 0.006, '#1d1b19', null);         // sole
    rr(ctx, f * (d.hw - 0.05), -d.hh, f * (d.hw + 0.006), d.hh + 0.008, 0.012, ash(ctx, -d.hh, d.hh, '#2f2a24', 0.3));   // toe cap
    rr(ctx, -f * 0.09, d.hh - 0.01, f * 0.0, d.hh + 0.06, 0.01, ash(ctx, d.hh, d.hh + 0.06, AC.brown, 0.2));          // ankle cuff
  },

  /* ---------- heavy: Maska-1SCh helmet and face shield, 6B13-style vest, full limb armour ---------- */
  maska(ctx, f) {
    // titanium shell: deep sides over the ears, dark olive, three white stripes running over the crown
    ctx.beginPath();
    ctx.moveTo(-f * 0.126, -0.085);
    ctx.quadraticCurveTo(-f * 0.15, 0.14, -f * 0.01, 0.165);
    ctx.quadraticCurveTo(f * 0.12, 0.165, f * 0.132, 0.07);
    ctx.lineTo(f * 0.03, 0.06);
    ctx.lineTo(f * 0.0, -0.085);
    ctx.closePath();
    armorFill(ctx, ash(ctx, -0.085, 0.165, AC.ol, 0.25));
    ctx.save(); ctx.clip();
    ctx.strokeStyle = AC.stripe; ctx.lineWidth = 0.0075;
    for (let i = 0; i < 3; i++) {            // seen from the side they follow the top of the dome
      const o = 0.006 + i * 0.011;
      ctx.beginPath(); ctx.moveTo(-f * (0.15 - o * 0.6), 0.02); ctx.quadraticCurveTo(-f * (0.145 - o), 0.15 - o, -f * 0.01, 0.165 - o);
      ctx.quadraticCurveTo(f * (0.12 - o), 0.165 - o, f * (0.134 - o * 0.5), 0.08); ctx.stroke();
    }
    ctx.restore();
    // the slotted steel face shield: wraps round the front of the face from brow to chin,
    // hinged at the temples
    armorPath(ctx, [[f * 0.025, 0.095], [f * 0.11, 0.108], [f * 0.158, 0.1], [f * 0.166, -0.02], [f * 0.156, -0.135], [f * 0.09, -0.14], [f * 0.03, -0.12], [f * 0.018, -0.02]]);
    armorFill(ctx, ash(ctx, -0.14, 0.108, AC.olD, 0.28), '#121310', 0.008);
    line(ctx, f * 0.11, 0.104, f * 0.155, -0.135, 'rgba(255,255,255,0.08)', 0.006);       // the bend where the shield turns to face forward
    line(ctx, f * 0.162, 0.095, f * 0.166, -0.125, AC.stripe, 0.008);                      // stripe down the front
    rr(ctx, f * 0.045, 0.02, f * 0.168, 0.042, 0.006, '#050505', null);                     // eye slot
    for (const y of [-0.035, -0.06]) rr(ctx, f * 0.1, y, f * 0.168, y + 0.008, 0.003, '#050505', null);   // breathing slots
    bolt(ctx, f * 0.035, 0.07, 0.011); bolt(ctx, f * 0.035, -0.09, 0.008);
  },
  vest(ctx, f) {
    // olive-khaki assault vest: front and back panels with bound edges, collar standing up behind the head
    armorPath(ctx, [[-f * 0.215, -0.175], [f * 0.225, -0.175], [f * 0.235, 0.11], [f * 0.18, 0.165], [-f * 0.17, 0.165], [-f * 0.225, 0.11]]);
    armorFill(ctx, ash(ctx, -0.175, 0.165, AC.khaki, 0.2), 'rgba(0,0,0,0.6)');
    ctx.strokeStyle = AC.khakiD; ctx.lineWidth = 0.012; ctx.stroke();                      // binding
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(-f * 0.11, -0.17, f * 0.2, 0.3);
    rr(ctx, f * 0.13, -0.15, f * 0.215, 0.12, 0.02, 'rgba(0,0,0,0)', 'rgba(40,38,25,0.5)', 0.005);   // plate pocket
    // high collar around the neck
    armorPath(ctx, [[-f * 0.17, 0.15], [-f * 0.15, 0.245], [-f * 0.06, 0.255], [-f * 0.03, 0.17]]);
    armorFill(ctx, ash(ctx, 0.15, 0.255, AC.khaki, 0.25));
    armorPath(ctx, [[f * 0.07, 0.15], [f * 0.09, 0.215], [f * 0.16, 0.2], [f * 0.18, 0.15]]);
    armorFill(ctx, ash(ctx, 0.15, 0.215, AC.khaki, 0.25));
    for (const y of [-0.1, 0.0]) { line(ctx, f * 0.1, y, -f * 0.1, y + 0.01, '#3a3926', 0.012); bolt(ctx, f * 0.1, y, 0.006); }   // side straps
  },
  vestLow(ctx, f, p) {
    const d = p.d;
    rr(ctx, -d.hw - 0.022, -d.hh + 0.02, d.hw + 0.028, d.hh + 0.01, 0.025, ash(ctx, -d.hh, d.hh, AC.khaki, 0.2), 'rgba(0,0,0,0.6)');
    // groin flap hanging at the front
    armorPath(ctx, [[f * 0.02, -d.hh + 0.03], [f * (d.hw + 0.03), -d.hh + 0.03], [f * (d.hw + 0.02), -d.hh - 0.07], [f * 0.06, -d.hh - 0.09]]);
    armorFill(ctx, ash(ctx, -d.hh - 0.09, -d.hh + 0.03, AC.khaki, 0.25));
    line(ctx, -d.hw - 0.015, -0.02, d.hw + 0.02, -0.02, AC.khakiD, 0.01);
  },
  hvUarm(ctx, f, p) {
    const d = p.d;
    rr(ctx, -d.hw - 0.014, -d.hh + 0.03, d.hw + 0.014, d.hh - 0.02, 0.025, ash(ctx, -d.hh, d.hh, AC.ol, 0.22));
    ctx.beginPath(); ctx.ellipse(0, d.hh - 0.01, d.hw + 0.04, 0.07, 0, 0, TAU);              // pauldron
    armorFill(ctx, ash(ctx, d.hh - 0.08, d.hh + 0.06, AC.ol, 0.3));
    line(ctx, -d.hw - 0.03, d.hh - 0.03, d.hw + 0.03, d.hh - 0.03, 'rgba(0,0,0,0.35)', 0.005);
    ctx.beginPath(); ctx.ellipse(0, -d.hh + 0.005, d.hw + 0.02, 0.04, 0, 0, TAU);            // elbow cop
    armorFill(ctx, ash(ctx, -d.hh - 0.04, -d.hh + 0.045, AC.olL, 0.3));
    bolt(ctx, 0, -d.hh + 0.005, 0.008);
  },
  hvLarm(ctx, f, p) {
    const d = p.d;
    ctx.beginPath(); ctx.ellipse(0, d.hh - 0.01, d.hw + 0.02, 0.04, 0, 0, TAU);              // elbow cop, overlapping the upper arm's
    armorFill(ctx, ash(ctx, d.hh - 0.05, d.hh + 0.03, AC.olL, 0.3));
    rr(ctx, -d.hw - 0.012, -d.hh + 0.09, d.hw + 0.014, d.hh - 0.04, 0.02, ash(ctx, -d.hh, d.hh, AC.ol, 0.22));   // vambrace
    line(ctx, f * d.hw * 0.7, -d.hh + 0.1, f * d.hw * 0.7, d.hh - 0.05, 'rgba(255,255,255,0.1)', 0.006);
    // armoured glove: black leather with a plated back and knuckle guard
    rr(ctx, -d.hw - 0.01, -d.hh - 0.006, d.hw + 0.01, -d.hh + 0.095, 0.018, ash(ctx, -d.hh, -d.hh + 0.09, AC.blk, 0.25));
    rr(ctx, f * 0.0, -d.hh + 0.005, f * (d.hw + 0.014), -d.hh + 0.075, 0.012, ash(ctx, -d.hh, -d.hh + 0.07, AC.olD, 0.3));
    for (const y of [-d.hh + 0.025, -d.hh + 0.05]) line(ctx, f * 0.005, y, f * (d.hw + 0.01), y, 'rgba(0,0,0,0.45)', 0.004);
  },
  hvThigh(ctx, f, p) {
    const d = p.d;
    rr(ctx, -d.hw - 0.014, -d.hh + 0.02, d.hw + 0.016, d.hh - 0.01, 0.03, ash(ctx, -d.hh, d.hh, AC.ol, 0.22));
    line(ctx, f * d.hw * 0.6, -d.hh + 0.05, f * d.hw * 0.6, d.hh - 0.04, 'rgba(255,255,255,0.09)', 0.007);
    for (const y of [d.hh - 0.05, -d.hh + 0.06]) bolt(ctx, -f * d.hw * 0.5, y);
    for (const y of [d.hh - 0.08, -d.hh + 0.1]) line(ctx, -d.hw - 0.016, y, -d.hw * 0.2, y, AC.olD, 0.012);   // straps
  },
  hvShin(ctx, f, p) {
    const d = p.d;
    rr(ctx, -d.hw - 0.012, -d.hh + 0.04, d.hw + 0.018, d.hh - 0.02, 0.025, ash(ctx, -d.hh, d.hh, AC.ol, 0.22));     // greave
    line(ctx, f * d.hw * 0.6, -d.hh + 0.06, f * d.hw * 0.6, d.hh - 0.06, 'rgba(255,255,255,0.09)', 0.007);
    ctx.beginPath(); ctx.ellipse(f * 0.02, d.hh - 0.005, 0.072, 0.056, 0, 0, TAU);                 // knee cop
    armorFill(ctx, ash(ctx, d.hh - 0.06, d.hh + 0.05, AC.olL, 0.3));
    bolt(ctx, f * 0.02, d.hh - 0.005, 0.009);
  },
  hvBoot(ctx, f, p) {
    const d = p.d;
    rr(ctx, -d.hw - 0.01, -d.hh - 0.008, d.hw + 0.008, d.hh + 0.014, 0.012, ash(ctx, -d.hh, d.hh, AC.blk, 0.2));
    rr(ctx, -d.hw - 0.012, -d.hh - 0.014, d.hw + 0.01, -d.hh + 0.008, 0.006, '#101112', null);
    // steel toe cap, metatarsal plate and ankle guard
    rr(ctx, f * (d.hw - 0.055), -d.hh, f * (d.hw + 0.01), d.hh + 0.01, 0.014, ash(ctx, -d.hh, d.hh, AC.olL, 0.35));
    rr(ctx, f * (d.hw - 0.12), d.hh - 0.012, f * (d.hw - 0.05), d.hh + 0.018, 0.008, ash(ctx, d.hh - 0.01, d.hh + 0.02, AC.ol, 0.3));
    rr(ctx, -f * 0.1, d.hh - 0.006, f * 0.01, d.hh + 0.07, 0.012, ash(ctx, d.hh, d.hh + 0.07, AC.ol, 0.25));
    bolt(ctx, -f * 0.045, d.hh + 0.032, 0.007);
  },
};

Dummy.prototype.drawArmor = function (ctx, p) {
  const a = p.armor;
  if (!a) return;
  const b = p.body, pos = b.getPosition(), f = this.f;
  ctx.save();
  ctx.translate(pos.x, pos.y); ctx.rotate(b.getAngle());
  ARMOR_DRAW[a.style](ctx, f, p);
  // strike marks: lead splashes on hard armour, torn fabric on soft
  const hard = ARMOR_KIND[a.kind].hard;
  for (const m of a.marks) {
    if (hard) { fillCircle(ctx, m.x, m.y, m.r, 'rgba(190,195,200,0.85)', 'rgba(0,0,0,0.5)', 0.003); fillCircle(ctx, m.x, m.y, m.r * 0.4, 'rgba(60,62,66,0.9)'); }
    else fillCircle(ctx, m.x, m.y, m.r * 0.9, 'rgba(25,20,14,0.9)', 'rgba(205,190,150,0.5)', 0.003);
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
  const helm = (col) => { ctx.beginPath(); ctx.moveTo(-0.12, 1.6); ctx.quadraticCurveTo(-0.13, 1.81, 0.0, 1.82); ctx.quadraticCurveTo(0.12, 1.81, 0.125, 1.72); ctx.lineTo(-0.04, 1.67); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); };
  if (kit === 'light') {
    fillRR(ctx, 0.1, 1.24, 0.11, 0.26, 0.02, AC.coy); fillRR(ctx, -0.2, 1.24, 0.1, 0.26, 0.02, AC.coy);
    helm(AC.coy);
  } else if (kit === 'medium') {
    fillRR(ctx, -0.2, 1.2, 0.42, 0.32, 0.03, AC.rg); fillRR(ctx, -0.17, 0.98, 0.34, 0.15, 0.02, AC.rg);
    helm(AC.rg);
    for (const x of [-0.06, 0.02]) { fillRR(ctx, x, 0.55, 0.09, 0.32, 0.02, AC.rg); fillRR(ctx, x + 0.02, 0.12, 0.08, 0.3, 0.02, AC.rgD); }
    fillRR(ctx, -0.08, 0.0, 0.29, 0.085, 0.01, AC.brown);
  } else {
    fillRR(ctx, -0.21, 0.88, 0.44, 0.66, 0.04, AC.khaki);
    fillRR(ctx, -0.13, 1.52, 0.26, 0.31, 0.07, AC.ol);
    fillRR(ctx, 0.1, 1.53, 0.06, 0.24, 0.01, AC.olD);
    for (const x of [-0.06, -0.01, 0.04]) fillRR(ctx, x, 1.74, 0.012, 0.08, 0.004, AC.stripe);
    for (const x of [-0.07, 0.02]) { fillRR(ctx, x, 0.08, 0.1, 0.4, 0.03, AC.ol); fillRR(ctx, x, 0.5, 0.11, 0.38, 0.03, AC.ol); }
    fillRR(ctx, -0.08, 0.0, 0.3, 0.09, 0.01, AC.blk);
  }
  ctx.restore();
}
for (const [id, kit, name, desc] of [
  ['dummy_light', 'light', 'Light Armor Dummy', 'Plate carrier and high-cut helmet. The chest plates stop rifle rounds up to 7.62 mm; the helmet stops handgun rounds. Face, belly and limbs are open.'],
  ['dummy_medium', 'medium', 'Medium Armor Dummy', 'Rifle-rated helmet with a mandible guard, a level IV carrier, soft thigh protectors, hard knee and shin guards and armoured boots. Arms and the eye line are open.'],
  ['dummy_heavy', 'heavy', 'Heavy Armor Dummy', 'Russian-style assault kit: titanium helmet with a slotted steel face shield, a high-collared assault vest, and armour on every limb, down to armoured gloves and boots. Only heavy rifles and explosives hurt it.'],
]) {
  defItem({ id, name, desc, cat: 'people', bb: [-0.25, 0, 0.25, 1.85],
    spawn: (x, y, f) => { const d = new Dummy(x, Math.max(groundY(x), y), f ? 1 : -1); d.setArmor(kit); return d; },
    ghost(ctx, flip) { drawArmoredIcon(ctx, flip ? 1 : -1, kit); }, icon(ctx) { drawArmoredIcon(ctx, 1, kit); } });
}
