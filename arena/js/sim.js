'use strict';
// Shared simulation. The host runs Sim + Match authoritatively; clients run only
// stepMove() to predict their own movement between snapshots.

const TICK_RATE = 60, DT = 1 / TICK_RATE;
const P_W = 22, P_H = 64, SHOULDER = 46;
const GRAV = 2300, MAX_FALL = 1400;
const RUN = 340, ACC_G = 3400, DEC_G = 2800, ACC_A = 2000, DEC_A = 700;
const JUMP_V = 840, WALLJ_VX = 440, WALLJ_VY = 780, WALL_SLIDE = 220;
const BTN = { L: 1, R: 2, UP: 4, DOWN: 8, FIRE: 16, THROW: 32, PICK: 64 };
const KILL_MARGIN = 260;
const MAX_PLAYERS = 8;
const SUDDEN_DEATH_AFTER = 75; // seconds into a round
const MV_KEYS = ['x', 'y', 'vx', 'vy', 'ground', 'onOneway', 'wall', 'coy', 'jbuf', 'wlock', 'drop', 'stun'];

function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Move an AABB (x = centre, y = bottom) through the map with sub-steps. Zeroes the
// velocity component that hits something and reports contacts.
function moveBody(b, w, h, map, dropOneway) {
  const res = { ground: false, ceil: false, wallL: false, wallR: false, oneway: false };
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) * DT / 10));
  const sdt = DT / steps;
  for (let i = 0; i < steps; i++) {
    b.x += b.vx * sdt;
    for (const s of map.solids) {
      if (overlap(b.x - w / 2, b.y - h, w, h, s[0], s[1], s[2], s[3])) {
        if (b.vx > 0) { b.x = s[0] - w / 2 - 0.01; res.wallR = true; }
        else if (b.vx < 0) { b.x = s[0] + s[2] + w / 2 + 0.01; res.wallL = true; }
        else {
          const pl = (b.x + w / 2) - s[0], pr = (s[0] + s[2]) - (b.x - w / 2);
          if (pl < pr) b.x -= pl + 0.01; else b.x += pr + 0.01;
        }
        b.vx = 0;
      }
    }
    const prevBottom = b.y;
    b.y += b.vy * sdt;
    for (const s of map.solids) {
      if (overlap(b.x - w / 2, b.y - h, w, h, s[0], s[1], s[2], s[3])) {
        if (b.vy < 0) { b.y = s[1] + s[3] + h + 0.01; res.ceil = true; }
        else { b.y = s[1] - 0.01; res.ground = true; }
        b.vy = 0;
      }
    }
    if (!dropOneway && b.vy >= 0) {
      for (const p of map.plats) {
        if (prevBottom <= p[1] + 0.5 && b.y >= p[1] && b.x + w / 2 > p[0] && b.x - w / 2 < p[0] + p[2]) {
          b.y = p[1]; b.vy = 0; res.ground = true; res.oneway = true;
        }
      }
    }
  }
  return res;
}

function touchingSolid(x, y, w, h, map) {
  for (const s of map.solids) if (overlap(x - w / 2, y - h, w, h, s[0], s[1], s[2], s[3])) return true;
  return false;
}

