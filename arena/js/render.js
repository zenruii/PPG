'use strict';
// Canvas renderer: arena, procedural stick figures, verlet ragdolls, particles and HUD.


function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function ik(a, b, l1, l2, bend) {
  let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.01;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  if (d < 0.01) d = 0.01;
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const ang = Math.atan2(dy, dx) + bend * Math.acos(c);
  return { x: a.x + Math.cos(ang) * l1, y: a.y + Math.sin(ang) * l1 };
}

function seeded(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

const RAG_LINKS = [['head', 'neck'], ['neck', 'hip'], ['neck', 'elL'], ['elL', 'hL'], ['neck', 'elR'], ['elR', 'hR'],
  ['hip', 'knL'], ['knL', 'fL'], ['hip', 'knR'], ['knR', 'fR']];
const RAG_STIFF = [['head', 'hip'], ['neck', 'knL'], ['neck', 'knR']];

class Renderer {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.parts = []; this.ragdolls = []; this.cbullets = new Map(); this.anim = new Map();
    this.shake = 0; this.flashes = []; this.feed = []; this.mapIdx = -1; this.bg = [];
    this.decal = document.createElement('canvas'); this.decal.width = WORLD_W; this.decal.height = WORLD_H;
    this.dctx = this.decal.getContext('2d');
    this.time = 0;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.c.width = Math.round(innerWidth * dpr); this.c.height = Math.round(innerHeight * dpr);
    this.scale = Math.min(this.c.width / WORLD_W, this.c.height / WORLD_H);
    this.ox = (this.c.width - WORLD_W * this.scale) / 2;
    this.oy = (this.c.height - WORLD_H * this.scale) / 2;
  }

  toWorld(cx, cy) { return { x: (cx * this.dpr - this.ox) / this.scale, y: (cy * this.dpr - this.oy) / this.scale }; }

  reset(mapIdx) {
    this.parts.length = 0; this.ragdolls.length = 0; this.cbullets.clear(); this.flashes.length = 0;
    this.dctx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.mapIdx = mapIdx;
    const rnd = seeded(mapIdx + 3);
    this.bg = [];
    for (let layer = 0; layer < 2; layer++) {
      const shapes = [];
      let x = -50;
      while (x < WORLD_W + 50) {
        const w = 60 + rnd() * 140, h = 120 + rnd() * (layer ? 220 : 380);
        shapes.push([x, w, h, rnd() < 0.5]);
        x += w * (0.6 + rnd() * 0.6);
      }
      this.bg.push(shapes);
    }
  }

  // ------------------------------------------------------------ effects

  spawn(o) { if (this.parts.length < 900) this.parts.push(o); }

  blood(x, y, dx, dy, n, color) {
    const sp = Math.hypot(dx, dy) || 1;
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.4, v = 120 + Math.random() * 420 * Math.min(1.5, sp / 300 + 0.4);
      this.spawn({ k: 'blood', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, g: 1400, life: 1.2, max: 1.2, s: 2 + Math.random() * 2.5, c: color });
    }
  }

  sparks(x, y, n, a0, spread, color) {
    for (let i = 0; i < n; i++) {
      const a = a0 + (Math.random() - 0.5) * spread, v = 150 + Math.random() * 450;
      this.spawn({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 900, life: 0.25 + Math.random() * 0.2, max: 0.45, s: 2, c: color || '#ffd166' });
    }
  }

  smoke(x, y, n, s, life) {
    for (let i = 0; i < n; i++) {
      this.spawn({ k: 'smoke', x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10, vx: (Math.random() - 0.5) * 60,
        vy: -20 - Math.random() * 40, g: -30, life: life * (0.6 + Math.random() * 0.6), max: life, s: s * (0.6 + Math.random() * 0.8), c: '#ccc' });
    }
  }

  dust(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.spawn({ k: 'smoke', x: x + (Math.random() - 0.5) * 16, y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 60, g: 0,
        life: 0.35, max: 0.35, s: 4 + Math.random() * 4, c: '#ddd' });
    }
  }

  addFeed(text, color) { this.feed.push({ text, color, t: this.time }); if (this.feed.length > 5) this.feed.shift(); }

  // e: event from the simulation. host: true when the local sim already has the bullets.
  event(e, host, view, me) {
    const nameOf = id => { const r = view.roster.find(q => q.id === id); return r ? r.name : '?'; };
    const colorOf = id => { const r = view.roster.find(q => q.id === id); return r ? r.color : '#fff'; };
    switch (e.type) {
      case 'shot': {
        const def = WEAPONS[e.t];
        this.flashes.push({ k: 'muzzle', x: e.x, y: e.y, a: e.a, life: 0.06, max: 0.06, s: def.pellets > 1 ? 1.6 : (e.t === 'sniper' ? 2 : 1) });
        if (!def.rocket) {
          const ca = Math.cos(e.a);
          this.spawn({ k: 'shell', x: e.x - Math.cos(e.a) * def.len, y: e.y - Math.sin(e.a) * def.len, vx: -ca * 120 + (Math.random() - 0.5) * 60, vy: -220 - Math.random() * 120, g: 1600, life: 1.4, max: 1.4, s: 3, c: '#e9c46a', r: 0, vr: 20 });
        } else this.smoke(e.x, e.y, 6, 8, 0.6);
        Sfx.shot(e.t, e.x);
        if (!host) for (const b of e.b) this.cbullets.set(b[0], { x: b[1], y: b[2], vx: b[3], vy: b[4], rocket: !!b[5], life: b[5] ? 3 : 1.1, ox: b[1], oy: b[2], t: e.t });
        if (e.id === me) this.shake = Math.max(this.shake, def.recoil > 200 ? 6 : 1.5);
        break;
      }
      case 'bh':
        this.cbullets.delete(e.i);
        if (!e.f) { this.sparks(e.x, e.y, 5, -Math.PI / 2, Math.PI * 1.6); this.dust(e.x, e.y, 2); }
        break;
      case 'deflect': {
        const b = this.cbullets.get(e.i);
        if (b) { b.x = e.x; b.y = e.y; b.vx = e.vx; b.vy = e.vy; b.ox = e.x; b.oy = e.y; }
        this.sparks(e.x, e.y, 10, Math.atan2(e.vy, e.vx), 1.2, '#fff');
        Sfx.swing(true, e.x);
        break;
      }
      case 'hit':
        this.blood(e.x, e.y, e.dx, e.dy, clamp(Math.round(e.d / 3), 3, 22), colorOf(e.id));
        Sfx.hit(e.x);
        { const a = this.animOf(e.id); a.hurt = 0.12; }
        if (e.id === me) this.shake = Math.max(this.shake, clamp(e.d / 6, 2, 10));
        break;
      case 'boom':
        this.flashes.push({ k: 'boom', x: e.x, y: e.y, life: 0.35, max: 0.35 });
        this.smoke(e.x, e.y, 26, 26, 1.4);
        this.sparks(e.x, e.y, 30, 0, Math.PI * 2, '#ffb703');
        for (const r of this.ragdolls) for (const k in r.pts) {
          const p = r.pts[k], dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
          if (d < 200) { const f = (1 - d / 200) * 22 / (d || 1); p.px -= dx * f; p.py -= dy * f + 6 * (1 - d / 200); }
        }
        this.shake = Math.max(this.shake, 16);
        Sfx.boom(e.x);
        break;
      case 'die': {
        const a = this.animOf(e.id);
        const pose = a.pose || this.pose({ x: e.x, y: e.y, vx: 0, vy: 0, aim: 0, ground: true, wall: 0, wep: null, punchT: 0, swingT: 0 }, a);
        this.addRagdoll(pose, e.vx, e.vy, colorOf(e.id));
        if (!e.f) this.blood(e.x, e.y - 40, e.vx, e.vy - 100, 26, colorOf(e.id));
        Sfx.die(e.x);
        if (e.by >= 0 && e.by !== e.id) this.addFeed(`${nameOf(e.by)} › ${nameOf(e.id)}`, colorOf(e.by));
        else this.addFeed(e.f ? `${nameOf(e.id)} fell` : `${nameOf(e.id)} died`, colorOf(e.id));
        if (e.id === me) this.shake = Math.max(this.shake, 10);
        break;
      }
      case 'punch':
        Sfx.punch(!!e.h, e.x);
        if (e.h) this.sparks(e.x, e.y, 6, 0, Math.PI * 2, '#fff');
        break;
      case 'swing': Sfx.swing(!!e.h); break;
      case 'jump':
        if (e.id === me) Sfx.jump(e.x);
        this.dust(e.x, e.y, e.w ? 3 : 5);
        break;
      case 'pick': if (e.id === me) Sfx.pick(); break;
      case 'throw': Sfx.throwW(); break;
      case 'drop': Sfx.drop(); break;
    }
  }

  animOf(id) {
    let a = this.anim.get(id);
    if (!a) { a = { ph: 0, lx: null, hurt: 0, pose: null }; this.anim.set(id, a); }
    return a;
  }

  addRagdoll(pose, vx, vy, color) {
    const pts = {};
    const sp = Math.hypot(vx, vy), cap = sp > 1600 ? 1600 / sp : 1;
    for (const k of ['head', 'neck', 'hip', 'elL', 'hL', 'elR', 'hR', 'knL', 'fL', 'knR', 'fR']) {
      const p = pose[k];
      const jx = (Math.random() - 0.5) * 3, jy = (Math.random() - 0.5) * 3;
      pts[k] = { x: p.x, y: p.y, px: p.x - vx * cap * DT + jx, py: p.y - vy * cap * DT + jy };
    }
    pts.head.px -= vx * cap * DT * 0.3; // head whips a little more
    const links = RAG_LINKS.concat(RAG_STIFF).map(([a, b], i) => [a, b, Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y), i >= RAG_LINKS.length]);
    this.ragdolls.push({ pts, links, color, face: pose.face, t: 0 });
    if (this.ragdolls.length > 24) this.ragdolls.shift();
  }

  // ------------------------------------------------------------ simulation of visuals

  update(dt, map) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 40);
    for (const a of this.anim.values()) if (a.hurt > 0) a.hurt -= dt;
    const solidAt = (x, y) => { for (const s of map.solids) if (x > s[0] && x < s[0] + s[2] && y > s[1] && y < s[1] + s[3]) return s; return null; };

    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      const ox = p.x, oy = p.y;
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'smoke') { p.vx *= 0.96; p.s += dt * 14; }
      if (p.k === 'blood' || p.k === 'shell') {
        let s = solidAt(p.x, p.y), plat = null;
        if (!s && p.vy > 0) for (const q of map.plats) if (oy <= q[1] && p.y >= q[1] && p.x > q[0] && p.x < q[0] + q[2]) plat = q;
        if (s || plat) {
          if (p.k === 'blood') {
            const x = clamp(ox, 0, WORLD_W), y = plat ? plat[1] : clamp(oy, 0, WORLD_H);
            this.dctx.fillStyle = p.c; this.dctx.globalAlpha = 0.85;
            this.dctx.beginPath(); this.dctx.ellipse(x, y, p.s * 1.6, p.s * 0.9, 0, 0, Math.PI * 2); this.dctx.fill();
            this.dctx.globalAlpha = 1;
            this.parts.splice(i, 1); continue;
          } else {
            p.x = ox; p.y = plat ? plat[1] - 1 : oy;
            if (s && (oy <= s[1] || plat)) { p.vy = -p.vy * 0.4; p.vx *= 0.6; p.vr *= 0.5; } else p.vx = -p.vx * 0.4;
          }
        }
        if (p.k === 'shell') p.r += p.vr * dt;
      }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; f.life -= dt; if (f.life <= 0) this.flashes.splice(i, 1); }

    for (const [id, b] of this.cbullets) {
      const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      let hit = false;
      for (const s of map.solids) if (segRect(b.x, b.y, nx, ny, s[0], s[1], s[0] + s[2], s[1] + s[3]) >= 0) { hit = true; break; }
      b.x = nx; b.y = ny; b.life -= dt;
      if (hit && !b.rocket) this.cbullets.delete(id);
      else if (b.life <= 0) this.cbullets.delete(id);
    }

    // ragdolls: verlet at fixed sub-steps
    const steps = Math.max(1, Math.min(4, Math.round(dt / DT)));
    for (let n = 0; n < steps; n++) {
      for (let ri = this.ragdolls.length - 1; ri >= 0; ri--) {
        const r = this.ragdolls[ri];
        r.t += DT;
        for (const k in r.pts) {
          const p = r.pts[k];
          const vx = (p.x - p.px) * 0.995, vy = (p.y - p.py) * 0.995;
          p.px = p.x; p.py = p.y;
          p.x += vx; p.y += vy + GRAV * DT * DT;
        }
        for (let it = 0; it < 4; it++) {
          for (const [a, b, len, stiff] of r.links) {
            const A = r.pts[a], B = r.pts[b];
            const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.001;
            // stiffeners only stop the body folding up completely
            if (stiff && d > len * 0.6) continue;
            const diff = (d - (stiff ? len * 0.6 : len)) / d * 0.5;
            A.x += dx * diff; A.y += dy * diff; B.x -= dx * diff; B.y -= dy * diff;
          }
          for (const k in r.pts) {
            const p = r.pts[k];
            const s = solidAt(p.x, p.y);
            if (s) {
              const dl = p.x - s[0], dr = s[0] + s[2] - p.x, dtp = p.y - s[1], db = s[1] + s[3] - p.y;
              const m = Math.min(dl, dr, dtp, db);
              if (m === dtp) { p.y = s[1]; p.px = p.x - (p.x - p.px) * 0.6; }
              else if (m === db) p.y = s[1] + s[3];
              else if (m === dl) p.x = s[0]; else p.x = s[0] + s[2];
            }
            if (p.y > p.py - 0.01) for (const q of map.plats) {
              if (p.py <= q[1] + 0.5 && p.y >= q[1] && p.x > q[0] && p.x < q[0] + q[2]) { p.y = q[1]; p.px = p.x - (p.x - p.px) * 0.6; }
            }
          }
        }
        if (r.pts.hip.y > WORLD_H + 500) this.ragdolls.splice(ri, 1);
      }
    }
  }

  // ------------------------------------------------------------ pose

  pose(v, a) {
    const x = v.x, y = v.y;
    const face = Math.cos(v.aim) >= 0 ? 1 : -1;
    const lean = clamp(v.vx / RUN, -1.3, 1.3) * 4;
    const hip = { x, y: y - 30 };
    const neck = { x: x + lean, y: y - 52 };
    const head = { x: neck.x + lean * 0.3, y: neck.y - 11 };
    const sh = { x: neck.x, y: neck.y + 5 };
    let fL, fR;
    if (v.ground) {
      if (Math.abs(v.vx) > 30) {
        const s = a.ph;
        fL = { x: x + Math.sin(s) * 13, y: y - Math.max(0, Math.cos(s)) * 9 };
        fR = { x: x + Math.sin(s + Math.PI) * 13, y: y - Math.max(0, Math.cos(s + Math.PI)) * 9 };
      } else { fL = { x: x - 7, y }; fR = { x: x + 7, y }; }
    } else if (v.wall) {
      fL = { x: x + v.wall * 11, y: y - 16 }; fR = { x: x + v.wall * 7, y: y - 2 };
    } else {
      const t = clamp(v.vy / 800, -1, 1);
      fL = { x: x - 8 - v.vx * 0.012, y: y - 11 + t * 6 }; fR = { x: x + 6 - v.vx * 0.012, y: y - 5 + t * 4 };
    }
    const knL = ik(hip, fL, 16, 16, -face), knR = ik(hip, fR, 16, 16, -face);

    const ca = Math.cos(v.aim), sa = Math.sin(v.aim);
    let hL, hR, wa = v.aim;
    const def = v.wep ? WEAPONS[v.wep.t] : null;
    if (def && !def.melee) {
      hR = { x: sh.x + ca * 16, y: sh.y + sa * 16 };
      hL = { x: sh.x + ca * 27 - sa * face * 2, y: sh.y + sa * 27 + ca * face * 2 };
    } else if (def && def.melee) {
      if (v.swingT > 0) {
        const p = 1 - v.swingT / 0.22, e = 1 - (1 - p) * (1 - p);
        wa = v.aim - face * 1.6 + face * 2.8 * e;
      } else wa = v.aim - face * 1.0;
      hR = { x: sh.x + Math.cos(wa) * 20, y: sh.y + Math.sin(wa) * 20 };
      hL = { x: sh.x - face * 6, y: sh.y + 18 };
    } else if (v.punchT > 0) {
      const p = v.punchT / 0.16, ext = Math.sin(p * Math.PI) * 0.6 + 0.4;
      hR = { x: sh.x + ca * 30 * ext, y: sh.y + sa * 30 * ext };
      hL = { x: sh.x + face * 6, y: sh.y + 10 };
    } else if (!v.ground) {
      hL = { x: sh.x - 14, y: sh.y - 10 - clamp(-v.vy / 100, -6, 6) }; hR = { x: sh.x + 14, y: sh.y - 8 - clamp(-v.vy / 100, -6, 6) };
    } else {
      const sw = Math.abs(v.vx) > 30 ? Math.sin(a.ph) * 11 : 0;
      hL = { x: sh.x - sw + face * 4, y: sh.y + 20 }; hR = { x: sh.x + sw + face * 6, y: sh.y + 20 };
    }
    const elL = ik(sh, hL, 12, 12, face), elR = ik(sh, hR, 12, 12, face);
    return { head, neck, hip, sh, elL, hL, elR, hR, knL, fL, knR, fR, face, wa };
  }

  // ------------------------------------------------------------ drawing

  drawWeapon(ctx, t, x, y, ang, flip, alpha) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang); if (flip) ctx.scale(1, -1);
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    const R = (c, a, b, w, h) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, h); };
    switch (t) {
      case 'pistol': R('#2b2d42', -2, -5, 20, 6); R('#1b1b25', -2, 0, 6, 9); break;
      case 'smg': R('#343a40', -4, -5, 26, 7); R('#1b1b25', 8, 2, 5, 11); R('#1b1b25', -3, 1, 5, 8); break;
      case 'rifle': R('#3d405b', -10, -5, 44, 6); R('#5c4033', -18, -5, 9, 9); R('#1b1b25', 8, 1, 6, 12); R('#1b1b25', -3, 1, 5, 7); break;
      case 'shotgun': R('#2b2d42', -8, -6, 40, 5); R('#8d5524', 12, -1, 14, 5); R('#8d5524', -18, -5, 11, 10); break;
      case 'sniper': R('#22333b', -12, -4, 56, 5); R('#0a0a0a', 2, -11, 18, 5); R('#5e503f', -20, -4, 10, 9); R('#1b1b25', -3, 1, 5, 7); break;
      case 'rocket': R('#556b2f', -14, -7, 52, 12); R('#c1121f', 36, -6, 6, 10); R('#333', -2, 5, 6, 8); break;
      case 'sword':
        R('#6f4518', -7, -2, 11, 4); R('#e9c46a', 3, -7, 3, 14);
        ctx.fillStyle = '#e8edf2'; ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(46, -2); ctx.lineTo(52, 0); ctx.lineTo(46, 2); ctx.lineTo(6, 3); ctx.fill();
        break;
    }
    ctx.restore();
  }

  drawStick(ctx, P, color, alpha, hurt) {
    const dark = shade(color, -0.35);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 5;
    const line = (c, ...pts) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke(); };
    const col = hurt ? '#ffffff' : color;
    line(hurt ? '#ddd' : dark, P.hip, P.knL, P.fL);
    line(hurt ? '#ddd' : dark, P.sh, P.elL, P.hL);
    line(col, P.hip, P.neck);
    line(col, P.hip, P.knR, P.fR);
    line(col, P.sh, P.elR, P.hR);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(P.head.x, P.head.y, 9, 0, Math.PI * 2); ctx.fill();
    if (P.face !== undefined) {
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(P.head.x + P.face * 4, P.head.y - 1.5, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  draw(view) {
    const ctx = this.ctx, map = MAPS[view.mapIdx] || MAPS[0];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, this.c.height);
    g.addColorStop(0, map.sky[0]); g.addColorStop(1, map.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.c.width, this.c.height);

    const sh = this.shake, shx = (Math.random() - 0.5) * sh * this.scale, shy = (Math.random() - 0.5) * sh * this.scale;
    ctx.setTransform(this.scale, 0, 0, this.scale, this.ox + shx, this.oy + shy);

    // distant skyline
    this.bg.forEach((layer, li) => {
      ctx.fillStyle = li === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
      for (const [x, w, h, peak] of layer) {
        const base = WORLD_H + 200;
        ctx.beginPath();
        if (peak) { ctx.moveTo(x, base); ctx.lineTo(x + w / 2, base - h - 200); ctx.lineTo(x + w, base); }
        else ctx.rect(x, base - h - 160, w, h + 160);
        ctx.fill();
      }
    });

    // arena
    for (const s of map.solids) {
      ctx.fillStyle = map.ground; ctx.fillRect(s[0], s[1], s[2], s[3]);
      ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(s[0], s[1] + 5, s[2], Math.min(14, s[3] - 5));
      ctx.fillStyle = map.edge; ctx.fillRect(s[0], s[1], s[2], 4);
    }
    for (const p of map.plats) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      for (let x = p[0] + 14; x < p[0] + p[2] - 8; x += 40) ctx.fillRect(x, p[1] + 8, 3, 10);
      ctx.fillStyle = map.ground; ctx.fillRect(p[0], p[1], p[2], 9);
      ctx.fillStyle = map.edge; ctx.globalAlpha = 0.75; ctx.fillRect(p[0], p[1], p[2], 3); ctx.globalAlpha = 1;
    }
    ctx.drawImage(this.decal, 0, 0);

    // weapons lying around
    for (const it of view.items) {
      const fade = it.empty ? clamp(it.life / 1.5, 0, 1) : 1;
      if (!it.empty && it.ground) {
        ctx.save(); ctx.globalAlpha = 0.25 + 0.15 * Math.sin(this.time * 5 + it.id);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(it.x, it.y - 4, 26, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      this.drawWeapon(ctx, it.t, it.x - Math.cos(it.rot) * 14, it.y - 5 - Math.sin(it.rot) * 14, it.rot, Math.cos(it.rot) < 0, fade);
      if (it.y < -10) { // falling in from above: marker at the top edge
        ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.moveTo(it.x - 8, 6); ctx.lineTo(it.x + 8, 6); ctx.lineTo(it.x, 18); ctx.fill(); ctx.globalAlpha = 1;
      }
    }

    for (const r of this.ragdolls) {
      const p = r.pts;
      this.drawStick(ctx, { ...p, sh: p.neck }, r.color, clamp(1.2 - r.t / 12, 0.35, 1), false);
    }

    // players
    for (const v of view.players) {
      if (!v.alive) continue;
      const a = this.animOf(v.id);
      if (a.lx !== null && Math.abs(v.x - a.lx) < 60) a.ph += Math.abs(v.x - a.lx) * 0.075;
      a.lx = v.x;
      const P = this.pose(v, a);
      a.pose = P;
      const r = view.roster.find(q => q.id === v.id);
      const color = r ? r.color : '#fff';
      if (v.wep) {
        const def = WEAPONS[v.wep.t];
        if (def.melee) this.drawWeapon(ctx, v.wep.t, P.hR.x, P.hR.y, P.wa, P.face < 0);
      }
      this.drawStick(ctx, P, color, 1, a.hurt > 0);
      if (v.wep && !WEAPONS[v.wep.t].melee) this.drawWeapon(ctx, v.wep.t, P.hR.x, P.hR.y, P.wa, P.face < 0);
      if (v.swingT > 0.05) {
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(P.sh.x, P.sh.y, 58, v.aim - 1.1, v.aim + 1.1); ctx.stroke(); ctx.restore();
      }
      // name and health
      const ty = P.head.y - 22;
      ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText(r ? r.name : '', v.x + 1, ty + 1);
      ctx.fillStyle = v.id === view.me ? '#fff' : color; ctx.fillText(r ? r.name : '', v.x, ty);
      if (v.hp < 100) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(v.x - 18, ty + 4, 36, 4);
        ctx.fillStyle = v.hp > 50 ? '#80ed99' : v.hp > 25 ? '#ffd60a' : '#ff4d6d'; ctx.fillRect(v.x - 18, ty + 4, 36 * v.hp / 100, 4);
      }
      if (v.id === view.me) {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(v.x - 5, ty - 16); ctx.lineTo(v.x + 5, ty - 16); ctx.lineTo(v.x, ty - 10); ctx.fill();
      }
      const topY = -this.oy / this.scale;
      if (P.head.y < topY) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.moveTo(v.x, topY + 4); ctx.lineTo(v.x - 9, topY + 18); ctx.lineTo(v.x + 9, topY + 18); ctx.fill();
      }
    }

    // bullets
    ctx.lineCap = 'round';
    for (const b of view.bullets) {
      if (b.rocket) {
        const a = Math.atan2(b.vy, b.vx);
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
        ctx.fillStyle = '#556b2f'; ctx.fillRect(-14, -4, 22, 8); ctx.fillStyle = '#c1121f'; ctx.fillRect(8, -4, 6, 8);
        ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(-24 - Math.random() * 10, 0); ctx.lineTo(-14, 4); ctx.fill();
        ctx.restore();
        if (Math.random() < 0.7) this.smoke(b.x - Math.cos(a) * 18, b.y - Math.sin(a) * 18, 1, 6, 0.7);
      } else {
        const sp = Math.hypot(b.vx, b.vy) || 1, len = Math.min(b.t === 'sniper' ? 160 : 60, Math.hypot(b.x - (b.ox ?? b.x), b.y - (b.oy ?? b.y)) || 60);
        ctx.strokeStyle = b.t === 'sniper' ? 'rgba(255,255,255,0.9)' : 'rgba(255,230,150,0.9)';
        ctx.lineWidth = b.t === 'sniper' ? 3 : 2.2;
        ctx.beginPath(); ctx.moveTo(b.x - b.vx / sp * len, b.y - b.vy / sp * len); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }

    // particles
    for (const p of this.parts) {
      const t = p.life / p.max;
      if (p.k === 'smoke') { ctx.fillStyle = `rgba(200,200,200,${0.35 * t})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2); ctx.fill(); }
      else if (p.k === 'shell') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.globalAlpha = Math.min(1, t * 3); ctx.fillRect(-3, -1.2, 6, 2.4); ctx.restore(); }
      else { ctx.fillStyle = p.c; ctx.globalAlpha = p.k === 'spark' ? t : 1; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); ctx.globalAlpha = 1; }
    }
    for (const f of this.flashes) {
      const t = f.life / f.max;
      if (f.k === 'muzzle') {
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.fillStyle = `rgba(255,220,120,${t})`;
        ctx.beginPath(); ctx.moveTo(0, -6 * f.s); ctx.lineTo(22 * f.s, 0); ctx.lineTo(0, 6 * f.s); ctx.fill(); ctx.restore();
      } else {
        ctx.fillStyle = `rgba(255,200,80,${t * 0.8})`; ctx.beginPath(); ctx.arc(f.x, f.y, 125 * (1.1 - t * 0.5), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,255,230,${t})`; ctx.beginPath(); ctx.arc(f.x, f.y, 60 * (1.2 - t), 0, Math.PI * 2); ctx.fill();
      }
    }

    // aim reticle for the local player
    if (view.reticle) {
      const { x, y } = view.reticle;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.moveTo(x - 15, y); ctx.lineTo(x - 5, y); ctx.moveTo(x + 5, y); ctx.lineTo(x + 15, y);
      ctx.moveTo(x, y - 15); ctx.lineTo(x, y - 5); ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 15); ctx.stroke();
    }

    this.drawHud(view.hud);
  }

  drawHud(h) {
    if (!h) return;
    const ctx = this.ctx, d = this.dpr, W = this.c.width, H = this.c.height;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const w = W / d, hh = H / d;
    ctx.textBaseline = 'alphabetic';
    const text = (s, x, y, font, color, align = 'left', shadow = true) => {
      ctx.font = font; ctx.textAlign = align;
      if (shadow) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(s, x + 2, y + 2); }
      ctx.fillStyle = color; ctx.fillText(s, x, y);
    };

    // scoreboard
    if (h.roster && h.phase !== 'lobby') {
      const rows = h.roster.slice().sort((a, b) => b.wins - a.wins);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(10, 10, 220, 12 + rows.length * 22);
      rows.forEach((r, i) => {
        const y = 30 + i * 22, dead = h.alive && !h.alive.has(r.id);
        ctx.globalAlpha = dead ? 0.45 : 1;
        ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(24, y - 5, 6, 0, Math.PI * 2); ctx.fill();
        text(r.name + (r.spec ? ' (next round)' : ''), 36, y, `${r.id === h.me ? '700' : '500'} 13px system-ui, sans-serif`, '#fff', 'left', false);
        text(String(r.wins), 218, y, '700 14px system-ui, sans-serif', '#ffd60a', 'right', false);
        ctx.globalAlpha = 1;
      });
    }

    // round info
    if (h.phase !== 'lobby') {
      const label = h.tiebreak && h.round > h.total ? `TIEBREAKER · ROUND ${h.round}` : `ROUND ${h.round} / ${h.total}`;
      text(label, w / 2, 28, '800 16px system-ui, sans-serif', '#fff', 'center');
      text(h.mapName || '', w / 2, 46, '500 12px system-ui, sans-serif', 'rgba(255,255,255,0.7)', 'center');
      if (h.sudden && h.phase === 'play') {
        const a = 0.6 + 0.4 * Math.sin(this.time * 8);
        text('SUDDEN DEATH', w / 2, 70, '900 18px system-ui, sans-serif', `rgba(255,77,109,${a})`, 'center');
      }
    }

    // kill feed + ping
    let fy = 28;
    if (h.ping !== undefined && h.ping !== null) { text(`${h.ping} ms`, w - 12, fy, '500 11px system-ui, sans-serif', 'rgba(255,255,255,0.6)', 'right'); fy += 20; }
    for (const f of this.feed) {
      const age = this.time - f.t;
      if (age > 6) continue;
      ctx.globalAlpha = clamp(6 - age, 0, 1);
      text(f.text, w - 12, fy, '600 13px system-ui, sans-serif', f.color, 'right');
      fy += 19;
    }
    ctx.globalAlpha = 1;

    // weapon panel
    if (h.weapon !== undefined) {
      const def = h.weapon ? WEAPONS[h.weapon] : null;
      const label = def ? def.name : 'Fists';
      text(label.toUpperCase(), 18, hh - 46, '800 18px system-ui, sans-serif', '#fff');
      if (def && !def.melee) text(h.ammo > 0 ? `${h.ammo}` : 'EMPTY · click to throw', 18, hh - 20, h.ammo > 0 ? '800 24px system-ui, sans-serif' : '700 15px system-ui, sans-serif', h.ammo > 0 ? '#ffd60a' : '#ff4d6d');
      else if (!def) text('Grab a weapon when one drops', 18, hh - 22, '500 13px system-ui, sans-serif', 'rgba(255,255,255,0.75)');
    }

    if (h.banner) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, hh / 2 - 70, w, h.sub ? 120 : 96);
      text(h.banner, w / 2, hh / 2, `900 ${Math.min(64, w / 14)}px system-ui, sans-serif`, h.bannerColor || '#fff', 'center');
      if (h.sub) text(h.sub, w / 2, hh / 2 + 34, '600 18px system-ui, sans-serif', 'rgba(255,255,255,0.85)', 'center');
    }
    if (h.note) text(h.note, w / 2, hh - 24, '600 15px system-ui, sans-serif', 'rgba(255,255,255,0.85)', 'center');
  }
}
