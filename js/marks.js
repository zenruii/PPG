'use strict';
/* ============================================================
   Detailed damage marks on dummies
   - bruises placed where the hit landed, uneven, always purple: bright violet when fresh, deepening with age
   - fractures: swelling, a crease and sometimes bone breaking the skin
   - bleeding wounds: blood trickles downward and soaks the skin around them
   - burns by degree: reddening, blisters, then charred and cracked (glowing while alight)
   - soot and peppering from blasts
   All positions are stored in the body part's local coordinates.
   ============================================================ */
const MarkSprites = {};
function blobSprite(rgb) {
  if (MarkSprites[rgb]) return MarkSprites[rgb];
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  gr.addColorStop(0, `rgba(${rgb},0.95)`); gr.addColorStop(0.45, `rgba(${rgb},0.7)`);
  gr.addColorStop(0.8, `rgba(${rgb},0.2)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
  MarkSprites[rgb] = c;
  return c;
}
function blob(ctx, x, y, rx, ry, rgb, a, ang = 0) {
  if (a <= 0.01 || rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  if (ang) ctx.rotate(ang);
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(blobSprite(rgb), -rx, -ry, rx * 2, ry * 2);
  ctx.restore();
}
function burnCracks(ctx, bn, col) {
  ctx.strokeStyle = col; ctx.lineWidth = 0.004;
  for (let i = 0; i < 3; i++) {
    const a0 = bn.seed + i * 2.1;
    ctx.beginPath(); ctx.moveTo(bn.lx, bn.ly);
    ctx.lineTo(bn.lx + Math.cos(a0) * bn.r * 0.5, bn.ly + Math.sin(a0) * bn.r * 0.5);
    ctx.lineTo(bn.lx + Math.cos(a0 + 0.4) * bn.r * 0.9, bn.ly + Math.sin(a0 + 0.4) * bn.r * 0.9);
    ctx.stroke();
  }
}
/* render a part's burn layer once into an offscreen image sized to the part and the zoom,
   and reuse it until the burns change or the zoom moves a lot */
function drawCachedLayer(ctx, p, dm) {
  const d = p.d, hw = (d.hw || d.r) + 0.01, hh = (d.hh || d.r) + 0.02;
  const S = Math.min(768, Math.max(96, Math.round(Cam.z * (R.dpr || 1) * 1.5 / 48) * 48));
  let sig = S + '|';
  for (const bn of p.burns || []) sig += Math.round(bn.deg * 12) + ',';
  sig += '|' + (p.soot ? p.soot.length : 0) + '|' + (p.burns && p.burns.length ? p.burns[0].seed : 0);
  let c = p.burnCache;
  if (!c || c.sig !== sig) {
    const w = Math.ceil(hw * 2 * S), h = Math.ceil(hh * 2 * S);
    const cv = (c && c.cv) || document.createElement('canvas');
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    g.setTransform(S, 0, 0, S, hw * S, hh * S);
    dm.drawBurnLayer(g, p);
    c = p.burnCache = { cv, sig };
  }
  ctx.drawImage(c.cv, -hw, -hh, hw * 2, hh * 2);
}
/* bruise colour by age in seconds (sped up from days to keep it visible in play) */
const BRUISE_STAGES = [[0, '150,64,170'], [6, '120,48,150'], [25, '96,44,128'], [80, '84,48,112']];
function bruiseColors(age) {
  for (let i = BRUISE_STAGES.length - 1; i >= 0; i--) {
    if (age < BRUISE_STAGES[i][0]) continue;
    const n = BRUISE_STAGES[i + 1];
    if (!n) return [BRUISE_STAGES[i][1], null, 0];
    return [BRUISE_STAGES[i][1], n[1], (age - BRUISE_STAGES[i][0]) / (n[0] - BRUISE_STAGES[i][0])];
  }
  return [BRUISE_STAGES[0][1], null, 0];
}
const hash = (s, i) => { const x = Math.sin(s * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };

Object.assign(Dummy.prototype, {
  /* world point → this part's local coords, kept inside the part */
  localOn(p, wp) {
    const d = p.d;
    let lx, ly;
    if (wp) { const l = p.body.getLocalPoint(v2(wp.x, wp.y)); lx = l.x; ly = l.y; }
    else { lx = rand(-d.hw, d.hw) * 0.6; ly = rand(-d.hh, d.hh) * 0.6; }
    return [clamp(lx, -d.hw * 0.92, d.hw * 0.92), clamp(ly, -d.hh * 0.92, d.hh * 0.92)];
  },

  addBruise(p, wp, sev) {
    if (p.body._dead) return null;
    p.bruises = p.bruises || [];
    const [lx, ly] = this.localOn(p, wp);
    const big = Math.max(p.d.hw, p.d.hh);
    const r = clamp(0.04 + sev * 0.08, 0.04, big * 1.1);
    for (const b of p.bruises) {
      if (Math.hypot(b.lx - lx, b.ly - ly) < (b.r + r) * 0.5) {
        b.sev = Math.min(1, b.sev + sev * 0.6);
        b.r = Math.min(Math.max(b.r, r) * 1.1, big);
        if (sev > 0.3) b.t = Math.max(b.t, G.time - 2); // a fresh blow reddens it again
        return b;
      }
    }
    const b = { lx, ly, r, sev: clamp(sev, 0.1, 1), t: G.time, seed: Math.random() * 100, ang: rand(-0.6, 0.6) };
    p.bruises.push(b);
    if (p.bruises.length > 7) p.bruises.shift();
    if (sev > 0.45) this.log('Bruised · ' + p.label);
    return b;
  },

  addSoot(p, wp, sev) {
    p.soot = p.soot || [];
    const [lx, ly] = this.localOn(p, wp);
    p.soot.push({ lx, ly, r: 0.03 + sev * 0.06, sev, seed: Math.random() * 100 });
    if (p.soot.length > 5) p.soot.shift();
  },

  addBurn(p, wp, deg, r) {
    p.burns = p.burns || [];
    const [lx, ly] = this.localOn(p, wp);
    for (const b of p.burns) if (Math.hypot(b.lx - lx, b.ly - ly) < b.r) { b.deg = Math.min(3, Math.max(b.deg, deg)); return b; }
    const b = { lx, ly, r: r || rand(0.03, 0.055), deg, seed: Math.random() * 100, logged: 0 };
    p.burns.push(b);
    if (p.burns.length > 7) p.burns.shift();
    return b;
  },

  /* called every step a part is on fire */
  burnMark(p, dt) {
    p.burns = p.burns || [];
    if (p.burns.length < 6 && Math.random() < dt * 1.4) this.addBurn(p, null, 0.15);
    for (const b of p.burns) {
      b.deg = Math.min(3, b.deg + dt * 0.24);
      const lvl = Math.floor(b.deg);
      if (lvl >= 2 && b.logged < 2) { b.logged = 2; this.log('Second-degree burns · ' + p.label); }
      if (lvl >= 3 && b.logged < 3) { b.logged = 3; this.log('Third-degree burns · ' + p.label); }
    }
  },

  addFracture(p, sev) {
    const d = p.d;
    p.fracture = { ly: rand(-0.35, 0.35) * d.hh, side: Math.random() < 0.5 ? -1 : 1, compound: false, t: G.time };
    const wp = p.body.getWorldPoint(v2(0, p.fracture.ly));
    this.addBruise(p, wp, 0.7);
    if ((p.kind === 'arm' || p.kind === 'leg') && sev > 0.6 && Math.random() < 0.55) {
      p.fracture.compound = true;
      const ex = p.body.getWorldPoint(v2(p.fracture.side * d.hw, p.fracture.ly));
      const n = p.body.getWorldVector(v2(p.fracture.side, 0));
      this.addWound(p, ex, n, 0.022, 1.4, 'compound');
      bloodSpray(ex.x, ex.y, n.x, n.y, 10, 2.2, 0.6);
      this.log('Compound fracture · ' + p.label);
    }
  },

  /* bleeding wounds soak the skin and run downward; trails stay where they were painted */
  bleedMark(p, w, amt, dt) {
    if (w.internal || w.type === 'stump') return;
    w.soak = Math.min(w.r * 4 + 0.025, (w.soak || w.r) + amt * dt * 0.006);
    const down = -Math.PI / 2 - p.body.getAngle();
    w.trails = w.trails || [];
    let cur = w.trails[w.trails.length - 1];
    if (!cur || Math.abs(angNorm(cur.ang - down)) > 0.7) {
      if (w.trails.length < 4) { cur = { ang: down, len: 0, t: G.time, wob: Math.random() * 10 }; w.trails.push(cur); }
    }
    if (cur) {
      const maxLen = Math.max(p.d.hw, p.d.hh) * 2.2;
      cur.len = Math.min(maxLen, cur.len + amt * dt * 0.035);
      cur.t = G.time;
    }
  },

  clearMarks() {
    for (const p of this.partList) {
      p.bruises = []; p.burns = []; p.soot = []; p.fracture = null;
    }
  },

  /* soot and burns, in the part's local frame */
  drawBurnLayer(ctx, p) {
    if (p.soot) for (const s of p.soot) {
      blob(ctx, s.lx, s.ly, s.r, s.r * 0.8, '26,25,26', s.sev * 0.7, s.seed);
      blob(ctx, s.lx + s.r * 0.4, s.ly - s.r * 0.2, s.r * 0.6, s.r * 0.5, '40,38,36', s.sev * 0.5);
    }
    if (p.burns) for (const bn of p.burns) {
      const dg = bn.deg;
      blob(ctx, bn.lx, bn.ly, bn.r * 1.35, bn.r * 1.1, '206,86,62', Math.min(1, dg) * 0.6, bn.seed);
      if (dg > 1) {
        const n = 2 + Math.floor(hash(bn.seed, 1) * 3);
        for (let i = 0; i < n; i++) {
          const bx = bn.lx + (hash(bn.seed, i + 3) - 0.5) * bn.r * 1.3, by = bn.ly + (hash(bn.seed, i + 7) - 0.5) * bn.r * 1.1;
          const rr = bn.r * (0.16 + 0.1 * hash(bn.seed, i + 11));
          ctx.fillStyle = `rgba(238,222,186,${Math.min(1, dg - 1) * 0.85})`;
          ctx.beginPath(); ctx.arc(bx, by, rr, 0, TAU); ctx.fill();
          ctx.fillStyle = `rgba(255,255,255,${Math.min(1, dg - 1) * 0.5})`;
          ctx.beginPath(); ctx.arc(bx - rr * 0.3, by + rr * 0.3, rr * 0.35, 0, TAU); ctx.fill();
        }
      }
      if (dg > 2) {
        blob(ctx, bn.lx, bn.ly, bn.r * 1.15, bn.r, '24,19,17', (dg - 2) * 0.95, bn.seed);
        burnCracks(ctx, bn, 'rgba(78,56,44,0.8)');
      }
    }
  },
  /* cracks in charred skin glow and flicker while the part is alight (drawn live, it changes every frame) */
  drawBurnGlow(ctx, p) {
    if (p.burns) for (const bn of p.burns) if (bn.deg > 2) burnCracks(ctx, bn, `rgba(255,${120 + Math.floor(Math.sin(G.time * 9 + bn.seed) * 40)},40,0.9)`);
  },


  /* draws inside the part's clip, before wounds */
  drawMarks(ctx, p) {
    const d = p.d, f = this.f;
    if (p.bruises) for (const b of p.bruises) {
      const age = G.time - b.t;
      const [c1, c2, w] = bruiseColors(age);
      const fade = age > 110 ? Math.max(0.3, 1 - (age - 110) / 240) : 1;
      const a = (0.45 + b.sev * 0.55) * fade;
      for (let k = 0; k < 3; k++) {
        const ox = Math.cos(b.seed + k * 2.1) * b.r * 0.42, oy = Math.sin(b.seed * 1.3 + k * 1.7) * b.r * 0.36;
        const rr = b.r * (0.62 + 0.14 * k);
        const ka = k ? 0.55 : 0.85;
        blob(ctx, b.lx + ox, b.ly + oy, rr, rr * 0.72, c1, a * (1 - w) * ka, b.ang + k * 1.1);
        if (c2) blob(ctx, b.lx + ox, b.ly + oy, rr, rr * 0.72, c2, a * w * ka, b.ang + k * 1.1);
      }
      if (b.sev > 0.5 && age < 40) {
        ctx.fillStyle = `rgba(88,26,110,${0.55 * (1 - age / 40)})`;
        for (let i = 0; i < 6; i++) ctx.fillRect(b.lx + (hash(b.seed, i) - 0.5) * b.r * 1.2, b.ly + (hash(b.seed, i + 9) - 0.5) * b.r, 0.005, 0.005);
      }
    }
    if (p.fracture && p.n !== 'head') {
      const fr = p.fracture;
      blob(ctx, 0, fr.ly, d.hw * 1.7, d.hw * 1.1, '128,52,112', 0.55);
      ctx.strokeStyle = 'rgba(48,22,52,0.75)'; ctx.lineWidth = 0.006; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-d.hw, fr.ly + 0.008);
      for (let i = 1; i <= 4; i++) ctx.lineTo(-d.hw + i * d.hw * 0.5, fr.ly + (i % 2 ? -0.012 : 0.01));
      ctx.stroke(); ctx.lineJoin = 'miter';
    }
    if ((p.soot && p.soot.length) || (p.burns && p.burns.length)) this.drawBurnLayer(ctx, p);
    if (p.n === 'head' && p.broken) blob(ctx, -f * 0.03, 0.05, 0.05, 0.04, '40,36,48', 0.45);
    // blood soaking around wounds and running downward
    for (const w of p.wounds) {
      if (w.internal) continue;
      if (w.soak) blob(ctx, w.lx, w.ly, w.soak, w.soak * 0.85, '128,14,18', 0.42);
      if (!w.trails) continue;
      for (const tr of w.trails) {
        if (tr.len < 0.006) continue;
        const dried = G.time - tr.t > 20;
        const col = dried ? 'rgba(78,10,12,0.8)' : 'rgba(150,18,24,0.88)';
        const dx = Math.cos(tr.ang), dy = Math.sin(tr.ang), nx = -dy, ny = dx;
        const w0 = Math.max(0.006, w.r * 0.85), w1 = Math.max(0.004, w.r * 0.35);
        const wob = Math.sin(tr.wob) * 0.012;
        const ex = w.lx + dx * tr.len + nx * wob, ey = w.ly + dy * tr.len + ny * wob;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(w.lx + nx * w0 / 2, w.ly + ny * w0 / 2);
        ctx.quadraticCurveTo(w.lx + dx * tr.len * 0.5 + nx * (w0 * 0.4 + wob), w.ly + dy * tr.len * 0.5 + ny * (w0 * 0.4 + wob), ex + nx * w1 / 2, ey + ny * w1 / 2);
        ctx.lineTo(ex - nx * w1 / 2, ey - ny * w1 / 2);
        ctx.quadraticCurveTo(w.lx + dx * tr.len * 0.5 - nx * (w0 * 0.4 - wob), w.ly + dy * tr.len * 0.5 - ny * (w0 * 0.4 - wob), w.lx - nx * w0 / 2, w.ly - ny * w0 / 2);
        ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(ex, ey, w1 * 0.9, 0, TAU); ctx.fill();
      }
    }
  },

  /* Everything painted on a part's skin (bruises, burns, blood, stains, wounds) is rendered into one
     small offscreen image per part and reused until it changes. A crowd of wounded dummies then costs
     one drawImage per part instead of hundreds of clipped fills per frame. */
  drawDamage(ctx, p, live = true) {
    const c = this.damageImage(p);
    if (c) ctx.drawImage(c.cv, -c.hw, -c.hh, c.hw * 2, c.hh * 2);
    if (live) this.drawLive(ctx, p);
  },
  /* the part's cached damage image, redrawn when it changes (or null when there is nothing on it) */
  damageImage(p) {
    const b = p.body, st = b.getUserData().stains, d = p.d;
    const has = p.grid || p.wounds.length || (st && st.length) || (p.bruises && p.bruises.length) || p.fracture ||
      (p.burns && p.burns.length) || (p.soot && p.soot.length) || (p.n === 'head' && p.broken);
    if (has) {
      const S = Math.min(768, Math.max(96, Math.round(Cam.z * (R.dpr || 1) * 1.5 / 48) * 48));
      let h = S * this.f;
      const mix = (v) => { h = (Math.imul(h, 31) + Math.round(v)) | 0; };
      if (p.bruises) for (const q of p.bruises) { const age = G.time - q.t; mix(age > 400 ? 9999 : Math.floor(age / 2)); mix(q.sev * 60); mix(q.r * 2000); mix(q.lx * 2000); }
      if (p.fracture) mix(77 + p.fracture.ly * 2000);
      if (p.burns) for (const q of p.burns) { mix(q.deg * 12); mix(q.seed * 10); }
      if (p.soot) for (const q of p.soot) mix(q.seed * 10);
      if (p.n === 'head' && p.broken) mix(5);
      for (const w of p.wounds) {
        mix(w.lx * 3000); mix(w.ly * 3000); mix((w.soak || 0) * 300); mix(w.r * 3000); mix(w.burnt ? 3 : 1); mix((w.seed || 0) * 1000);
        if (w.trails) for (const tr of w.trails) { mix(tr.len * 160); mix(G.time - tr.t > 20 ? 2 : 1); }
      }
      if (st) for (const q of st) mix(q.r * 300);
      if (p.grid) mix(p.grid.ver * 13);
      const [hw, hh] = d.r ? [d.r + 0.012, d.r + 0.022] : partExt(d);   // covers the shape past the box
      // new marks redraw at once; marks that only grow (soaking, running trails) at most 5 times a second
      const n = p.wounds.length * 1000 + (st ? st.length : 0) * 10 + (p.bruises ? p.bruises.length : 0) + (p.grid ? p.grid.ver * 100000 : 0);
      let c = p.dmgCache;
      if (!c || (c.h !== h && (c.n !== n || c.S !== S || G.time - c.t > 0.2))) {
        const w = Math.ceil(hw * 2 * S), hgt = Math.ceil(hh * 2 * S);
        const cv = (c && c.cv) || document.createElement('canvas');
        if (cv.width !== w || cv.height !== hgt) { cv.width = w; cv.height = hgt; }
        const g = cv.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, hgt);
        g.setTransform(S, 0, 0, S, hw * S, hh * S);
        drawFleshGrid(g, p, this.f);   // the exposed flesh and bone, under the blood
        this.drawMarks(g, p);
        drawStains(g, b);
        c = p.dmgCache = { cv, h, n, S, t: G.time, hw, hh };
        G.dmgRedraws = (G.dmgRedraws || 0) + 1;
      }
      return c;
    }
    return null;
  },
  /* live layers, changing every frame: glowing cracks while alight, frost */
  hasLive(p) { return (p.burning > 0 && p.burns && p.burns.length) || this.frozen > 0 || this.frost > 0.05; },
  drawLive(ctx, p) {
    const d = p.d;
    if (p.burning > 0 && p.burns && p.burns.length) this.drawBurnGlow(ctx, p);
    if (this.frozen > 0 || this.frost > 0.05) {
      const k = this.frozen > 0 ? 1 : this.frost, [hw, hh] = d.r ? [d.r, d.r] : partExt(d);
      ctx.fillStyle = `rgba(225,242,255,${0.25 * k})`; ctx.fillRect(-hw - 0.01, -hh - 0.01, hw * 2 + 0.02, hh * 2 + 0.02);
      ctx.fillStyle = `rgba(255,255,255,${0.8 * k})`;
      for (let i = 0; i < 6; i++) ctx.fillRect((hash(p.n.length, i) - 0.5) * hw * 1.8, (hash(p.n.length, i + 6) - 0.5) * hh * 1.8, 0.012, 0.012);
    }
  },

  /* drawn after the outline so a compound fracture visibly breaks the skin */
  drawBone(ctx, p) {
    const fr = p.fracture;
    if (!fr || !fr.compound || p.n === 'head') return;
    const d = p.d, s = fr.side, y = fr.ly;
    blob(ctx, s * d.hw, y, 0.03, 0.026, '96,20,120', 0.8);
    fillPoly(ctx, [s * d.hw * 0.5, y - 0.012, s * (d.hw + 0.04), y + 0.002, s * (d.hw + 0.03), y + 0.016, s * d.hw * 0.5, y + 0.012], '#efe6d8', 'rgba(120,96,86,0.85)', 0.004);
    fillPoly(ctx, [s * (d.hw + 0.04), y + 0.002, s * (d.hw + 0.05), y + 0.012, s * (d.hw + 0.03), y + 0.016], '#d9cfc0');
  },
});