// Player movement for one tick. Shared by host and client prediction, so it must only
// depend on the player's MV_KEYS fields, the buttons and the map.
// Returns 1 for a jump, 2 for a wall jump, 0 otherwise.
function stepMove(p, btn, pressed, map) {
  const dir = ((btn & BTN.R) ? 1 : 0) - ((btn & BTN.L) ? 1 : 0);
  if (p.stun > 0) p.stun = Math.max(0, p.stun - DT);
  if (p.wlock > 0) p.wlock = Math.max(0, p.wlock - DT);
  if (p.drop > 0) p.drop = Math.max(0, p.drop - DT);

  const ctrl = p.stun > 0 ? 0.2 : (p.wlock > 0 ? 0.35 : 1);
  const target = dir * RUN;
  let acc = p.ground ? (dir ? ACC_G : DEC_G) : (dir ? ACC_A : DEC_A);
  if (dir !== 0 && Math.sign(p.vx) === dir && Math.abs(p.vx) > RUN) acc = (p.ground ? DEC_G : DEC_A) * 0.5;
  acc *= ctrl;
  if (p.vx < target) p.vx = Math.min(target, p.vx + acc * DT);
  else if (p.vx > target) p.vx = Math.max(target, p.vx - acc * DT);

  p.coy = p.ground ? 0.08 : Math.max(0, p.coy - DT);
  p.jbuf = (pressed & BTN.UP) ? 0.12 : Math.max(0, p.jbuf - DT);
  let jumped = 0;
  if (p.jbuf > 0 && p.stun <= 0) {
    if (p.coy > 0) { p.vy = -JUMP_V; p.coy = 0; p.jbuf = 0; p.ground = false; jumped = 1; }
    else if (p.wall) { p.vy = -WALLJ_VY; p.vx = -p.wall * WALLJ_VX; p.wlock = 0.16; p.jbuf = 0; jumped = 2; }
  }
  if ((btn & BTN.DOWN) && p.ground && p.onOneway) p.drop = 0.22;

  p.vy += GRAV * DT;
  if (!(btn & BTN.UP) && p.vy < -200) p.vy += GRAV * 0.9 * DT; // short hops when you let go
  if (p.wall && dir === p.wall && p.vy > WALL_SLIDE) p.vy = WALL_SLIDE;
  if (p.vy > MAX_FALL) p.vy = MAX_FALL;

  const r = moveBody(p, P_W, P_H, map, p.drop > 0);
  p.ground = r.ground; p.onOneway = r.oneway;
  p.wall = 0;
  if (!p.ground) {
    if (touchingSolid(p.x - 2, p.y - 4, P_W, P_H - 8, map)) p.wall = -1;
    else if (touchingSolid(p.x + 2, p.y - 4, P_W, P_H - 8, map)) p.wall = 1;
  }
  return jumped;
}

// Segment (x0,y0)->(x1,y1) against rect; returns entry fraction in [0,1] or -1.
function segRect(x0, y0, x1, y1, rx0, ry0, rx1, ry1) {
  let tmin = 0, tmax = 1;
  const dx = x1 - x0, dy = y1 - y0;
  if (Math.abs(dx) < 1e-9) { if (x0 < rx0 || x0 > rx1) return -1; }
  else {
    let a = (rx0 - x0) / dx, b = (rx1 - x0) / dx;
    if (a > b) [a, b] = [b, a];
    tmin = Math.max(tmin, a); tmax = Math.min(tmax, b);
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dy) < 1e-9) { if (y0 < ry0 || y0 > ry1) return -1; }
  else {
    let a = (ry0 - y0) / dy, b = (ry1 - y0) / dy;
    if (a > b) [a, b] = [b, a];
    tmin = Math.max(tmin, a); tmax = Math.min(tmax, b);
    if (tmin > tmax) return -1;
  }
  return tmin;
}

function newPlayer(id, sp) {
  return {
    id, x: sp[0], y: sp[1] - 1, vx: 0, vy: 0, ground: false, onOneway: false, wall: 0,
    coy: 0, jbuf: 0, wlock: 0, drop: 0, stun: 0,
    hp: 100, alive: true, aim: sp[0] < WORLD_W / 2 ? 0 : Math.PI, wep: null, cd: 0,
    punchT: 0, swingT: 0, pickCd: 0, lastHit: -1, lastHitTick: -9999,
    inBtn: 0, inPressed: 0, ack: 0,
  };
}

class Sim {
  constructor(mapIdx, ids) {
    this.mapIdx = mapIdx; this.map = MAPS[mapIdx];
    this.tick = 0; this.players = new Map(); this.items = []; this.bullets = []; this.events = [];
    this.nextId = 1; this.dropT = 1.0; this.firstDrop = true; this.kills = {}; this.sudden = false;
    const spawns = shuffle(this.map.spawns.slice());
    ids.forEach((id, i) => {
      const sp = spawns[i % spawns.length];
      const off = Math.floor(i / spawns.length) * 30;
      this.players.set(id, newPlayer(id, [sp[0] + off, sp[1]]));
    });
  }

  ev(type, data) { data.type = type; this.events.push(data); }

  aliveIds() { const a = []; for (const p of this.players.values()) if (p.alive) a.push(p.id); return a; }

  step(frozen, dropsOn) {
    this.tick++;
    const map = this.map;
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      let btn = p.inBtn, pressed = p.inPressed;
      p.inPressed = 0;
      if (frozen) { btn = 0; pressed = 0; }
      const j = stepMove(p, btn, pressed, map);
      if (j) this.ev('jump', { id: p.id, x: p.x, y: p.y, w: j === 2 ? 1 : 0 });
      if (p.cd > 0) p.cd -= DT;
      if (p.punchT > 0) p.punchT -= DT;
      if (p.swingT > 0) p.swingT -= DT;
      if (p.pickCd > 0) p.pickCd -= DT;

      if (!frozen) {
        if ((pressed & BTN.THROW) && p.wep) this.throwWeapon(p);
        else if (pressed & BTN.PICK) this.tryPick(p, true);
        const def = p.wep ? WEAPONS[p.wep.t] : null;
        const wantFire = (btn & BTN.FIRE) && ((def && def.auto) ? true : (pressed & BTN.FIRE));
        if (wantFire && p.cd <= 0) this.fire(p);
        if (!p.wep) this.tryPick(p, false);
      }
      if (this.sudden && this.tick % 15 === 0) { p.hp -= 1; if (p.hp <= 0) this.kill(p); }
      if (p.y > WORLD_H + KILL_MARGIN * 0.6 || p.x < -KILL_MARGIN || p.x > WORLD_W + KILL_MARGIN) this.kill(p, true);
    }
    this.stepBullets();
    this.stepItems();
    if (dropsOn) {
      this.dropT -= DT;
      if (this.dropT <= 0) {
        const n = this.firstDrop ? Math.max(1, Math.ceil(this.players.size / 2)) : 1;
        if (this.items.filter(i => !this.isEmpty(i)).length < 7) for (let i = 0; i < n; i++) this.spawnDrop();
        this.firstDrop = false;
        this.dropT = 4.5 + Math.random() * 3.5;
      }
    }
  }

  isEmpty(it) { return !WEAPONS[it.t].melee && it.ammo <= 0; }

  spawnDrop() {
    const surfaces = this.map.solids.map(s => [s[0], s[2]]).concat(this.map.plats.map(p => [p[0], p[2]]))
      .filter(s => s[1] > 60 && s[1] < 1400);
    let total = 0; for (const s of surfaces) total += s[1];
    let r = Math.random() * total, x = WORLD_W / 2;
    for (const s of surfaces) { if (r < s[1]) { x = s[0] + 20 + Math.random() * (s[1] - 40); break; } r -= s[1]; }
    const t = WEAPON_POOL[(Math.random() * WEAPON_POOL.length) | 0];
    const it = this.newItem(t, WEAPONS[t].ammo, x, -30);
    it.vy = 100; it.vr = (Math.random() - 0.5) * 4;
    this.ev('drop', { x, t });
  }

  newItem(t, ammo, x, y) {
    const it = { id: this.nextId++, t, ammo, x, y, vx: 0, vy: 0, rot: 0, vr: 0, ground: false, thrownBy: -1, life: 40 };
    this.items.push(it);
    return it;
  }

  fire(p) {
    const def = WEAPONS[p.wep ? p.wep.t : 'fist'] || null;
    const ca = Math.cos(p.aim), sa = Math.sin(p.aim);
    const sx = p.x, sy = p.y - SHOULDER;
    if (!p.wep) { // punch
      p.cd = 0.33; p.punchT = 0.16;
      const hx = sx + ca * 32, hy = sy + sa * 32;
      let hit = false;
      for (const q of this.players.values()) {
        if (q === p || !q.alive) continue;
        if (overlap(hx - 20, hy - 20, 40, 40, q.x - P_W / 2, q.y - P_H, P_W, P_H)) {
          this.damage(q, 14, p.id, ca * 520, sa * 300 - 220, 0.25, 'fist'); hit = true;
        }
      }
      this.ev('punch', { id: p.id, x: hx, y: hy, h: hit ? 1 : 0 });
      return;
    }
    if (def.melee) {
      p.cd = def.cd; p.swingT = 0.22;
      let hit = false;
      for (const q of this.players.values()) {
        if (q === p || !q.alive) continue;
        const dx = q.x - sx, dy = (q.y - P_H / 2) - sy, d = Math.hypot(dx, dy);
        if (d > def.range + 16) continue;
        let da = Math.atan2(dy, dx) - p.aim;
        while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) < 1.2 || d < 26) {
          this.damage(q, def.dmg, p.id, ca * def.kb, sa * def.kb * 0.5 - 260, 0.35, p.wep.t); hit = true;
        }
      }
      // A sword swing also deflects bullets passing through it.
      for (const b of this.bullets) {
        if (b.owner === p.id || b.rocket) continue;
        if (Math.hypot(b.x - sx, b.y - sy) < def.range) {
          const sp = Math.hypot(b.vx, b.vy); b.vx = ca * sp; b.vy = sa * sp; b.owner = p.id; b.life = 1; b.ox = b.x; b.oy = b.y;
          this.ev('deflect', { i: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy });
        }
      }
      this.ev('swing', { id: p.id, h: hit ? 1 : 0 });
      return;
    }
    if (p.wep.ammo <= 0) { this.throwWeapon(p); return; } // out of ammo: fire throws it
    p.wep.ammo--; p.cd = def.cd;
    const mx = sx + ca * (def.len + 14), my = sy + sa * (def.len + 14);
    const shots = [];
    for (let i = 0; i < def.pellets; i++) {
      const a = p.aim + (Math.random() - 0.5) * 2 * def.spread;
      const spd = def.spd * (def.pellets > 1 ? 0.85 + Math.random() * 0.3 : 1);
      const b = { id: this.nextId++, owner: p.id, x: sx, y: sy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        ox: sx, oy: sy, dmg: def.dmg, kb: def.kb, life: def.rocket ? 3 : 1.1, rocket: !!def.rocket, t: p.wep.t };
      this.bullets.push(b);
      shots.push([b.id, Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), b.rocket ? 1 : 0]);
    }
    p.vx -= ca * def.recoil; p.vy -= sa * def.recoil * 0.6;
    if (def.recoil > 200) p.stun = Math.max(p.stun, 0.12);
    this.ev('shot', { id: p.id, t: p.wep.t, x: mx, y: my, a: p.aim, b: shots });
  }

  throwWeapon(p) {
    const ca = Math.cos(p.aim), sa = Math.sin(p.aim);
    const it = this.newItem(p.wep.t, p.wep.ammo, p.x + ca * 10, p.y - SHOULDER);
    it.vx = ca * 1150 + p.vx * 0.3; it.vy = sa * 1150 - 120; it.vr = (ca >= 0 ? 1 : -1) * 22; it.thrownBy = p.id;
    p.wep = null; p.pickCd = 0.35; p.cd = 0.2;
    this.ev('throw', { id: p.id });
  }

  dropWeapon(p, vx, vy) {
    if (!p.wep) return;
    const it = this.newItem(p.wep.t, p.wep.ammo, p.x, p.y - 30);
    it.vx = vx; it.vy = vy; it.vr = (Math.random() - 0.5) * 10;
    p.wep = null;
  }

  tryPick(p, forced) {
    if (p.pickCd > 0) return;
    let best = null, bd = 1e9;
    for (const it of this.items) {
      if (this.isEmpty(it)) continue;
      if (it.thrownBy >= 0 && Math.hypot(it.vx, it.vy) > 450) continue;
      if (!overlap(p.x - P_W / 2 - 14, p.y - P_H, P_W + 28, P_H + 4, it.x - 12, it.y - 12, 24, 14)) continue;
      const d = Math.abs(it.x - p.x);
      if (d < bd) { bd = d; best = it; }
    }
    if (!best) return;
    if (p.wep && !forced) return;
    if (p.wep) this.dropWeapon(p, -Math.cos(p.aim) * 150, -250);
    p.wep = { t: best.t, ammo: best.ammo };
    this.items.splice(this.items.indexOf(best), 1);
    p.cd = Math.max(p.cd, 0.12); p.pickCd = 0.2;
    this.ev('pick', { id: p.id, t: best.t });
  }

  damage(q, dmg, by, kx, ky, stun, cause) {
    if (!q.alive) return;
    q.hp -= dmg; q.vx += kx; q.vy += ky; q.ground = false;
    q.stun = Math.max(q.stun, stun);
    if (by !== q.id) { q.lastHit = by; q.lastHitTick = this.tick; }
    this.ev('hit', { id: q.id, x: Math.round(q.x), y: Math.round(q.y - 40), dx: Math.round(kx), dy: Math.round(ky), d: Math.round(dmg) });
    if (q.hp <= 0) this.kill(q, false, cause);
  }

  kill(p, fell, cause) {
    if (!p.alive) return;
    p.alive = false; p.hp = 0;
    if (p.wep) this.dropWeapon(p, p.vx * 0.5, p.vy * 0.5 - 200);
    const by = (p.lastHit >= 0 && this.tick - p.lastHitTick < 60 * 5) ? p.lastHit : -1;
    if (by >= 0) this.kills[by] = (this.kills[by] || 0) + 1;
    this.ev('die', { id: p.id, x: Math.round(p.x), y: Math.round(p.y), vx: Math.round(p.vx), vy: Math.round(p.vy), by, f: fell ? 1 : 0, c: cause || '' });
  }

  explode(x, y, owner) {
    const R = 125;
    for (const q of this.players.values()) {
      if (!q.alive) continue;
      const dx = q.x - x, dy = (q.y - P_H / 2) - y, d = Math.hypot(dx, dy);
      if (d > R) continue;
      const f = 1 - d / R, n = d > 1 ? d : 1;
      this.damage(q, 22 + 78 * f, owner, (dx / n) * 1400 * f, (dy / n) * 1400 * f - 450 * f, 0.5, 'rocket');
    }
    for (const it of this.items) {
      const dx = it.x - x, dy = it.y - y, d = Math.hypot(dx, dy);
      if (d < R * 1.4) { const f = 1 - d / (R * 1.4); it.vx += (dx / (d || 1)) * 900 * f; it.vy -= 600 * f; it.ground = false; it.vr += 15 * f; }
    }
    this.ev('boom', { x: Math.round(x), y: Math.round(y) });
  }

  stepBullets() {
    const map = this.map;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const x0 = b.x, y0 = b.y, x1 = x0 + b.vx * DT, y1 = y0 + b.vy * DT;
      let tMin = 2, hitP = null, hit = false;
      for (const s of map.solids) {
        const t = segRect(x0, y0, x1, y1, s[0], s[1], s[0] + s[2], s[1] + s[3]);
        if (t >= 0 && t < tMin) { tMin = t; hit = true; hitP = null; }
      }
      for (const q of this.players.values()) {
        if (!q.alive || q.id === b.owner) continue;
        const t = segRect(x0, y0, x1, y1, q.x - P_W / 2 - 2, q.y - P_H - 2, q.x + P_W / 2 + 2, q.y);
        if (t >= 0 && t < tMin) { tMin = t; hit = true; hitP = q; }
      }
      if (hit) {
        const hx = x0 + (x1 - x0) * tMin, hy = y0 + (y1 - y0) * tMin;
        this.bullets.splice(i, 1);
        this.ev('bh', { i: b.id, x: Math.round(hx), y: Math.round(hy), f: hitP ? 1 : 0 });
        if (b.rocket) this.explode(hx - b.vx * 0.01, hy - b.vy * 0.01, b.owner);
        else if (hitP) {
          const sp = Math.hypot(b.vx, b.vy) || 1;
          this.damage(hitP, b.dmg, b.owner, (b.vx / sp) * b.kb, (b.vy / sp) * b.kb * 0.6 - b.kb * 0.25, Math.min(0.4, b.kb / 1600), b.t);
        }
        continue;
      }
      b.x = x1; b.y = y1; b.life -= DT;
      if (b.life <= 0 || b.x < -400 || b.x > WORLD_W + 400 || b.y < -600 || b.y > WORLD_H + 400) {
        this.bullets.splice(i, 1);
        if (b.rocket) this.explode(b.x, b.y, b.owner);
      }
    }
  }

  stepItems() {
    const map = this.map;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const pvx = it.vx, pvy = it.vy;
      it.vy += GRAV * DT;
      if (it.vy > MAX_FALL) it.vy = MAX_FALL;
      const r = moveBody(it, 26, 10, map, false);
      if (r.ground) {
        if (pvy > 350) { it.vy = -pvy * 0.3; it.vr *= 0.6; }
        it.vx *= 0.8;
        it.ground = Math.abs(it.vy) < 1;
      } else it.ground = false;
      if (r.wallL || r.wallR) { it.vx = -pvx * 0.35; it.vr = -it.vr * 0.5; }
      if (r.ceil) it.vy = Math.abs(pvy) * 0.3;
      if (it.ground) {
        const target = Math.cos(it.rot) >= 0 ? 0 : Math.PI;
        let d = target - it.rot; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        it.rot += d * 0.3; it.vr = 0;
      } else it.rot += it.vr * DT;

      if (it.thrownBy >= 0) {
        const sp = Math.hypot(it.vx, it.vy);
        if (sp < 450) it.thrownBy = -1;
        else {
          for (const q of this.players.values()) {
            if (!q.alive || q.id === it.thrownBy) continue;
            if (overlap(it.x - 14, it.y - 12, 28, 14, q.x - P_W / 2, q.y - P_H, P_W, P_H)) {
              this.damage(q, 24, it.thrownBy, (it.vx / sp) * 520, -260, 0.3, 'throw');
              it.vx *= -0.25; it.vy = -250; it.thrownBy = -1;
              break;
            }
          }
        }
      }
      if (this.isEmpty(it) && it.ground) it.life = Math.min(it.life, 1.5);
      it.life -= DT;
      if (it.life <= 0 || it.y > WORLD_H + 300 || it.x < -300 || it.x > WORLD_W + 300) this.items.splice(i, 1);
    }
  }
}

// Compact encodings for network snapshots.
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;

function packPlayer(p) {
  const flags = (p.alive ? 1 : 0) | (p.ground ? 2 : 0) | (p.onOneway ? 4 : 0) | (p.wall === -1 ? 8 : 0) | (p.wall === 1 ? 16 : 0);
  return [p.id, r1(p.x), r1(p.y), r1(p.vx), r1(p.vy), r2(p.aim), Math.max(0, Math.round(p.hp)), flags,
    p.wep ? WEAPON_IDS.indexOf(p.wep.t) : -1, p.wep ? p.wep.ammo : 0, r2(p.stun), p.ack,
    r2(Math.max(0, p.punchT)), r2(Math.max(0, p.swingT)), r2(p.coy), r2(p.jbuf), r2(p.wlock), r2(p.drop)];
}

function unpackPlayer(a) {
  const f = a[7];
  return {
    id: a[0], x: a[1], y: a[2], vx: a[3], vy: a[4], aim: a[5], hp: a[6], alive: !!(f & 1), ground: !!(f & 2),
    onOneway: !!(f & 4), wall: (f & 8) ? -1 : ((f & 16) ? 1 : 0),
    wep: a[8] >= 0 ? { t: WEAPON_IDS[a[8]], ammo: a[9] } : null, stun: a[10], ack: a[11],
    punchT: a[12], swingT: a[13], coy: a[14], jbuf: a[15], wlock: a[16], drop: a[17],
  };
}

function packItem(it, sim) {
  return [it.id, WEAPON_IDS.indexOf(it.t), r1(it.x), r1(it.y), r2(it.rot), it.ammo,
    (it.ground ? 1 : 0) | (sim.isEmpty(it) ? 2 : 0), r2(it.life)];
}

function unpackItem(a) {
  return { id: a[0], t: WEAPON_IDS[a[1]], x: a[2], y: a[3], rot: a[4], ammo: a[5], ground: !!(a[6] & 1), empty: !!(a[6] & 2), life: a[7] };
}
